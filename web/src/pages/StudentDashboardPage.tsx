import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BookOpen,
  CheckCircle2,
  ClipboardList,
  Lock,
  Play,
  Sparkles,
  Zap,
} from "lucide-react";
import type { StandardGrade } from "@clearnquest/shared-contracts";
import { api } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { BadgeModal, type UnlockedBadgeNotice } from "../components/BadgeModal";

export function StudentDashboardPage() {
  const { refreshUser } = useAuth();
  const queryClient = useQueryClient();
  const { data, isLoading, error } = useQuery({
    queryKey: ["student-dashboard"],
    queryFn: () => api.getStudentDashboard(),
  });

  const [selectedGrade, setSelectedGrade] = useState<StandardGrade>(6);
  const [dailyCode, setDailyCode] = useState("");
  const [dailyChoice, setDailyChoice] = useState<number>(0);
  const [dailyFeedback, setDailyFeedback] = useState<string | null>(null);
  const [dailyBusy, setDailyBusy] = useState(false);
  const [newBadges, setNewBadges] = useState<UnlockedBadgeNotice[]>([]);

  useEffect(() => {
    if (data?.profile) {
      setSelectedGrade(data.profile.standardGrade as StandardGrade);
    }
  }, [data?.profile?.standardGrade]);

  useEffect(() => {
    if (data?.dailyChallenge?.starterCode) {
      setDailyCode(data.dailyChallenge.starterCode);
    }
  }, [data?.dailyChallenge?.id]);

  if (isLoading) return <div className="card">Loading your C-Learn Quest adventure...</div>;
  if (error || !data) {
    return <div className="card">Could not load dashboard: {(error as Error)?.message}</div>;
  }

  const { profile, user, dailyChallenge, badges, assignments, recentActivity, gradeTracks } = data;
  const activeTrack = gradeTracks.find((t) => t.standardGrade === selectedGrade) ?? gradeTracks[0];
  const xpIntoLevel = profile.totalXp % 150;
  const levelProgressPct = Math.round((xpIntoLevel / 150) * 100);

  async function handleGradeSwitch(newGrade: StandardGrade) {
    setSelectedGrade(newGrade);
    if (newGrade !== profile.standardGrade) {
      await api.updateStudentProfile({ standardGrade: newGrade });
      await Promise.all([
        refreshUser(),
        queryClient.invalidateQueries({ queryKey: ["student-dashboard"] }),
      ]);
    }
  }

  async function handleDailySubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!dailyChallenge) return;
    setDailyBusy(true);
    setDailyFeedback(null);
    try {
      const res = await api.submitDailyChallenge(
        dailyChallenge.type === "QUIZ"
          ? { selectedIndex: dailyChoice }
          : { submittedCode: dailyCode }
      );
      setDailyFeedback(
        res.passed
          ? `✅ ${res.feedback} (+${res.xpEarned} XP, +${res.coinsEarned} Coins)`
          : `❌ ${res.feedback}`
      );
      if (res.newlyEarnedBadges.length > 0) {
        setNewBadges(res.newlyEarnedBadges);
      }
      await Promise.all([
        refreshUser(),
        queryClient.invalidateQueries({ queryKey: ["student-dashboard"] }),
      ]);
    } catch (err) {
      setDailyFeedback((err as Error).message);
    } finally {
      setDailyBusy(false);
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1.35rem" }}>
      <BadgeModal badges={newBadges} onClose={() => setNewBadges([])} />

      {/* Hero Banner */}
      <section className="hero-card">
        <div style={{ display: "flex", gap: "1rem", alignItems: "center" }}>
          <div
            style={{
              width: 68,
              height: 68,
              borderRadius: 20,
              background: "rgba(255,255,255,0.2)",
              display: "grid",
              placeItems: "center",
              fontSize: "2.2rem",
            }}
          >
            {profile.avatarEmoji}
          </div>
          <div>
            <div style={{ opacity: 0.9, fontSize: "0.9rem", fontWeight: 600 }}>
              {profile.classroomName ?? `Class ${profile.standardGrade} Explorer`}
            </div>
            <h1 style={{ margin: "0.15rem 0", fontSize: "1.65rem" }}>
              Welcome back, {user.fullName}!
            </h1>
            <div style={{ display: "flex", gap: "0.75rem", alignItems: "center", flexWrap: "wrap" }}>
              <span>Level {profile.currentLevel}</span>
              <span>•</span>
              <span>{profile.totalXp} XP</span>
              <span>•</span>
              <span>🪙 {profile.coins} Coins</span>
              <span>•</span>
              <span>🔥 {profile.streakDays}-day streak</span>
            </div>
          </div>
        </div>

        <div style={{ minWidth: 240, flex: "0 1 300px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.85rem", marginBottom: 6 }}>
            <span>Level {profile.currentLevel} Progress</span>
            <span>{xpIntoLevel} / 150 XP</span>
          </div>
          <div className="progress-track" style={{ background: "rgba(255,255,255,0.25)" }}>
            <div className="progress-fill" style={{ width: `${levelProgressPct}%` }} />
          </div>
          <div style={{ fontSize: "0.78rem", opacity: 0.9, marginTop: 6 }}>
            {profile.lastSyncedAt
              ? `📱 Android offline app last synced: ${new Date(profile.lastSyncedAt).toLocaleString()}`
              : "📱 Sync your Android phone or tablet anytime with the same login!"}
          </div>
        </div>
      </section>

      {/* Class Selector */}
      <section className="card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "1rem", flexWrap: "wrap" }}>
          <div>
            <h2 style={{ margin: 0, fontSize: "1.1rem" }}>Select Class Track (5th – 10th)</h2>
            <p style={{ margin: "0.2rem 0 0", color: "var(--muted)", fontSize: "0.88rem" }}>
              Switching your class updates your primary learning track while keeping all XP and badges.
            </p>
          </div>
          <div className="grade-tabs" role="tablist" aria-label="Class Selection">
            {([5, 6, 7, 8, 9, 10] as StandardGrade[]).map((g) => (
              <button
                key={g}
                type="button"
                className={`grade-tab ${selectedGrade === g ? "active" : ""}`}
                onClick={() => void handleGradeSwitch(g)}
              >
                Class {g}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Curriculum Path */}
      {activeTrack && (
        <section style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap" }}>
            <h2 style={{ margin: 0 }}>
              {activeTrack.title} ({activeTrack.tierName} Tier)
            </h2>
            <span className="tag tag-indigo">Pass Topic Tests (70%+) to unlock next chapters</span>
          </div>

          {activeTrack.levels.map((level) => (
            <div key={level.id} className="card">
              <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", marginBottom: "1rem" }}>
                <span style={{ fontSize: "1.8rem" }}>{level.icon}</span>
                <div>
                  <h3 style={{ margin: 0 }}>{level.title}</h3>
                  <p style={{ margin: "0.15rem 0 0", color: "var(--muted)", fontSize: "0.9rem" }}>
                    {level.description}
                  </p>
                </div>
              </div>

              <div className="grid-3">
                {level.lessons.map((lesson) => {
                  const completedActs = lesson.activities.filter((a) => a.completed).length;
                  const pct =
                    lesson.activities.length > 0
                      ? Math.round((completedActs / lesson.activities.length) * 100)
                      : lesson.topicTestPassed
                        ? 100
                        : 0;
                  return (
                    <article
                      key={lesson.id}
                      style={{
                        border: lesson.topicTestPassed
                          ? "2px solid var(--emerald)"
                          : "1px solid var(--border)",
                        borderRadius: 14,
                        padding: "1rem",
                        background: lesson.unlocked ? "white" : "#f8fafc",
                        display: "flex",
                        flexDirection: "column",
                        justifyContent: "space-between",
                        gap: "0.85rem",
                      }}
                    >
                      <div>
                        <div style={{ display: "flex", justifyContent: "space-between", gap: "0.5rem", marginBottom: "0.5rem" }}>
                          <span className="tag tag-indigo">Lesson {lesson.orderIndex}</span>
                          {lesson.topicTestPassed ? (
                            <span className="tag tag-green">
                              <CheckCircle2 size={13} /> Completed
                            </span>
                          ) : lesson.unlocked ? (
                            <span className="tag tag-amber">+{lesson.xpReward} XP</span>
                          ) : (
                            <span className="tag tag-slate">
                              <Lock size={13} /> Locked
                            </span>
                          )}
                        </div>
                        <h4 style={{ margin: "0 0 0.35rem", fontSize: "1.02rem" }}>{lesson.title}</h4>
                        <p style={{ margin: 0, color: "var(--muted)", fontSize: "0.86rem", lineHeight: 1.45 }}>
                          {lesson.summary}
                        </p>
                      </div>

                      <div>
                        <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.78rem", color: "var(--muted)", marginBottom: 4 }}>
                          <span>Practice: {completedActs}/{lesson.activities.length}</span>
                          <span>{lesson.estimatedMinutes} min</span>
                        </div>
                        <div className="progress-track">
                          <div className="progress-fill" style={{ width: `${pct}%` }} />
                        </div>
                        <div style={{ marginTop: "0.75rem" }}>
                          <Link
                            to={`/student/lesson/${lesson.id}`}
                            className={`btn btn-sm ${lesson.unlocked ? "btn-primary" : "btn-outline"}`}
                            style={{ width: "100%" }}
                          >
                            {lesson.unlocked ? (
                              <>
                                <Play size={14} /> Open Lesson & Lab
                              </>
                            ) : (
                              <>
                                <BookOpen size={14} /> Preview Lesson
                              </>
                            )}
                          </Link>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          ))}
        </section>
      )}

      {/* Daily Challenge & Teacher Assignments */}
      <section className="grid-2">
        {dailyChallenge && (
          <div className="card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.6rem" }}>
              <span className="tag tag-amber">
                <Zap size={13} /> Daily Mission (+{dailyChallenge.xpReward} XP · +{dailyChallenge.coinReward} 🪙)
              </span>
              {dailyChallenge.completedToday && <span className="tag tag-green">Done Today!</span>}
            </div>
            <h3 style={{ margin: "0 0 0.35rem" }}>{dailyChallenge.title}</h3>
            <p style={{ margin: "0 0 0.85rem", color: "var(--muted)", fontSize: "0.92rem" }}>
              {dailyChallenge.prompt}
            </p>
            <form onSubmit={handleDailySubmit}>
              {dailyChallenge.type === "QUIZ" && dailyChallenge.options ? (
                <div style={{ display: "grid", gap: "0.45rem", marginBottom: "0.8rem" }}>
                  {dailyChallenge.options.map((opt, idx) => (
                    <label key={idx} style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
                      <input
                        type="radio"
                        name="daily-opt"
                        checked={dailyChoice === idx}
                        onChange={() => setDailyChoice(idx)}
                      />
                      <span>{opt}</span>
                    </label>
                  ))}
                </div>
              ) : (
                <textarea
                  className="code-editor"
                  style={{ minHeight: 135, marginBottom: "0.75rem" }}
                  value={dailyCode}
                  onChange={(e) => setDailyCode(e.target.value)}
                />
              )}
              <button type="submit" className="btn btn-emerald btn-sm" disabled={dailyBusy}>
                {dailyBusy ? "Checking..." : "Submit Daily Mission"}
              </button>
              {dailyFeedback && (
                <p style={{ marginTop: "0.6rem", fontWeight: 600, fontSize: "0.9rem" }}>{dailyFeedback}</p>
              )}
            </form>
          </div>
        )}

        <div className="card" style={{ display: "flex", flexDirection: "column", gap: "0.85rem" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h3 style={{ margin: 0, display: "flex", alignItems: "center", gap: "0.45rem" }}>
              <ClipboardList size={18} color="var(--primary)" /> Teacher Assignments
            </h3>
            <span className="tag tag-indigo">{assignments.length} Assigned</span>
          </div>
          {assignments.length === 0 ? (
            <p style={{ color: "var(--muted)", margin: 0 }}>
              No active classroom assignments right now. Explore any Class 5–10 lesson above!
            </p>
          ) : (
            assignments.map((a) => (
              <div
                key={a.id}
                style={{
                  border: "1px solid var(--border)",
                  borderRadius: 12,
                  padding: "0.85rem",
                  background: a.completed ? "var(--emerald-soft)" : "var(--surface-alt)",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", gap: "0.5rem" }}>
                  <strong>{a.title}</strong>
                  <span className={`tag ${a.completed ? "tag-green" : "tag-amber"}`}>
                    {a.completed ? "Completed" : `+${a.bonusXp} Bonus XP`}
                  </span>
                </div>
                <p style={{ margin: "0.3rem 0", fontSize: "0.86rem", color: "var(--muted)" }}>
                  {a.instructions}
                </p>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "0.5rem" }}>
                  <span style={{ fontSize: "0.78rem", color: "var(--muted)" }}>
                    Due {new Date(a.dueDateIso).toLocaleDateString()}
                  </span>
                  <Link to={`/student/lesson/${a.lessonId}`} className="btn btn-outline btn-sm">
                    Go to Lesson
                  </Link>
                </div>
              </div>
            ))
          )}

          <div style={{ borderTop: "1px solid var(--border)", paddingTop: "0.75rem" }}>
            <h4 style={{ margin: "0 0 0.5rem", display: "flex", alignItems: "center", gap: "0.4rem" }}>
              <Sparkles size={16} color="var(--amber)" /> Earned Badges ({badges.filter((b) => b.earned).length}/{badges.length})
            </h4>
            <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
              {badges.slice(0, 6).map((b) => (
                <span
                  key={b.id}
                  title={b.description}
                  className={`tag ${b.earned ? "tag-amber" : "tag-slate"}`}
                  style={{ opacity: b.earned ? 1 : 0.55 }}
                >
                  {b.icon} {b.title}
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Recent Activity */}
      {recentActivity.length > 0 && (
        <section className="card">
          <h3 style={{ marginTop: 0 }}>Recent Activity (Online & Offline Synced)</h3>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Activity</th>
                  <th>Type</th>
                  <th>Source</th>
                  <th>Score</th>
                  <th>When</th>
                </tr>
              </thead>
              <tbody>
                {recentActivity.map((act) => (
                  <tr key={act.id}>
                    <td>
                      <strong>{act.activityTitle}</strong>
                      <div style={{ fontSize: "0.78rem", color: "var(--muted)" }}>{act.lessonTitle}</div>
                    </td>
                    <td><span className="tag tag-indigo">{act.type}</span></td>
                    <td>
                      <span className={`tag ${act.source === "ANDROID_OFFLINE_SYNC" ? "tag-amber" : "tag-slate"}`}>
                        {act.source === "ANDROID_OFFLINE_SYNC" ? "📱 Offline Sync" : "🌐 School Web"}
                      </span>
                    </td>
                    <td>{act.scorePercent}%</td>
                    <td>{new Date(act.completedAtIso).toLocaleString()}</td>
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

