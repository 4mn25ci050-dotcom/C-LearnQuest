import { normalizeOutput, runSandboxedCCode } from "./cRunner.js";

export interface DailyChallengeValidationInput {
  type: "QUIZ" | "C_CODING";
  correctIndex?: number;
  expectedOutput?: string;
  selectedIndex?: number;
  submittedCode?: string;
}

export interface DailyChallengeValidationResult {
  passed: boolean;
  scorePercent: number;
  feedback: string;
}

export async function gradeDailyChallengeSubmission(
  input: DailyChallengeValidationInput
): Promise<DailyChallengeValidationResult> {
  if (input.type === "QUIZ") {
    const expectedIdx = input.correctIndex ?? 0;
    const passed = input.selectedIndex !== undefined && input.selectedIndex === expectedIdx;
    return {
      passed,
      scorePercent: passed ? 100 : 0,
      feedback: passed ? "Daily quiz nailed!" : "Incorrect choice — try again!",
    };
  }

  const code = (input.submittedCode ?? "").trim();
  if (!code) {
    return {
      passed: false,
      scorePercent: 0,
      feedback: "Please write your C code before submitting.",
    };
  }

  const run = await runSandboxedCCode(code);
  const expected = normalizeOutput(input.expectedOutput ?? "");
  const actual = normalizeOutput(run.stdout);
  const passed = run.compiled && run.exitCode === 0 && actual === expected;
  return {
    passed,
    scorePercent: passed ? 100 : 0,
    feedback: passed
      ? `Output matched "${expected}"! Daily Mission Complete!`
      : run.compileError
        ? `Compile error: ${run.compileError}`
        : `Expected "${expected}", got "${actual || "(empty)"}".`,
  };
}

