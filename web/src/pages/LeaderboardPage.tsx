import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Trophy } from "lucide-react";
import type { StandardGrade } from "@clearnquest/shared-contracts";
import { api } from "../api/client";

export function LeaderboardPage() {
  const [grade, setGrade] = useState<StandardGrade | undefined>(undefined);
  const { data, isLoading } = useQuery({
    queryKey: ["leaderboard", grade ?? "all"],
    queryFn: () => api.getLeaderboard(grade),
  });

  const entries = data?.entries ?? [];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
      <section className="card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "1rem", flexWrap: "wrap" }}>
          <div>
            <h1 style={{ margin: 0, display: "flex", alignItems: "center", gap: "0.5rem" }}>
              <Trophy color="#f59e0b" /> C-Learn Quest Leaderboard
            </h1>
            <p style={{ margin: "0.25rem 0 0", color: "var(--muted)" }}>
              Rankings combine School Web XP and synced Android offline practice!
            </p>
          </div>
          <div className="grade-tabs">
            <button
              type="button"
              className={`grade-tab ${grade === undefined ? "active" : ""}`}
              onClick={() => setGrade(undefined)}
            >
              All Classes
            </button>
            {([5, 6, 7, 8, 9, 10] as StandardGrade[]).map((g) => (
              <button
                key={g}
                type="button"
                className={`grade-tab ${grade === g ? "active" : ""}`}
                onClick={() => setGrade(g)}
              >
                Class {g}
              </button>
            ))}
          </div>
        </div>
      </section>

      {isLoading ? (
        <div className="card">Loading leaderboard...</div>
      ) : (
        <section className="card">
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Rank</th>
                  <th>Student</th>
                  <th>Class</th>
                  <th>Level</th>
                  <th>Total XP</th>
                  <th>Coins</th>
                  <th>Streak</th>
                  <th>Badges</th>
                </tr>
              </thead>
              <tbody>
                {entries.map((entry) => (
                  <tr key={entry.studentId}>
                    <td>
                      <strong>
                        {entry.rank === 1 ? "🥇" : entry.rank === 2 ? "🥈" : entry.rank === 3 ? "🥉" : `#${entry.rank}`}
                      </strong>
                    </td>
                    <td>
                      <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                        <span style={{ fontSize: "1.35rem" }}>{entry.avatarEmoji}</span>
                        <div>
                          <strong>{entry.fullName}</strong>
                          <div style={{ fontSize: "0.78rem", color: "var(--muted)" }}>@{entry.username}</div>
                        </div>
                      </div>
                    </td>
                    <td>Class {entry.standardGrade}</td>
                    <td><span className="tag tag-indigo">Lv {entry.currentLevel}</span></td>
                    <td><strong>{entry.totalXp} XP</strong></td>
                    <td>🪙 {entry.coins}</td>
                    <td>🔥 {entry.streakDays}d</td>
                    <td>🏅 {entry.badgesCount}</td>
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

