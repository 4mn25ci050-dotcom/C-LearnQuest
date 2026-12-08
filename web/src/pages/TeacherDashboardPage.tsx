import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BookPlus,
  CheckCircle2,
  ClipboardList,
  Eye,
  GraduationCap,
  PlusCircle,
  Smartphone,
  Users,
} from "lucide-react";
import type { StandardGrade, TopicTestQuestion } from "@clearnquest/shared-contracts";
import { api } from "../api/client";
import { useAuth } from "../context/AuthContext";

export function TeacherDashboardPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<"classes" | "assignments" | "studio">("classes");
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const overviewQ = useQuery({
    queryKey: ["teacher-overview"],
    queryFn: () => api.getTeacherOverview(),
  });
  const studentsQ = useQuery({
    queryKey: ["teacher-students"],
    queryFn: () => api.getTeacherStudents(),
  });
  const assignmentsQ = useQuery({
    queryKey: ["teacher-assignments"],
    queryFn: () => api.getTeacherAssignments(),
  });
  const curriculumQ = useQuery({
    queryKey: ["teacher-curriculum"],
    queryFn: () => api.getCurriculum(),
  });
  const studentDetailQ = useQuery({
    queryKey: ["teacher-student-detail", selectedStudentId],
    queryFn: () => api.getTeacherStudentProgress(selectedStudentId!),
    enabled: Boolean(selectedStudentId),
  });

  // Form States
  const [newClassName, setNewClassName] = useState("");
  const [newClassGrade, setNewClassGrade] = useState<StandardGrade>(6);
  const [enrollClassId, setEnrollClassId] = useState("");
  const [enrollIdentifier, setEnrollIdentifier] = useState("");

  const [assignClassId, setAssignClassId] = useState("");
  const [assignLessonId, setAssignLessonId] = useState("std6-l1");
  const [assignTitle, setAssignTitle] = useState("");
  const [assignInstructions, setAssignInstructions] = useState("");
  const [assignBonusXp, setAssignBonusXp] = useState(50);

  const [newLessonLevelId, setNewLessonLevelId] = useState("lvl-std6-1");
  const [newLessonTitle, setNewLessonTitle] = useState("");
  const [newLessonSummary, setNewLessonSummary] = useState("");
  const [newLessonNotes, setNewLessonNotes] = useState("### Concept\nExplain C concept here...");
  const [lessonBusy, setLessonBusy] = useState(false);
  const [lessonNotice, setLessonNotice] = useState<string | null>(null);
  const [lessonError, setLessonError] = useState<string | null>(null);

  const [quizLessonId, setQuizLessonId] = useState("std6-l1");
  const [quizTitle, setQuizTitle] = useState("Custom C Checkpoint");
  const [quizPrompt, setQuizPrompt] = useState("");
  const [quizOptA, setQuizOptA] = useState("");
  const [quizOptB, setQuizOptB] = useState("");
  const [quizOptC, setQuizOptC] = useState("");
  const [quizCorrect, setQuizCorrect] = useState(0);
  const [quizBusy, setQuizBusy] = useState(false);
  const [quizNotice, setQuizNotice] = useState<string | null>(null);
  const [quizError, setQuizError] = useState<string | null>(null);

  const overview = overviewQ.data;
  const classes = overview?.classes ?? [];
  const students = studentsQ.data?.students ?? [];
  const assignments = assignmentsQ.data?.assignments ?? [];
  const tracks = curriculumQ.data?.tracks ?? [];
  const allLessons = tracks.flatMap((t) =>
    t.levels.flatMap((l) =>
      l.lessons.map((les) => ({
        id: les.id,
        title: les.title,
        summary: les.summary,
        grade: t.standardGrade,
        levelId: l.id,
        topicTest: les.topicTest ?? null,
      }))
    )
  );
  const allLevels = tracks.flatMap((t) =>
    t.levels.map((l) => ({ id: l.id, title: `${t.title}: ${l.title}`, grade: t.standardGrade }))
  );
  const selectedQuizLesson = allLessons.find((l) => l.id === quizLessonId) ?? allLessons[0] ?? null;
  const publishedLessonsInSelectedLevel = allLessons.filter((l) => l.levelId === newLessonLevelId);

  useEffect(() => {
    if (selectedQuizLesson?.topicTest?.title) {
      setQuizTitle(selectedQuizLesson.topicTest.title);
    } else if (selectedQuizLesson) {
      setQuizTitle(`${selectedQuizLesson.title} Checkpoint`);
    }
  }, [selectedQuizLesson?.id, selectedQuizLesson?.topicTest?.title]);

  async function refreshAll() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["teacher-overview"] }),
      queryClient.invalidateQueries({ queryKey: ["teacher-students"] }),
      queryClient.invalidateQueries({ queryKey: ["teacher-assignments"] }),
      queryClient.invalidateQueries({ queryKey: ["teacher-curriculum"] }),
    ]);
  }

  async function handleCreateClass(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    try {
      const res = await api.createClassroom({ name: newClassName, standardGrade: newClassGrade });
      setNotice(`Created classroom "${res.classroom.name}" (Join code: ${res.classroom.joinCode})`);
      setNewClassName("");
      await refreshAll();
    } catch (err) {
      setErrorMsg((err as Error).message);
    }
  }

  async function handleEnroll(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    const cid = enrollClassId || classes[0]?.id;
    if (!cid) return;
    try {
      const res = await api.enrollStudent(cid, enrollIdentifier);
      setNotice(`Enrolled ${res.studentName} into classroom.`);
      setEnrollIdentifier("");
      await refreshAll();
    } catch (err) {
      setErrorMsg((err as Error).message);
    }
  }

  async function handleCreateAssignment(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    const cid = assignClassId || classes[0]?.id;
    if (!cid) return;
    try {
      const due = new Date(Date.now() + 7 * 86400_000).toISOString();
      const res = await api.createAssignment({
        classroomId: cid,
        lessonId: assignLessonId,
        title: assignTitle,
        instructions: assignInstructions,
        dueDateIso: due,
        bonusXp: assignBonusXp,
      });
      setNotice(`Assigned "${res.assignment.title}" to class.`);
      setAssignTitle("");
      setAssignInstructions("");
      await refreshAll();
    } catch (err) {
      setErrorMsg((err as Error).message);
    }
  }

  async function handleCreateLesson(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setLessonError(null);
    setLessonNotice(null);
    setLessonBusy(true);
    try {
      const res = await api.createLesson({
        levelId: newLessonLevelId,
        title: newLessonTitle.trim(),
        summary: newLessonSummary.trim(),
        notesMarkdown: newLessonNotes,
        difficulty: "BEGINNER",
        estimatedMinutes: 15,
        xpReward: 60,
        coinReward: 25,
        examples: [],
        keyTakeaways: ["Practice in the C Playground!"],
      });
      setLessonNotice(`Published new lesson "${res.lesson.title}".`);
      setNewLessonTitle("");
      setNewLessonSummary("");
      await refreshAll();
      await curriculumQ.refetch();
    } catch (err) {
      setLessonError((err as Error).message);
    } finally {
      setLessonBusy(false);
    }
  }

  async function handleCreateQuiz(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setQuizError(null);
    setQuizNotice(null);
    setQuizBusy(true);
    try {
      const existingQuestions = selectedQuizLesson?.topicTest?.questions ?? [];
      const newQuestion: TopicTestQuestion = {
        id: `tq-${Date.now()}`,
        prompt: quizPrompt.trim(),
        options: [quizOptA, quizOptB, quizOptC].map((opt) => opt.trim()).filter(Boolean),
        correctIndex: quizCorrect,
        explanation: "Created by your teacher.",
      };
      const updatedQuestions = [...existingQuestions, newQuestion];
      const res = await api.createOrUpdateQuiz({
        lessonId: quizLessonId,
        title: quizTitle.trim(),
        passPercent: selectedQuizLesson?.topicTest?.passPercent ?? 70,
        questions: updatedQuestions,
      });
      setQuizNotice(
        `Saved question to "${res.topicTest.title}" (${res.topicTest.questions.length} total questions).`
      );
      setQuizPrompt("");
      setQuizOptA("");
      setQuizOptB("");
      setQuizOptC("");
      setQuizCorrect(0);
      await refreshAll();
      await curriculumQ.refetch();
    } catch (err) {
      setQuizError((err as Error).message);
    } finally {
      setQuizBusy(false);
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
      <section className="hero-card teacher">
        <div>
          <div style={{ opacity: 0.85, fontSize: "0.9rem" }}>
            {user?.teacherProfile?.schoolName ?? "School C-Lab"} · Teacher Portal
          </div>
          <h1 style={{ margin: "0.2rem 0" }}>Welcome, {user?.fullName}</h1>
          <p style={{ margin: 0, opacity: 0.9 }}>
            Manage Classes 5–10, track online & offline-synced progress, and publish C lessons & quizzes.
          </p>
        </div>
        <div className="grade-tabs">
          <button
            type="button"
            className={`grade-tab ${tab === "classes" ? "active" : ""}`}
            onClick={() => setTab("classes")}
          >
            <Users size={15} /> Classes & Students
          </button>
          <button
            type="button"
            className={`grade-tab ${tab === "assignments" ? "active" : ""}`}
            onClick={() => setTab("assignments")}
          >
            <ClipboardList size={15} /> Assignments
          </button>
          <button
            type="button"
            className={`grade-tab ${tab === "studio" ? "active" : ""}`}
            onClick={() => setTab("studio")}
          >
            <BookPlus size={15} /> Lesson & Quiz Studio
          </button>
        </div>
      </section>

      {errorMsg && (
        <div
          className="card"
          style={{
            background: "var(--rose-soft)",
            borderColor: "#fda4af",
            color: "#be123c",
            fontWeight: 700,
          }}
        >
          {errorMsg}
        </div>
      )}

      {notice && (
        <div
          className="card"
          style={{
            background: "var(--emerald-soft)",
            borderColor: "#6ee7b7",
            color: "#065f46",
            fontWeight: 700,
          }}
        >
          {notice}
        </div>
      )}

      {/* KPI Row */}
      {overview && (
        <section className="grid-4">
          <div className="card">
            <div style={{ color: "var(--muted)", fontSize: "0.84rem" }}>Active Classes</div>
            <div style={{ fontSize: "1.7rem", fontWeight: 800 }}>{overview.stats.totalClasses}</div>
          </div>
          <div className="card">
            <div style={{ color: "var(--muted)", fontSize: "0.84rem" }}>Enrolled Students</div>
            <div style={{ fontSize: "1.7rem", fontWeight: 800 }}>{overview.stats.totalStudents}</div>
          </div>
          <div className="card">
            <div style={{ color: "var(--muted)", fontSize: "0.84rem" }}>Active Assignments</div>
            <div style={{ fontSize: "1.7rem", fontWeight: 800 }}>{overview.stats.activeAssignments}</div>
          </div>
          <div className="card">
            <div style={{ color: "var(--muted)", fontSize: "0.84rem" }}>Offline Synced Sessions</div>
            <div style={{ fontSize: "1.7rem", fontWeight: 800 }}>
              {overview.stats.offlineSyncedSessions}
            </div>
            <div style={{ fontSize: "0.78rem", color: "var(--primary)" }}>
              {overview.stats.onlineSessions ?? 0} online ·{" "}
              {overview.stats.dailyChallengeAttemptsCount ?? 0} daily challenges · Avg XP:{" "}
              {overview.stats.averageXp}
            </div>
          </div>
        </section>
      )}

      {tab === "classes" && (
        <>
          <div className="grid-2">
            <section className="card">
              <h3 style={{ marginTop: 0, display: "flex", alignItems: "center", gap: "0.45rem" }}>
                <PlusCircle size={18} color="var(--primary)" /> Create Classroom
              </h3>
              <form onSubmit={handleCreateClass}>
                <div className="field">
                  <label>Classroom Name</label>
                  <input
                    className="input"
                    value={newClassName}
                    onChange={(e) => setNewClassName(e.target.value)}
                    placeholder="e.g. Class 7B — Loop Builders"
                    required
                  />
                </div>
                <div className="field">
                  <label>Grade / Class</label>
                  <select
                    className="select"
                    value={newClassGrade}
                    onChange={(e) => setNewClassGrade(Number(e.target.value) as StandardGrade)}
                  >
                    {[5, 6, 7, 8, 9, 10].map((g) => (
                      <option key={g} value={g}>Class {g}</option>
                    ))}
                  </select>
                </div>
                <button type="submit" className="btn btn-primary btn-sm">Create Class</button>
              </form>
            </section>

            <section className="card">
              <h3 style={{ marginTop: 0, display: "flex", alignItems: "center", gap: "0.45rem" }}>
                <GraduationCap size={18} color="var(--emerald)" /> Enroll Student in Classroom
              </h3>
              <form onSubmit={handleEnroll}>
                <div className="field">
                  <label>Classroom</label>
                  <select
                    className="select"
                    value={enrollClassId || classes[0]?.id || ""}
                    onChange={(e) => setEnrollClassId(e.target.value)}
                  >
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.joinCode})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label>Student Username or Email</label>
                  <input
                    className="input"
                    value={enrollIdentifier}
                    onChange={(e) => setEnrollIdentifier(e.target.value)}
                    placeholder="e.g. aarav or maya"
                    required
                  />
                </div>
                <button type="submit" className="btn btn-emerald btn-sm">Enroll Student</button>
              </form>
            </section>
          </div>

          <section className="card">
            <h3 style={{ marginTop: 0 }}>Your Classrooms</h3>
            <div className="grid-3">
              {classes.map((c) => (
                <div
                  key={c.id}
                  style={{
                    border: "1px solid var(--border)",
                    borderRadius: 14,
                    padding: "0.95rem",
                    background: "var(--surface-alt)",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <span className="tag tag-indigo">Class {c.standardGrade}</span>
                    <span className="tag tag-amber">Code: {c.joinCode}</span>
                  </div>
                  <h4 style={{ margin: "0.5rem 0 0.25rem" }}>{c.name}</h4>
                  <div style={{ fontSize: "0.86rem", color: "var(--muted)" }}>
                    {c.studentCount} students · {c.assignmentCount} assignments
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="card">
            <h3 style={{ marginTop: 0 }}>Student Progress & Offline Sync Monitoring</h3>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Student</th>
                    <th>Class</th>
                    <th>Classroom</th>
                    <th>XP / Level</th>
                    <th>Streak</th>
                    <th>Offline Sync</th>
                    <th>Report</th>
                  </tr>
                </thead>
                <tbody>
                  {students.map((s) => (
                    <tr key={s.studentId}>
                      <td>
                        <strong>{s.avatarEmoji} {s.fullName}</strong>
                        <div style={{ fontSize: "0.78rem", color: "var(--muted)" }}>@{s.username}</div>
                      </td>
                      <td>Class {s.standardGrade}</td>
                      <td>{s.classroomName ?? "Unassigned"}</td>
                      <td><strong>{s.totalXp} XP</strong> (Lv {s.currentLevel})</td>
                      <td>🔥 {s.streakDays}d</td>
                      <td>
                        {s.lastSyncedAt ? (
                          <span className="tag tag-green">
                            <Smartphone size={12} /> {new Date(s.lastSyncedAt).toLocaleDateString()}
                          </span>
                        ) : (
                          <span className="tag tag-slate">Not synced yet</span>
                        )}
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => setSelectedStudentId(s.studentId)}
                        >
                          <Eye size={14} /> View Report
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="card">
            <h3 style={{ marginTop: 0 }}>Online & Synced Student Activity (Including Daily Challenges)</h3>
            {(overview?.recentActivity ?? []).length > 0 ? (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Student</th>
                      <th>Activity</th>
                      <th>Type</th>
                      <th>Source</th>
                      <th>Score & Result</th>
                      <th>Completed / Synced</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(overview?.recentActivity ?? []).map((item) => (
                      <tr key={item.id}>
                        <td>
                          <strong>{item.studentName}</strong>
                          <div style={{ fontSize: "0.78rem", color: "var(--muted)" }}>
                            @{item.username}
                          </div>
                        </td>
                        <td>{item.title}</td>
                        <td>
                          <span className="tag tag-indigo">{item.kind.replace("_", " ")}</span>
                        </td>
                        <td>
                          <span
                            className={`tag ${
                              item.source === "ANDROID_OFFLINE_SYNC" ? "tag-green" : "tag-slate"
                            }`}
                          >
                            {item.source === "ANDROID_OFFLINE_SYNC" ? "Android Offline Sync" : "School Web"}
                          </span>
                        </td>
                        <td>
                          <span className={`tag ${item.passed ? "tag-green" : "tag-amber"}`}>
                            {item.passed ? "Passed" : "Needs Review"} · {item.scorePercent}%
                          </span>
                        </td>
                        <td style={{ fontSize: "0.82rem", color: "var(--muted)" }}>
                          <div>Done: {new Date(item.completedAtIso).toLocaleString()}</div>
                          {item.syncedAtIso && (
                            <div>Synced: {new Date(item.syncedAtIso).toLocaleString()}</div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p style={{ margin: 0, color: "var(--muted)", fontSize: "0.9rem" }}>
                No student online or offline activity recorded yet. Completed lessons, quizzes, coding labs,
                and daily challenges will appear here automatically.
              </p>
            )}
          </section>
        </>
      )}

      {tab === "assignments" && (
        <div className="grid-2" style={{ alignItems: "start" }}>
          <section className="card">
            <h3 style={{ marginTop: 0 }}>Assign C Lesson / Exercise</h3>
            <form onSubmit={handleCreateAssignment}>
              <div className="field">
                <label>Target Classroom</label>
                <select
                  className="select"
                  value={assignClassId || classes[0]?.id || ""}
                  onChange={(e) => setAssignClassId(e.target.value)}
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>Lesson</label>
                <select
                  className="select"
                  value={assignLessonId}
                  onChange={(e) => setAssignLessonId(e.target.value)}
                >
                  {allLessons.map((l) => (
                    <option key={l.id} value={l.id}>
                      Class {l.grade} — {l.title}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>Assignment Title</label>
                <input
                  className="input"
                  value={assignTitle}
                  onChange={(e) => setAssignTitle(e.target.value)}
                  placeholder="e.g. Weekend Loops Lab"
                  required
                />
              </div>
              <div className="field">
                <label>Instructions</label>
                <textarea
                  className="textarea"
                  rows={3}
                  value={assignInstructions}
                  onChange={(e) => setAssignInstructions(e.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label>Bonus XP</label>
                <input
                  type="number"
                  className="input"
                  value={assignBonusXp}
                  onChange={(e) => setAssignBonusXp(Number(e.target.value))}
                  min={10}
                  max={500}
                />
              </div>
              <button type="submit" className="btn btn-primary btn-sm">Publish Assignment</button>
            </form>
          </section>

          <section className="card">
            <h3 style={{ marginTop: 0 }}>Published Assignments</h3>
            <div style={{ display: "grid", gap: "0.75rem" }}>
              {assignments.map((a) => (
                <div
                  key={a.id}
                  style={{
                    border: "1px solid var(--border)",
                    borderRadius: 12,
                    padding: "0.85rem",
                    background: "var(--surface-alt)",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <strong>{a.title}</strong>
                    <span className="tag tag-green">
                      {a.completedCount}/{a.totalStudents} Done
                    </span>
                  </div>
                  <div style={{ fontSize: "0.82rem", color: "var(--muted)", margin: "0.25rem 0" }}>
                    {a.classroomName} · {a.lessonTitle}
                  </div>
                  <p style={{ margin: "0.3rem 0 0", fontSize: "0.88rem" }}>{a.instructions}</p>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {tab === "studio" && (
        <div className="grid-2" style={{ alignItems: "start" }}>
          <section className="card">
            <h3 style={{ marginTop: 0 }}>Create New C Lesson</h3>
            <form onSubmit={handleCreateLesson}>
              <div className="field">
                <label htmlFor="studio-lesson-level">Chapter / Track Level</label>
                <select
                  id="studio-lesson-level"
                  className="select"
                  value={newLessonLevelId}
                  onChange={(e) => {
                    setNewLessonLevelId(e.target.value);
                    setLessonNotice(null);
                    setLessonError(null);
                  }}
                >
                  {allLevels.map((lvl) => (
                    <option key={lvl.id} value={lvl.id}>{lvl.title}</option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="studio-lesson-title">Lesson Title</label>
                <input
                  id="studio-lesson-title"
                  className="input"
                  value={newLessonTitle}
                  onChange={(e) => setNewLessonTitle(e.target.value)}
                  placeholder="e.g. Recursion & Call Stack"
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="studio-lesson-summary">Short Summary</label>
                <input
                  id="studio-lesson-summary"
                  className="input"
                  value={newLessonSummary}
                  onChange={(e) => setNewLessonSummary(e.target.value)}
                  placeholder="What will students learn?"
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="studio-lesson-notes">Lesson Content (Markdown)</label>
                <textarea
                  id="studio-lesson-notes"
                  className="textarea"
                  rows={5}
                  value={newLessonNotes}
                  onChange={(e) => setNewLessonNotes(e.target.value)}
                  required
                />
              </div>
              <button type="submit" className="btn btn-primary btn-sm" disabled={lessonBusy}>
                {lessonBusy ? "Saving Lesson..." : "Save New Lesson"}
              </button>

              {lessonError && (
                <div
                  role="alert"
                  style={{
                    marginTop: "0.75rem",
                    padding: "0.65rem 0.85rem",
                    borderRadius: 10,
                    background: "var(--rose-soft)",
                    border: "1px solid #fda4af",
                    color: "#be123c",
                    fontWeight: 600,
                    fontSize: "0.9rem",
                  }}
                >
                  {lessonError}
                </div>
              )}

              {lessonNotice && (
                <div
                  role="status"
                  style={{
                    marginTop: "0.75rem",
                    padding: "0.65rem 0.85rem",
                    borderRadius: 10,
                    background: "var(--emerald-soft)",
                    border: "1px solid #6ee7b7",
                    color: "#065f46",
                    fontWeight: 600,
                    fontSize: "0.9rem",
                  }}
                >
                  {lessonNotice}
                </div>
              )}
            </form>

            <div style={{ borderTop: "1px solid var(--border)", marginTop: "1.15rem", paddingTop: "1rem" }}>
              <h4 style={{ margin: "0 0 0.6rem" }}>
                Published Lessons ({publishedLessonsInSelectedLevel.length})
              </h4>
              <div style={{ display: "grid", gap: "0.55rem" }}>
                {publishedLessonsInSelectedLevel.map((les) => (
                  <div
                    key={les.id}
                    style={{
                      padding: "0.65rem 0.8rem",
                      borderRadius: 10,
                      border: "1px solid var(--border)",
                      background: "var(--surface-alt)",
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", gap: "0.5rem" }}>
                      <strong>{les.title}</strong>
                      <span className="tag tag-indigo">Class {les.grade}</span>
                    </div>
                    <div style={{ fontSize: "0.82rem", color: "var(--muted)", marginTop: "0.2rem" }}>
                      {les.summary}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>

          <section className="card">
            <h3 style={{ marginTop: 0 }}>Create / Update Lesson Quiz</h3>
            <form onSubmit={handleCreateQuiz}>
              <div className="field">
                <label htmlFor="studio-quiz-lesson">Target Lesson</label>
                <select
                  id="studio-quiz-lesson"
                  className="select"
                  value={quizLessonId}
                  onChange={(e) => {
                    setQuizLessonId(e.target.value);
                    setQuizNotice(null);
                    setQuizError(null);
                  }}
                >
                  {allLessons.map((l) => (
                    <option key={l.id} value={l.id}>
                      Class {l.grade} — {l.title}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="studio-quiz-title">Quiz Title</label>
                <input
                  id="studio-quiz-title"
                  className="input"
                  value={quizTitle}
                  onChange={(e) => setQuizTitle(e.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="studio-quiz-prompt">Question Prompt</label>
                <input
                  id="studio-quiz-prompt"
                  className="input"
                  value={quizPrompt}
                  onChange={(e) => setQuizPrompt(e.target.value)}
                  placeholder="e.g. Which loop checks the condition at the end?"
                  required
                />
              </div>
              <div className="grid-3" style={{ gap: "0.5rem" }}>
                <div className="field">
                  <label htmlFor="studio-quiz-opt-a">Option A</label>
                  <input id="studio-quiz-opt-a" className="input" value={quizOptA} onChange={(e) => setQuizOptA(e.target.value)} required />
                </div>
                <div className="field">
                  <label htmlFor="studio-quiz-opt-b">Option B</label>
                  <input id="studio-quiz-opt-b" className="input" value={quizOptB} onChange={(e) => setQuizOptB(e.target.value)} required />
                </div>
                <div className="field">
                  <label htmlFor="studio-quiz-opt-c">Option C</label>
                  <input id="studio-quiz-opt-c" className="input" value={quizOptC} onChange={(e) => setQuizOptC(e.target.value)} required />
                </div>
              </div>
              <div className="field">
                <label htmlFor="studio-quiz-correct">Correct Answer</label>
                <select
                  id="studio-quiz-correct"
                  className="select"
                  value={quizCorrect}
                  onChange={(e) => setQuizCorrect(Number(e.target.value))}
                >
                  <option value={0}>Option A</option>
                  <option value={1}>Option B</option>
                  <option value={2}>Option C</option>
                </select>
              </div>
              <button type="submit" className="btn btn-emerald btn-sm" disabled={quizBusy}>
                {quizBusy ? "Saving Quiz Question..." : "Save Quiz Question"}
              </button>

              {quizError && (
                <div
                  role="alert"
                  style={{
                    marginTop: "0.75rem",
                    padding: "0.65rem 0.85rem",
                    borderRadius: 10,
                    background: "var(--rose-soft)",
                    border: "1px solid #fda4af",
                    color: "#be123c",
                    fontWeight: 600,
                    fontSize: "0.9rem",
                  }}
                >
                  {quizError}
                </div>
              )}

              {quizNotice && (
                <div
                  role="status"
                  style={{
                    marginTop: "0.75rem",
                    padding: "0.65rem 0.85rem",
                    borderRadius: 10,
                    background: "var(--emerald-soft)",
                    border: "1px solid #6ee7b7",
                    color: "#065f46",
                    fontWeight: 600,
                    fontSize: "0.9rem",
                  }}
                >
                  {quizNotice}
                </div>
              )}
            </form>

            <div style={{ borderTop: "1px solid var(--border)", marginTop: "1.15rem", paddingTop: "1rem" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.6rem", flexWrap: "wrap", gap: "0.4rem" }}>
                <h4 style={{ margin: 0 }}>
                  Saved Quiz: {selectedQuizLesson?.topicTest?.title ?? "No quiz saved yet"}
                </h4>
                <span className="tag tag-indigo">
                  {selectedQuizLesson?.topicTest?.questions.length ?? 0} Questions
                </span>
              </div>

              {selectedQuizLesson?.topicTest && selectedQuizLesson.topicTest.questions.length > 0 ? (
                <div style={{ display: "grid", gap: "0.6rem" }}>
                  {selectedQuizLesson.topicTest.questions.map((q, qi) => (
                    <div
                      key={q.id}
                      style={{
                        padding: "0.7rem 0.85rem",
                        borderRadius: 10,
                        border: "1px solid var(--border)",
                        background: "var(--surface-alt)",
                      }}
                    >
                      <div style={{ fontWeight: 700, fontSize: "0.9rem", marginBottom: "0.35rem" }}>
                        {qi + 1}. {q.prompt}
                      </div>
                      <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap" }}>
                        {q.options.map((opt, oi) => (
                          <span
                            key={oi}
                            className={`tag ${oi === q.correctIndex ? "tag-green" : "tag-slate"}`}
                          >
                            {oi === q.correctIndex && <CheckCircle2 size={12} />}
                            {String.fromCharCode(65 + oi)}: {opt}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p style={{ margin: 0, fontSize: "0.88rem", color: "var(--muted)" }}>
                  No questions saved for this lesson yet. Add a question above!
                </p>
              )}
            </div>
          </section>
        </div>
      )}

      {/* Individual Student Report Modal */}
      {selectedStudentId && studentDetailQ.data && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-card" style={{ maxWidth: 680, maxHeight: "85vh", overflowY: "auto" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h2 style={{ margin: 0 }}>
                {studentDetailQ.data.student.studentProfile?.avatarEmoji}{" "}
                {studentDetailQ.data.student.fullName} — Performance Report
              </h2>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setSelectedStudentId(null)}
              >
                Close
              </button>
            </div>
            <p style={{ color: "var(--muted)" }}>
              Class {studentDetailQ.data.student.studentProfile?.standardGrade} ·{" "}
              {studentDetailQ.data.student.studentProfile?.totalXp} XP ·{" "}
              {studentDetailQ.data.report.summary.onlineAttempts} Online /{" "}
              {studentDetailQ.data.report.summary.offlineSyncedAttempts} Offline Synced Attempts
            </p>
            <h4>Chapter Progress</h4>
            <div style={{ display: "grid", gap: "0.4rem", marginBottom: "1rem" }}>
              {studentDetailQ.data.report.chapterBreakdown
                .filter(
                  (c) =>
                    c.standardGrade === studentDetailQ.data?.student.studentProfile?.standardGrade
                )
                .map((c) => (
                  <div
                    key={c.lessonId}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      padding: "0.5rem 0.75rem",
                      borderRadius: 10,
                      background: "var(--surface-alt)",
                    }}
                  >
                    <span>{c.lessonTitle}</span>
                    <span className={`tag ${c.topicTestPassed ? "tag-green" : "tag-slate"}`}>
                      {c.topicTestPassed ? `Passed (${c.bestTestScore}%)` : "In Progress"}
                    </span>
                  </div>
                ))}
            </div>

            {(studentDetailQ.data.report.dailyChallengeAttempts ?? []).length > 0 && (
              <>
                <h4>Daily Challenge Attempts</h4>
                <div style={{ display: "grid", gap: "0.45rem", marginBottom: "1rem" }}>
                  {(studentDetailQ.data.report.dailyChallengeAttempts ?? []).map((dc) => (
                    <div
                      key={dc.id}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: "0.6rem",
                        padding: "0.55rem 0.75rem",
                        borderRadius: 10,
                        background: "var(--surface-alt)",
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 700, fontSize: "0.9rem" }}>{dc.title}</div>
                        <div style={{ fontSize: "0.78rem", color: "var(--muted)" }}>
                          {dc.source === "ANDROID_OFFLINE_SYNC" ? "Android Offline Sync" : "School Web"} ·{" "}
                          {new Date(dc.submittedAtIso).toLocaleString()}
                        </div>
                      </div>
                      <span className={`tag ${dc.passed ? "tag-green" : "tag-amber"}`}>
                        {dc.passed ? "Passed" : "Incomplete"} · {dc.scorePercent}%
                      </span>
                    </div>
                  ))}
                </div>
              </>
            )}

            {(studentDetailQ.data.report.recentAttempts ?? []).length > 0 && (
              <>
                <h4>Recent Activity Timeline</h4>
                <div style={{ display: "grid", gap: "0.4rem", marginBottom: "1rem" }}>
                  {(studentDetailQ.data.report.recentAttempts ?? []).slice(0, 8).map((att) => (
                    <div
                      key={att.id}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: "0.5rem",
                        padding: "0.45rem 0.75rem",
                        borderRadius: 10,
                        background: "var(--surface-alt)",
                        fontSize: "0.85rem",
                      }}
                    >
                      <div>
                        <strong>{att.title}</strong>
                        <div style={{ fontSize: "0.76rem", color: "var(--muted)" }}>
                          {att.kind.replace("_", " ")} ·{" "}
                          {att.source === "ANDROID_OFFLINE_SYNC" ? "Offline Sync" : "Web Online"} ·{" "}
                          {new Date(att.completedAtIso).toLocaleString()}
                        </div>
                      </div>
                      <span className={`tag ${att.passed ? "tag-green" : "tag-slate"}`}>
                        {att.scorePercent}%
                      </span>
                    </div>
                  ))}
                </div>
              </>
            )}

            {studentDetailQ.data.codingSubmissions.length > 0 && (
              <>
                <h4>Recent C Code Submissions</h4>
                {studentDetailQ.data.codingSubmissions.slice(0, 3).map((sub) => (
                  <div key={sub.id} style={{ marginBottom: "0.75rem" }}>
                    <div style={{ fontSize: "0.84rem", fontWeight: 700 }}>
                      {sub.activityTitle} ({sub.passed ? "✅ Passed" : "❌ Failed"} · {sub.source})
                    </div>
                    <pre className="console-box" style={{ minHeight: "auto" }}>
                      {sub.sourceCode}
                    </pre>
                  </div>
                ))}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

