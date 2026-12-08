import { execFile } from "node:child_process";
import type { CodeTestCase, RunCCodeResponse } from "@clearnquest/shared-contracts";

const DOCKER_IMAGE = process.env.C_RUNNER_DOCKER_IMAGE ?? "gcc:13.5.0-bookworm";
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

export function normalizeOutput(raw: string): string {
  return raw
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((line) => line.replace(/\s+$/g, ""))
    .join("\n")
    .trim();
}

async function runOneInDocker(code: string, stdin: string): Promise<RunnerResult> {
  const stdinBase64 = Buffer.from(stdin, "utf8").toString("base64");

  const shellScript = [
    "cat > /tmp/main.c",
    "gcc -std=c11 -Wall -Wextra /tmp/main.c -o /tmp/main 2>/tmp/compile.err",
    "compile_status=$?",
    'if [ "$compile_status" -ne 0 ]; then cat /tmp/compile.err >&2; echo __CLQ_COMPILE_FAILED__ >&2; exit 0; fi',
    "echo __CLQ_COMPILE_OK__ >&2",
    'printf "%s" "$CLQ_STDIN_B64" | base64 -d > /tmp/input.txt',
    "timeout 3s /tmp/main < /tmp/input.txt",
    "run_status=$?",
    'echo "__CLQ_RUN_EXIT__${run_status}" >&2',
    "exit 0",
  ].join("; ");

  const dockerArgs = [
    "run", "--rm", "--pull", "never", "-i",
    "--network", "none",
    "--memory", "128m",
    "--memory-swap", "128m",
    "--cpus", "0.5",
    "--pids-limit", "32",
    "--read-only",
    "--tmpfs", "/tmp:rw,exec,nosuid,nodev,size=16m,uid=65534,gid=65534,mode=700",
    "--user", "65534:65534",
    "--cap-drop", "ALL",
    "--security-opt", "no-new-privileges",
    "--ulimit", "cpu=5:5",
    "--ulimit", "fsize=1048576:1048576",
    "--env", `CLQ_STDIN_B64=${stdinBase64}`,
    DOCKER_IMAGE,
    "sh", "-lc", shellScript,
  ];

  return new Promise((resolve) => {
    const child = execFile(
      "docker.exe",
      dockerArgs,
      {
        timeout: TIMEOUT_MS,
        maxBuffer: OUTPUT_LIMIT,
        windowsHide: true,
        encoding: "utf8",
      },
      (error, stdout, stderr) => {
        const rawError = stderr ?? "";
        const compiled = rawError.includes("__CLQ_COMPILE_OK__");
        const compilationFailed = rawError.includes("__CLQ_COMPILE_FAILED__");
        const exitMatch = rawError.match(/__CLQ_RUN_EXIT__(\d+)/);

        const cleanError = rawError
          .replace(/__CLQ_COMPILE_OK__/g, "")
          .replace(/__CLQ_COMPILE_FAILED__/g, "")
          .replace(/__CLQ_RUN_EXIT__\d+/g, "")
          .trim();

        if (compilationFailed) {
          resolve({
            compiled: false,
            stdout: stdout ?? "",
            stderr: cleanError,
            compileError: cleanError || "C compilation failed.",
            exitCode: 1,
          });
          return;
        }

        if (!compiled) {
          resolve({
            compiled: false,
            stdout: stdout ?? "",
            stderr: cleanError || error?.message || "Docker could not start the C runner.",
            compileError: cleanError || "Docker C execution failed.",
            exitCode: 1,
          });
          return;
        }

        resolve({
          compiled: true,
          stdout: stdout ?? "",
          stderr: cleanError,
          compileError: null,
          exitCode: exitMatch ? Number(exitMatch[1]) : 1,
        });
      },
    );

    child.stdin?.on("error", () => undefined);
    child.stdin?.end(code, "utf8");
  });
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
    const result = await runOneInDocker(code, stdin);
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
    const result = await runOneInDocker(code, cases[i].stdin ?? "");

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