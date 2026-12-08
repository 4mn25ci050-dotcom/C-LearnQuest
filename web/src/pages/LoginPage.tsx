import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Code2, GraduationCap, Sparkles, Wifi, Smartphone } from "lucide-react";
import { useAuth } from "../context/AuthContext";

const AVATARS = ["🦊", "🐼", "🦁", "🐸", "🦉", "🚀", "⚡", "🐱"];

export function LoginPage() {
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [role, setRole] = useState<"STUDENT" | "TEACHER">("STUDENT");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [fullName, setFullName] = useState("");
  const [standardGrade, setStandardGrade] = useState<number>(6);
  const [classroomCode, setClassroomCode] = useState("");
  const [schoolName, setSchoolName] = useState("Sunrise Public School");
  const [avatarEmoji, setAvatarEmoji] = useState("🦊");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleLoginSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const u = await login({ identifier, password });
      navigate(u.role === "TEACHER" || u.role === "ADMIN" ? "/teacher" : "/student");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleRegisterSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const u = await register({
        email,
        username,
        password,
        fullName,
        role,
        standardGrade: role === "STUDENT" ? standardGrade : undefined,
        classroomCode: role === "STUDENT" && classroomCode ? classroomCode : undefined,
        schoolName: role === "TEACHER" ? schoolName : undefined,
        avatarEmoji: role === "STUDENT" ? avatarEmoji : undefined,
      });
      navigate(u.role === "TEACHER" ? "/teacher" : "/student");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function quickDemo(demoUser: string, demoPw: string) {
    setError(null);
    setBusy(true);
    try {
      const u = await login({ identifier: demoUser, password: demoPw });
      navigate(u.role === "TEACHER" || u.role === "ADMIN" ? "/teacher" : "/student");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ maxWidth: 1120, margin: "1.5rem auto", padding: "0 1rem" }}>
      <div className="grid-2" style={{ alignItems: "stretch" }}>
        {/* Left Hero */}
        <section
          className="hero-card"
          style={{
            flexDirection: "column",
            alignItems: "flex-start",
            justifyContent: "space-between",
          }}
        >
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", marginBottom: "1rem" }}>
              <div
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: 14,
                  background: "rgba(255,255,255,0.2)",
                  display: "grid",
                  placeItems: "center",
                  fontWeight: 900,
                  fontSize: "1.4rem",
                }}
              >
                C
              </div>
              <div>
                <h1 style={{ margin: 0, fontSize: "1.8rem" }}>C-Learn Quest</h1>
                <p style={{ margin: 0, opacity: 0.9 }}>
                  Classes 5 to 10 · Interactive C Programming Platform
                </p>
              </div>
            </div>

            <p style={{ fontSize: "1.05rem", lineHeight: 1.6, opacity: 0.95 }}>
              Learn C programming step-by-step from your first <code>printf("Hello!")</code> in Class 5
              all the way to Pointers, Structs, and Algorithms in Class 10.
            </p>

            <div style={{ display: "grid", gap: "0.75rem", marginTop: "1.25rem" }}>
              <div style={{ display: "flex", gap: "0.65rem", alignItems: "center" }}>
                <Wifi size={18} /> <span><strong>School Dashboard:</strong> Online lessons, live C compiler & teacher tracking.</span>
              </div>
              <div style={{ display: "flex", gap: "0.65rem", alignItems: "center" }}>
                <Smartphone size={18} /> <span><strong>Home Android App:</strong> Offline lessons, quizzes & auto-sync.</span>
              </div>
              <div style={{ display: "flex", gap: "0.65rem", alignItems: "center" }}>
                <Sparkles size={18} /> <span><strong>Gamified Quests:</strong> XP, Coins, Badges, Streaks & Class Leaderboards.</span>
              </div>
            </div>
          </div>

          <div
            style={{
              width: "100%",
              background: "rgba(15, 23, 42, 0.25)",
              borderRadius: 16,
              padding: "1rem",
              marginTop: "1.25rem",
            }}
          >
            <div style={{ fontWeight: 700, marginBottom: "0.5rem", fontSize: "0.9rem" }}>
              Quick Demo Access (School Computer Preview)
            </div>
            <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
              <button
                type="button"
                className="btn btn-amber btn-sm"
                disabled={busy}
                onClick={() => void quickDemo("aarav", "student123")}
              >
                <Code2 size={14} /> Student: Aarav (Class 6)
              </button>
              <button
                type="button"
                className="btn btn-emerald btn-sm"
                disabled={busy}
                onClick={() => void quickDemo("maya", "student123")}
              >
                <Code2 size={14} /> Student: Maya (Class 5)
              </button>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                disabled={busy}
                onClick={() => void quickDemo("sharma", "teacher123")}
              >
                <GraduationCap size={14} /> Teacher: Ms. Sharma
              </button>
            </div>
          </div>
        </section>

        {/* Right Auth Card */}
        <section className="card" style={{ padding: "1.75rem" }}>
          <div style={{ display: "flex", gap: "0.5rem", marginBottom: "1.25rem" }}>
            <button
              type="button"
              className={`btn ${mode === "login" ? "btn-primary" : "btn-outline"}`}
              style={{ flex: 1 }}
              onClick={() => {
                setMode("login");
                setError(null);
              }}
            >
              Sign In
            </button>
            <button
              type="button"
              className={`btn ${mode === "register" ? "btn-primary" : "btn-outline"}`}
              style={{ flex: 1 }}
              onClick={() => {
                setMode("register");
                setError(null);
              }}
            >
              Create Account
            </button>
          </div>

          {error && (
            <div
              style={{
                background: "var(--rose-soft)",
                color: "#be123c",
                padding: "0.75rem 1rem",
                borderRadius: 12,
                marginBottom: "1rem",
                fontWeight: 600,
                fontSize: "0.9rem",
              }}
            >
              {error}
            </div>
          )}

          {mode === "login" ? (
            <form onSubmit={handleLoginSubmit}>
              <div className="field">
                <label htmlFor="login-identifier">Username or School Email</label>
                <input
                  id="login-identifier"
                  className="input"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="e.g. aarav or sharma@clearnquest.school"
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="login-password">Password</label>
                <input
                  id="login-password"
                  type="password"
                  className="input"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  required
                />
              </div>
              <button
                type="submit"
                className="btn btn-primary"
                style={{ width: "100%", marginTop: "0.5rem" }}
                disabled={busy}
              >
                {busy ? "Signing In..." : "Enter C-Learn Quest"}
              </button>
            </form>
          ) : (
            <form onSubmit={handleRegisterSubmit}>
              <div style={{ display: "flex", gap: "0.5rem", marginBottom: "0.9rem" }}>
                <button
                  type="button"
                  className={`grade-tab ${role === "STUDENT" ? "active" : ""}`}
                  style={{ flex: 1 }}
                  onClick={() => setRole("STUDENT")}
                >
                  🎒 I am a Student
                </button>
                <button
                  type="button"
                  className={`grade-tab ${role === "TEACHER" ? "active" : ""}`}
                  style={{ flex: 1 }}
                  onClick={() => setRole("TEACHER")}
                >
                  👩‍🏫 I am a Teacher
                </button>
              </div>

              <div className="grid-2" style={{ gap: "0.75rem" }}>
                <div className="field">
                  <label>Full Name</label>
                  <input
                    className="input"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Riya Sharma"
                    required
                  />
                </div>
                <div className="field">
                  <label>Username</label>
                  <input
                    className="input"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="riya_6"
                    required
                  />
                </div>
              </div>

              <div className="grid-2" style={{ gap: "0.75rem" }}>
                <div className="field">
                  <label>Email</label>
                  <input
                    type="email"
                    className="input"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="riya@school.edu"
                    required
                  />
                </div>
                <div className="field">
                  <label>Password (min 6 chars)</label>
                  <input
                    type="password"
                    className="input"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    minLength={6}
                    required
                  />
                </div>
              </div>

              {role === "STUDENT" ? (
                <>
                  <div className="grid-2" style={{ gap: "0.75rem" }}>
                    <div className="field">
                      <label>Select Your Class</label>
                      <select
                        className="select"
                        value={standardGrade}
                        onChange={(e) => setStandardGrade(Number(e.target.value))}
                      >
                        {[5, 6, 7, 8, 9, 10].map((g) => (
                          <option key={g} value={g}>
                            Class {g}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="field">
                      <label>Class Join Code (Optional)</label>
                      <input
                        className="input"
                        value={classroomCode}
                        onChange={(e) => setClassroomCode(e.target.value)}
                        placeholder="e.g. CLQ-6A"
                      />
                    </div>
                  </div>
                  <div className="field">
                    <label>Choose Your Quest Avatar</label>
                    <div style={{ display: "flex", gap: "0.45rem", flexWrap: "wrap" }}>
                      {AVATARS.map((em) => (
                        <button
                          key={em}
                          type="button"
                          onClick={() => setAvatarEmoji(em)}
                          style={{
                            fontSize: "1.4rem",
                            padding: "0.35rem 0.6rem",
                            borderRadius: 10,
                            border:
                              avatarEmoji === em ? "2px solid var(--primary)" : "1px solid var(--border)",
                            background: avatarEmoji === em ? "var(--primary-soft)" : "white",
                            cursor: "pointer",
                          }}
                        >
                          {em}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              ) : (
                <div className="field">
                  <label>School Name</label>
                  <input
                    className="input"
                    value={schoolName}
                    onChange={(e) => setSchoolName(e.target.value)}
                    required
                  />
                </div>
              )}

              <button type="submit" className="btn btn-primary" style={{ width: "100%" }} disabled={busy}>
                {busy ? "Creating Account..." : "Create Account & Start"}
              </button>
            </form>
          )}
        </section>
      </div>
    </div>
  );
}

