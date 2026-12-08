import { useQuery } from "@tanstack/react-query";
import { Award, BarChart3, CheckCircle2, Smartphone } from "lucide-react";
import { api } from "../api/client";

export function StudentProgressPage() {
  const { data, isLoading } = useQuery({
    queryKey: ["student-progress"],
    queryFn: () => api.getStudentProgress(),
  });

  if (isLoading || !data) return <div className="card">Loading your progress report...</div>;

  const { summary, chapterBreakdown, badges, xpLedger } = data;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
      <section className="grid-4">
        <div className="card">
          <div style={{ color: "var(--muted)", fontSize: "0.85rem" }}>Lessons Completed</div>
          <div style={{ fontSize: "1.75rem", fontWeight: 800 }}>
            {summary.lessonsCompleted} / {summary.totalLessonsInGrade}
          </div>
          <div style={{ fontSize: "0.8rem", color: "var(--emerald)" }}>
            {summary.lessonsUnlocked} lessons unlocked
          </div>
        </div>
        <div className="card">
          <div style={{ color: "var(--muted)", fontSize: "0.85rem" }}>Average Quiz Score</div>
          <div style={{ fontSize: "1.75rem", fontWeight: 800 }}>{summary.averageQuizScore}%</div>
          <div style={{ fontSize: "0.8rem", color: "var(--muted)" }}>Across topic checkpoints</div>
        </div>
        <div className="card">
          <div style={{ color: "var(--muted)", fontSize: "0.85rem" }}>Activities Solved</div>
          <div style={{ fontSize: "1.75rem", fontWeight: 800 }}>{summary.activitiesPassed}</div>
          <div style={{ fontSize: "0.8rem", color: "var(--muted)" }}>
            {summary.onlineAttempts} web · {summary.offlineSyncedAttempts} offline synced
          </div>
        </div>
        <div className="card">
          <div style={{ color: "var(--muted)", fontSize: "0.85rem" }}>Badges Earned</div>
          <div style={{ fontSize: "1.75rem", fontWeight: 800 }}>
            {badges.filter((b) => b.earned).length} / {badges.length}
          </div>
          <div style={{ fontSize: "0.8rem", color: "var(--primary)" }}>Keep collecting!</div>
        </div>
      </section>

      <section className="card">
        <h2 style={{ marginTop: 0, display: "flex", alignItems: "center", gap: "0.45rem" }}>
          <Award color="#f59e0b" /> Achievements & Badges Gallery
        </h2>
        <div className="grid-3">
          {badges.map((b) => (
            <div
              key={b.id}
              style={{
                border: b.earned ? "2px solid #fbbf24" : "1px solid var(--border)",
                background: b.earned ? "#fffbeb" : "#f8fafc",
                borderRadius: 14,
                padding: "0.95rem",
                opacity: b.earned ? 1 : 0.6,
              }}
            >
              <div style={{ fontSize: "2rem" }}>{b.icon}</div>
              <h4 style={{ margin: "0.35rem 0 0.2rem" }}>{b.title}</h4>
              <p style={{ margin: 0, fontSize: "0.85rem", color: "var(--muted)" }}>{b.description}</p>
              <div style={{ marginTop: "0.5rem" }}>
                <span className={`tag ${b.earned ? "tag-amber" : "tag-slate"}`}>
                  {b.earned ? `Earned · +${b.xpBonus} XP` : `Locked · +${b.xpBonus} XP`}
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="card">
        <h2 style={{ marginTop: 0, display: "flex", alignItems: "center", gap: "0.45rem" }}>
          <BarChart3 color="var(--primary)" /> Chapter-by-Chapter Progress Report
        </h2>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Class</th>
                <th>Lesson</th>
                <th>Status</th>
                <th>Best Test</th>
                <th>Practice Lab</th>
              </tr>
            </thead>
            <tbody>
              {chapterBreakdown.map((ch) => (
                <tr key={ch.lessonId}>
                  <td>Class {ch.standardGrade}</td>
                  <td><strong>{ch.lessonTitle}</strong></td>
                  <td>
                    {ch.topicTestPassed ? (
                      <span className="tag tag-green"><CheckCircle2 size={12} /> Passed</span>
                    ) : ch.unlocked ? (
                      <span className="tag tag-indigo">Unlocked</span>
                    ) : (
                      <span className="tag tag-slate">Locked</span>
                    )}
                  </td>
                  <td>{ch.bestTestScore !== null ? `${ch.bestTestScore}%` : "—"}</td>
                  <td>{ch.activitiesCompleted} / {ch.totalActivities}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {xpLedger.length > 0 && (
        <section className="card">
          <h3 style={{ marginTop: 0, display: "flex", alignItems: "center", gap: "0.45rem" }}>
            <Smartphone size={18} /> XP & Coins History
          </h3>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Reason</th>
                  <th>XP</th>
                  <th>Coins</th>
                  <th>Date</th>
                </tr>
              </thead>
              <tbody>
                {xpLedger.map((entry) => (
                  <tr key={entry.id}>
                    <td><span className="tag tag-indigo">{entry.reason}</span></td>
                    <td>+{entry.deltaXp} XP</td>
                    <td>+{entry.deltaCoins} 🪙</td>
                    <td>{new Date(entry.createdAtIso).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

