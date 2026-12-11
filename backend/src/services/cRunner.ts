
import type { CodeTestCase, RunCCodeResponse } from "@clearnquest/shared-contracts";

const JUDGE0_URL = (
  process.env.JUDGE0_API_URL ?? "https://ce.judge0.com"
).replace(/\/+$/, "");

const TIMEOUT_MS = 15000;
const OUTPUT_LIMIT = 64 * 1024;

const BLOCKED_PATTERNS: Array<{ pattern: RegExp; reason: string }> = [
  { pattern: /\bsystem\s*\(/, reason: "system() calls are blocked in the learning sandbox." },
  { pattern: /\bpopen\s*\(/, reason: "popen() calls are blocked in the learning sandbox." },
  { pattern: /\bfork\s*\(/, reason: "fork() calls are blocked in the learning sandbox." },
  { pattern: /\bexec[lv][pe]?\s*\(/, reason: "exec*() calls are blocked in the learning sandbox." },
  { pattern: /<\s*windows\.h\s*>/i, reason: "<windows.h> is not allowed in portable C lessons." },
  { pattern: /\bremove\s*\(/, reason: "File deletion calls are blocked in the sandbox." },
  { pattern: /\bfopen\s*\(/, reason: "File I/O calls are disabled in beginner sandbox mode." },
];

interface RunnerResult {
  compiled: boolean;
  stdout: string;
  stderr: string;
  compileError: string | null;
  exitCode: number;
}

interface Judge0Language {
  id: number;
  name: string;
}

interface Judge0Result {
  stdout?: string | null;
  stderr?: string | null;
  compile_output?: string | null;
  message?: string | null;
  status?: {
    id: number;
    description: string;
  };
}

let cLanguageIdPromise: Promise<number> | undefined;

export function normalizeOutput(raw: string): string {
  return raw
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((line) => line.replace(/\s+$/g, ""))
    .join("\n")
    .trim();
}

async function getCLanguageId(): Promise<number> {
  if (!cLanguageIdPromise) {
    cLanguageIdPromise = (async () => {
      const response = await fetch(`${JUDGE0_URL}/languages`, {
        signal: AbortSignal.timeout(5000),
      });

      if (!response.ok) {
        throw new Error(`Judge0 languages request failed (${response.status}).`);
      }

      const languages = await response.json() as Judge0Language[];
      const cLanguage = languages.find((language) =>
        /^C \(GCC/i.test(language.name)
      );

      if (!cLanguage) {
        throw new Error("Judge0 does not currently list a GCC C language.");
      }

      return cLanguage.id;
    })().catch((error) => {
      cLanguageIdPromise = undefined;
      throw error;
    });
  }

  return cLanguageIdPromise;
}

async function runOneInJudge0(
  code: string,
  stdin: string,
): Promise<RunnerResult> {
  try {
    const languageId = await getCLanguageId();

    const submissionResponse = await fetch(
      `${JUDGE0_URL}/submissions?base64_encoded=false&wait=false`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          source_code: code,
          language_id: languageId,
          stdin,
          cpu_time_limit: 2,
          wall_time_limit: 5,
          memory_limit: 128000,
        }),
        signal: AbortSignal.timeout(5000),
      },
    );

    if (!submissionResponse.ok) {
      const detail = (await submissionResponse.text()).slice(0, 1000);
      throw new Error(`Judge0 submission failed (${submissionResponse.status}): ${detail}`);
    }

    const submission = await submissionResponse.json() as { token?: string };

    if (!submission.token) {
      throw new Error("Judge0 did not return a submission token.");
    }

    const deadline = Date.now() + TIMEOUT_MS;
    let result: Judge0Result | undefined;

    while (Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 500));

      const resultResponse = await fetch(
        `${JUDGE0_URL}/submissions/${encodeURIComponent(submission.token)}?base64_encoded=false&fields=stdout,stderr,compile_output,message,status`,
        { signal: AbortSignal.timeout(5000) },
      );

      if (!resultResponse.ok) {
        throw new Error(`Judge0 result request failed (${resultResponse.status}).`);
      }

      result = await resultResponse.json() as Judge0Result;

      if (result.status && result.status.id > 2) {
        break;
      }
    }

    if (!result?.status || result.status.id <= 2) {
      return {
        compiled: false,
        stdout: "",
        stderr: "The C runner timed out while waiting for Judge0.",
        compileError: "Execution service timed out. Please try again.",
        exitCode: 1,
      };
    }

    const compileError = result.compile_output ?? "";
    const isCompilationError = result.status.id === 6;

    if (isCompilationError) {
      return {
        compiled: false,
        stdout: "",
        stderr: compileError || result.message || "C compilation failed.",
        compileError: compileError || result.message || "C compilation failed.",
        exitCode: 1,
      };
    }

    return {
      compiled: true,
      stdout: (result.stdout ?? "").slice(0, OUTPUT_LIMIT),
      stderr: (result.stderr ?? result.message ?? "").slice(0, OUTPUT_LIMIT),
      compileError: null,
      exitCode: result.status.id === 3 ? 0 : 1,
    };
  } catch (error) {
    const message = error instanceof Error
      ? error.message
      : "Unknown Judge0 error.";

    return {
      compiled: false,
      stdout: "",
      stderr: message,
      compileError: message,
      exitCode: 1,
    };
  }
}

export async function runSandboxedCCode(
  code: string,
  stdin = "",
  testCases?: CodeTestCase[],
): Promise<RunCCodeResponse> {
  const start = Date.now();

  for (const rule of BLOCKED_PATTERNS) {
    if (rule.pattern.test(code)) {
      return {
        compiled: false,
        stdout: "",
        stderr: rule.reason,
        compileError: rule.reason,
        exitCode: 1,
        executionMs: Date.now() - start,
        engine: "gcc",
      };
    }
  }

  if (Buffer.byteLength(code, "utf8") > 64 * 1024) {
    return {
      compiled: false,
      stdout: "",
      stderr: "C source exceeds the 64 KB limit.",
      compileError: "C source is too large.",
      exitCode: 1,
      executionMs: Date.now() - start,
      engine: "gcc",
    };
  }

  if (Buffer.byteLength(stdin, "utf8") > 16 * 1024) {
    return {
      compiled: false,
      stdout: "",
      stderr: "Program input exceeds the 16 KB limit.",
      compileError: "Program input is too large.",
      exitCode: 1,
      executionMs: Date.now() - start,
      engine: "gcc",
    };
  }

  const cases = testCases && testCases.length > 0 ? testCases : null;

  if (!cases) {
    const result = await runOneInJudge0(code, stdin);
    return {
      ...result,
      executionMs: Date.now() - start,
      engine: "gcc",
    };
  }

  const results: NonNullable<RunCCodeResponse["testCaseResults"]> = [];
  let primaryStdout = "";
  let primaryStderr = "";
  let primaryExitCode = 0;

  for (let i = 0; i < cases.length; i++) {
    const result = await runOneInJudge0(code, cases[i].stdin ?? "");

    if (!result.compiled) {
      return {
        compiled: false,
        stdout: result.stdout,
        stderr: result.stderr,
        compileError: result.compileError,
        exitCode: result.exitCode,
        executionMs: Date.now() - start,
        engine: "gcc",
      };
    }

    if (i === 0) {
      primaryStdout = result.stdout;
      primaryStderr = result.stderr;
      primaryExitCode = result.exitCode;
    }

    const actual = normalizeOutput(result.stdout);
    const expected = normalizeOutput(cases[i].expectedOutput);

    results.push({
      description: cases[i].description ?? `Test Case ${i + 1}`,
      passed: result.exitCode === 0 && actual === expected,
      expectedOutput: expected,
      actualOutput: actual,
    });
  }

  return {
    compiled: true,
    stdout: primaryStdout,
    stderr: primaryStderr,
    compileError: null,
    exitCode: primaryExitCode,
    executionMs: Date.now() - start,
    engine: "gcc",
    testCaseResults: results,
  };
}
