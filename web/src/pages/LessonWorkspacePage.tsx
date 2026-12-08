import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CheckCircle2,
  Code2,
  Play,
  Send,
  Sparkles,
} from "lucide-react";
import type { ActivityDto, RunCCodeResponse, TopicTestSubmitResponse } from "@clearnquest/shared-contracts";
import { api } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { BadgeModal, type UnlockedBadgeNotice } from "../components/BadgeModal";
import { MarkdownView } from "../components/MarkdownView";

export function LessonWorkspacePage() {
  const { id } = useParams<{ id: string }>();
  const { refreshUser } = useAuth();
  const queryClient = useQueryClient();

  const { data, isLoading, error } = useQuery({
    queryKey: ["lesson", id],
    queryFn: () => api.getLesson(id!),
    enabled: Boolean(id),
  });

  const [tab, setTab] = useState<"learn" | "test" | "practice">("learn");
  const [exampleCode, setExampleCode] = useState("");
  const [exampleStdin, setExampleStdin] = useState("");
  const [exampleRun, setExampleRun] = useState<RunCCodeResponse | null>(null);
  const [exampleBusy, setExampleBusy] = useState(false);

  const [testAnswers, setTestAnswers] = useState<Record<string, number>>({});
  const [testResult, setTestResult] = useState<TopicTestSubmitResponse | null>(null);
  const [testBusy, setTestBusy] = useState(false);

  const [actionError, setActionError] = useState<string | null>(null);
  const [newBadges, setNewBadges] = useState<UnlockedBadgeNotice[]>([]);

  useEffect(() => {
    const firstEx = data?.lesson?.examples?.[0];
    if (firstEx) {
      setExampleCode(firstEx.code);
      setExampleStdin(firstEx.stdinSample ?? "");
      setExampleRun(null);
    }
  }, [data?.lesson?.id]);

  if (isLoading) return <div className="card">Loading lesson workspace...</div>;
  if (error || !data?.lesson) {
    return <div className="card">Lesson not found: {(error as Error)?.message}</div>;
  }

  const lesson = data.lesson;

  async function handleRunExample() {
    setExampleBusy(true);
    setActionError(null);
    try {
      const res = await api.runCode({ code: exampleCode, stdin: exampleStdin });
      setExampleRun(res);
    } catch (err) {
      setActionError((err as Error).message);
    } finally {
      setExampleBusy(false);
    }
  }

  async function handleSubmitTopicTest(e: React.FormEvent) {
    e.preventDefault();
    setTestBusy(true);
    setActionError(null);
    try {
      const res = await api.submitTopicTest(lesson.id, testAnswers);
      setTestResult(res);
      if (res.newlyEarnedBadges.length > 0) {
        setNewBadges(res.newlyEarnedBadges);
      }
      await Promise.all([
        refreshUser(),
        queryClient.invalidateQueries({ queryKey: ["lesson", lesson.id] }),
        queryClient.invalidateQueries({ queryKey: ["student-dashboard"] }),
      ]);
    } catch (err) {
      setActionError((err as Error).message);
    } finally {
      setTestBusy(false);
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
      <BadgeModal badges={newBadges} onClose={() => setNewBadges([])} />
      {actionError && (
        <div
          className="card"
          style={{ background: "var(--rose-soft)", borderColor: "#fda4af", color: "#be123c", fontWeight: 600 }}
        >
          {actionError}
        </div>
      )}

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.75rem" }}>
        <Link to="/student" className="btn btn-outline btn-sm">
          <ArrowLeft size={15} /> Back to Curriculum
        </Link>
        <div className="grade-tabs">
          <button
            type="button"
            className={`grade-tab ${tab === "learn" ? "active" : ""}`}
            onClick={() => setTab("learn")}
          >
            📖 Lesson & Interactive Example
          </button>
          <button
            type="button"
            className={`grade-tab ${tab === "practice" ? "active" : ""}`}
            onClick={() => setTab("practice")}
          >
            💻 Practice Lab ({lesson.activities.length})
          </button>
          <button
            type="button"
            className={`grade-tab ${tab === "test" ? "active" : ""}`}
            onClick={() => setTab("test")}
          >
            🎯 Topic Test ({lesson.topicTestPassed ? "Passed" : `+${lesson.xpReward} XP`})
          </button>
        </div>
      </div>

      <section className="card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "1rem", flexWrap: "wrap" }}>
          <div>
            <div style={{ display: "flex", gap: "0.5rem", marginBottom: "0.45rem" }}>
              <span className="tag tag-indigo">{lesson.difficulty}</span>
              <span className="tag tag-amber">+{lesson.xpReward} XP · +{lesson.coinReward} 🪙</span>
              {lesson.topicTestPassed && (
                <span className="tag tag-green">
                  <CheckCircle2 size={13} /> Checkpoint Passed
                </span>
              )}
            </div>
            <h1 style={{ margin: "0 0 0.25rem" }}>{lesson.title}</h1>
            <p style={{ margin: 0, color: "var(--muted)" }}>{lesson.summary}</p>
          </div>
        </div>
      </section>

      {tab === "learn" && (
        <div className="grid-2" style={{ alignItems: "start" }}>
          <section className="card">
            <h2 style={{ marginTop: 0 }}>Concept Guide</h2>
            <MarkdownView markdown={lesson.notesMarkdown} />

            {lesson.keyTakeaways.length > 0 && (
              <div
                style={{
                  marginTop: "1.25rem",
                  background: "var(--emerald-soft)",
                  border: "1px solid #a7f3d0",
                  borderRadius: 14,
                  padding: "1rem",
                }}
              >
                <strong style={{ color: "#065f46" }}>Key Takeaways</strong>
                <ul style={{ margin: "0.45rem 0 0", paddingLeft: "1.2rem" }}>
                  {lesson.keyTakeaways.map((t, idx) => (
                    <li key={idx} style={{ color: "#065f46", marginBottom: "0.25rem" }}>
                      {t}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          <section className="card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.75rem" }}>
              <h2 style={{ margin: 0, display: "flex", alignItems: "center", gap: "0.45rem" }}>
                <Code2 size={20} color="var(--primary)" /> Try It Live in C
              </h2>
              <span className="tag tag-indigo">GCC C11</span>
            </div>

            {lesson.examples.length > 1 && (
              <div style={{ display: "flex", gap: "0.45rem", marginBottom: "0.75rem", flexWrap: "wrap" }}>
                {lesson.examples.map((ex) => (
                  <button
                    key={ex.id}
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => {
                      setExampleCode(ex.code);
                      setExampleStdin(ex.stdinSample ?? "");
                      setExampleRun(null);
                    }}
                  >
                    {ex.title}
                  </button>
                ))}
              </div>
            )}

            <textarea
              className="code-editor"
              value={exampleCode}
              onChange={(e) => setExampleCode(e.target.value)}
            />

            <div className="field" style={{ marginTop: "0.75rem" }}>
              <label>Sample Input (stdin, if program uses scanf)</label>
              <input
                className="input"
                value={exampleStdin}
                onChange={(e) => setExampleStdin(e.target.value)}
                placeholder="Optional keyboard input (e.g. 7)"
              />
            </div>

            <div style={{ display: "flex", gap: "0.6rem", alignItems: "center" }}>
              <button
                type="button"
                className="btn btn-emerald"
                disabled={exampleBusy}
                onClick={() => void handleRunExample()}
              >
                <Play size={16} /> {exampleBusy ? "Compiling..." : "Compile & Run"}
              </button>
              <button type="button" className="btn btn-outline" onClick={() => setTab("practice")}>
                Go to Practice Lab →
              </button>
            </div>

            {exampleRun && (
              <div style={{ marginTop: "0.85rem" }}>
                <div style={{ fontSize: "0.82rem", fontWeight: 700, marginBottom: 4 }}>
                  {exampleRun.compiled
                    ? `Output (${exampleRun.executionMs}ms · exit ${exampleRun.exitCode})`
                    : "Compilation Error"}
                </div>
                <pre className={`console-box ${exampleRun.compiled ? "" : "error"}`}>
                  {exampleRun.compiled
                    ? exampleRun.stdout || "(no output)"
                    : exampleRun.compileError ?? exampleRun.stderr}
                </pre>
              </div>
            )}
          </section>
        </div>
      )}

      {tab === "practice" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
          {lesson.activities.length === 0 ? (
            <div className="card">No extra practice activities yet for this lesson. Try the Topic Test!</div>
          ) : (
            lesson.activities.map((act) => (
              <ActivityCard
                key={act.id}
                activity={act}
                onCompleted={async (badges) => {
                  if (badges.length > 0) setNewBadges(badges);
                  await Promise.all([
                    refreshUser(),
                    queryClient.invalidateQueries({ queryKey: ["lesson", lesson.id] }),
                    queryClient.invalidateQueries({ queryKey: ["student-dashboard"] }),
                  ]);
                }}
              />
            ))
          )}
        </div>
      )}

      {tab === "test" && lesson.topicTest && (
        <section className="card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap" }}>
            <div>
              <h2 style={{ margin: 0 }}>{lesson.topicTest.title}</h2>
              <p style={{ margin: "0.25rem 0 1rem", color: "var(--muted)" }}>
                Score at least {lesson.topicTest.passPercent}% to earn +{lesson.xpReward} XP and unlock the next lesson!
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmitTopicTest} style={{ display: "grid", gap: "1rem" }}>
            {lesson.topicTest.questions.map((q, qi) => (
              <div
                key={q.id}
                style={{
                  border: "1px solid var(--border)",
                  borderRadius: 14,
                  padding: "1rem",
                  background: "var(--surface-alt)",
                }}
              >
                <div style={{ fontWeight: 700, marginBottom: "0.6rem" }}>
                  {qi + 1}. {q.prompt}
                </div>
                <div style={{ display: "grid", gap: "0.45rem" }}>
                  {q.options.map((opt, oi) => (
                    <label key={oi} style={{ display: "flex", gap: "0.55rem", alignItems: "center", cursor: "pointer" }}>
                      <input
                        type="radio"
                        name={q.id}
                        checked={testAnswers[q.id] === oi}
                        onChange={() => setTestAnswers((prev) => ({ ...prev, [q.id]: oi }))}
                        required
                      />
                      <span>{opt}</span>
                    </label>
                  ))}
                </div>
                {testResult && (
                  <div
                    style={{
                      marginTop: "0.65rem",
                      fontSize: "0.86rem",
                      fontWeight: 600,
                      color: testResult.questionResults[qi]?.isCorrect ? "#065f46" : "#be123c",
                    }}
                  >
                    {testResult.questionResults[qi]?.isCorrect ? "✅ Correct! " : "❌ Review: "}
                    {testResult.questionResults[qi]?.explanation}
                  </div>
                )}
              </div>
            ))}

            <button type="submit" className="btn btn-primary" disabled={testBusy}>
              <Send size={16} /> {testBusy ? "Grading..." : "Submit Topic Test"}
            </button>
          </form>

          {testResult && (
            <div
              style={{
                marginTop: "1rem",
                padding: "1rem",
                borderRadius: 14,
                background: testResult.passed ? "var(--emerald-soft)" : "var(--amber-soft)",
                border: `1px solid ${testResult.passed ? "#6ee7b7" : "#fcd34d"}`,
              }}
            >
              <strong style={{ fontSize: "1.05rem" }}>
                {testResult.passed
                  ? `🎉 Passed with ${testResult.scorePercent}%! (+${testResult.xpEarned} XP, +${testResult.coinsEarned} Coins)`
                  : `Scored ${testResult.scorePercent}% (need ${testResult.passPercent}%). Review the explanations above and retry!`}
              </strong>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

function ActivityCard({
  activity,
  onCompleted,
}: {
  activity: ActivityDto;
  onCompleted: (badges: UnlockedBadgeNotice[]) => Promise<void>;
}) {
  const payload = activity.payloadJson;
  const [selectedIndex, setSelectedIndex] = useState<number>(0);
  const [puzzleAnswer, setPuzzleAnswer] = useState("");
  const [arrangedLines, setArrangedLines] = useState<string[]>(() => {
    const raw = Array.isArray(payload.lines) ? (payload.lines as string[]) : [];
    return [...raw].reverse();
  });
  const [code, setCode] = useState<string>(String(payload.starterCode ?? ""));
  const [runPreview, setRunPreview] = useState<RunCCodeResponse | null>(null);
  const [feedback, setFeedback] = useState<{ passed: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  function moveLine(idx: number, dir: -1 | 1) {
    const target = idx + dir;
    if (target < 0 || target >= arrangedLines.length) return;
    const copy = [...arrangedLines];
    [copy[idx], copy[target]] = [copy[target], copy[idx]];
    setArrangedLines(copy);
  }

  async function handleRunPreview() {
    setBusy(true);
    try {
      const res = await api.runCode({ code, activityId: activity.id });
      setRunPreview(res);
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmit() {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await api.submitActivity(activity.id, {
        submittedCode:
          activity.type === "C_CODING" || activity.type === "DEBUG" ? code : undefined,
        answersJson:
          activity.type === "QUIZ"
            ? { selectedIndex }
            : activity.type === "PUZZLE"
              ? { answer: puzzleAnswer }
              : activity.type === "CODE_ARRANGEMENT"
                ? { orderedLines: arrangedLines }
                : undefined,
        durationSeconds: 20,
      });
      if (res.codeRun) setRunPreview(res.codeRun);
      setFeedback({
        passed: res.passed,
        text: res.passed
          ? `✅ ${res.feedback}${res.xpEarned ? ` (+${res.xpEarned} XP, +${res.coinsEarned} 🪙)` : ""}`
          : `❌ ${res.feedback}`,
      });
      await onCompleted(res.newlyEarnedBadges);
    } catch (err) {
      setFeedback({ passed: false, text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className="card">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.75rem", flexWrap: "wrap" }}>
        <div>
          <div style={{ display: "flex", gap: "0.5rem", marginBottom: "0.35rem" }}>
            <span className="tag tag-indigo">{activity.type}</span>
            <span className="tag tag-amber">+{activity.xpReward} XP</span>
            {activity.completed && (
              <span className="tag tag-green">
                <Sparkles size={12} /> Solved
              </span>
            )}
          </div>
          <h3 style={{ margin: 0 }}>{activity.title}</h3>
          <p style={{ margin: "0.25rem 0 0.85rem", color: "var(--muted)" }}>{activity.prompt}</p>
        </div>
      </div>

      {activity.type === "QUIZ" && Array.isArray(payload.options) && (
        <div style={{ display: "grid", gap: "0.45rem", marginBottom: "0.9rem" }}>
          {(payload.options as string[]).map((opt, idx) => (
            <label key={idx} style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
              <input
                type="radio"
                name={activity.id}
                checked={selectedIndex === idx}
                onChange={() => setSelectedIndex(idx)}
              />
              <span>{opt}</span>
            </label>
          ))}
        </div>
      )}

      {activity.type === "PUZZLE" && (
        <div style={{ marginBottom: "0.9rem" }}>
          <pre className="console-box" style={{ minHeight: "auto", marginBottom: "0.65rem" }}>
            {String(payload.template ?? "")}
          </pre>
          {Array.isArray(payload.choices) ? (
            <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
              {(payload.choices as string[]).map((c) => (
                <button
                  key={c}
                  type="button"
                  className={`grade-tab ${puzzleAnswer === c ? "active" : ""}`}
                  onClick={() => setPuzzleAnswer(c)}
                >
                  {c}
                </button>
              ))}
            </div>
          ) : (
            <input
              className="input"
              value={puzzleAnswer}
              onChange={(e) => setPuzzleAnswer(e.target.value)}
              placeholder="Type your answer"
            />
          )}
        </div>
      )}

      {activity.type === "CODE_ARRANGEMENT" && (
        <div style={{ display: "grid", gap: "0.45rem", marginBottom: "0.9rem" }}>
          {arrangedLines.map((line, idx) => (
            <div
              key={`${line}-${idx}`}
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                background: "#0f172a",
                color: "#e2e8f0",
                padding: "0.5rem 0.75rem",
                borderRadius: 10,
                fontFamily: "monospace",
              }}
            >
              <span>{line}</span>
              <div style={{ display: "flex", gap: "0.3rem" }}>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => moveLine(idx, -1)}
                  aria-label="Move up"
                >
                  <ArrowUp size={13} />
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => moveLine(idx, 1)}
                  aria-label="Move down"
                >
                  <ArrowDown size={13} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {(activity.type === "C_CODING" || activity.type === "DEBUG") && (
        <div style={{ marginBottom: "0.85rem" }}>
          <textarea
            className="code-editor"
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
          {Boolean(payload.solutionHint) && (
            <p style={{ fontSize: "0.82rem", color: "var(--muted)", margin: "0.4rem 0 0" }}>
              💡 Hint: {String(payload.solutionHint)}
            </p>
          )}
        </div>
      )}

      <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap" }}>
        {(activity.type === "C_CODING" || activity.type === "DEBUG") && (
          <button
            type="button"
            className="btn btn-outline btn-sm"
            disabled={busy}
            onClick={() => void handleRunPreview()}
          >
            <Play size={14} /> Test Run
          </button>
        )}
        <button
          type="button"
          className="btn btn-primary btn-sm"
          disabled={busy}
          onClick={() => void handleSubmit()}
        >
          <Send size={14} /> {busy ? "Checking..." : "Submit Answer"}
        </button>
      </div>

      {runPreview && (
        <div style={{ marginTop: "0.75rem" }}>
          <pre className={`console-box ${runPreview.compiled ? "" : "error"}`}>
            {runPreview.compiled
              ? runPreview.stdout || "(no stdout)"
              : runPreview.compileError ?? runPreview.stderr}
          </pre>
          {runPreview.testCaseResults && runPreview.testCaseResults.length > 0 && (
            <div style={{ display: "grid", gap: "0.35rem", marginTop: "0.5rem" }}>
              {runPreview.testCaseResults.map((tc, idx) => (
                <div
                  key={idx}
                  style={{
                    fontSize: "0.84rem",
                    padding: "0.45rem 0.65rem",
                    borderRadius: 8,
                    background: tc.passed ? "var(--emerald-soft)" : "var(--rose-soft)",
                    color: tc.passed ? "#065f46" : "#be123c",
                  }}
                >
                  {tc.passed ? "✅" : "❌"} {tc.description} — Expected: <code>{tc.expectedOutput}</code> · Got:{" "}
                  <code>{tc.actualOutput || "(empty)"}</code>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {feedback && (
        <div
          style={{
            marginTop: "0.75rem",
            fontWeight: 700,
            color: feedback.passed ? "#065f46" : "#be123c",
          }}
        >
          {feedback.text}
        </div>
      )}
    </article>
  );
}

