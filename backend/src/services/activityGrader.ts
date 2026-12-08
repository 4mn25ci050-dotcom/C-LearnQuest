import type { ActivityType, CodeTestCase, RunCCodeResponse } from "@clearnquest/shared-contracts";
import { runSandboxedCCode } from "./cRunner.js";

export interface GradedActivityOutcome {
  passed: boolean;
  scorePercent: number;
  feedback: string;
  codeRun?: RunCCodeResponse;
}

export async function gradeActivitySubmission(params: {
  type: ActivityType;
  payloadJson: Record<string, unknown>;
  submittedCode?: string;
  answersJson?: Record<string, unknown>;
  stdin?: string;
}): Promise<GradedActivityOutcome> {
  const { type, payloadJson, submittedCode, answersJson, stdin } = params;

  if (type === "QUIZ") {
    const correctIndex = Number(payloadJson.correctIndex ?? 0);
    const selected = Number(answersJson?.selectedIndex ?? -1);
    const passed = selected === correctIndex;
    return {
      passed,
      scorePercent: passed ? 100 : 0,
      feedback: passed
        ? String(payloadJson.explanation ?? "Awesome! Correct answer.")
        : "Not quite! Review the lesson concept and try again.",
    };
  }

  if (type === "PUZZLE") {
    const expected = String(payloadJson.blankAnswer ?? "").trim().toLowerCase();
    const answer = String(answersJson?.answer ?? "").trim().toLowerCase();
    const passed = expected.length > 0 && answer === expected;
    return {
      passed,
      scorePercent: passed ? 100 : 0,
      feedback: passed
        ? String(payloadJson.explanation ?? "Puzzle solved!")
        : "Close! Check the missing keyword or value.",
    };
  }

  if (type === "CODE_ARRANGEMENT") {
    const expectedLines = Array.isArray(payloadJson.lines)
      ? payloadJson.lines.map((l) => String(l).trim())
      : [];
    const submittedLines = Array.isArray(answersJson?.orderedLines)
      ? (answersJson?.orderedLines as unknown[]).map((l) => String(l).trim())
      : [];
    let matches = 0;
    for (let i = 0; i < expectedLines.length; i++) {
      if (submittedLines[i] === expectedLines[i]) matches++;
    }
    const scorePercent =
      expectedLines.length === 0 ? 0 : Math.round((matches / expectedLines.length) * 100);
    const passed = expectedLines.length > 0 && matches === expectedLines.length;
    return {
      passed,
      scorePercent,
      feedback: passed
        ? "Perfect top-to-bottom C program structure!"
        : `Matched ${matches} of ${expectedLines.length} lines in the right order.`,
    };
  }

  // DEBUG or C_CODING
  const code = (submittedCode ?? "").trim();
  if (!code) {
    return {
      passed: false,
      scorePercent: 0,
      feedback: "Please write your C code before submitting.",
    };
  }

  const rawCases = Array.isArray(payloadJson.testCases)
    ? (payloadJson.testCases as CodeTestCase[])
    : [];

  const runResult = await runSandboxedCCode(code, stdin ?? "", rawCases);
  if (!runResult.compiled) {
    return {
      passed: false,
      scorePercent: 0,
      feedback: `Compile error: ${runResult.compileError ?? "Check your C syntax."}`,
      codeRun: runResult,
    };
  }

  if (runResult.testCaseResults && runResult.testCaseResults.length > 0) {
    const total = runResult.testCaseResults.length;
    const passedCount = runResult.testCaseResults.filter((t) => t.passed).length;
    const scorePercent = Math.round((passedCount / total) * 100);
    const passed = passedCount === total;
    return {
      passed,
      scorePercent,
      feedback: passed
        ? `All ${total}/${total} test cases passed!`
        : `${passedCount}/${total} test cases passed. Check your output formatting.`,
      codeRun: runResult,
    };
  }

  return {
    passed: runResult.exitCode === 0,
    scorePercent: runResult.exitCode === 0 ? 100 : 0,
    feedback: runResult.exitCode === 0 ? "Program compiled and ran cleanly!" : "Program exited with errors.",
    codeRun: runResult,
  };
}

