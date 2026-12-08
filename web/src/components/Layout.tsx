import { Link, useLocation } from "react-router-dom";
import { Award, BookOpen, Flame, Coins, LogOut, Trophy, Users, Sparkles } from "lucide-react";
import { useAuth } from "../context/AuthContext";

export function Layout({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth();
  const location = useLocation();
  const isTeacher = user?.role === "TEACHER" || user?.role === "ADMIN";
  const student = user?.studentProfile;

  const navItems = isTeacher
    ? [
        { to: "/teacher", label: "Teacher Hub", icon: <Users size={16} /> },
        { to: "/teacher/leaderboard", label: "Leaderboard", icon: <Trophy size={16} /> },
      ]
    : [
        { to: "/student", label: "Learn", icon: <BookOpen size={16} /> },
        { to: "/student/progress", label: "Progress & Badges", icon: <Award size={16} /> },
        { to: "/student/leaderboard", label: "Leaderboard", icon: <Trophy size={16} /> },
      ];

  return (
    <div className="app-shell">
      <header className="topbar">
        <Link to={isTeacher ? "/teacher" : "/student"} className="brand">
          <span className="brand-badge">C</span>
          <span>C-Learn Quest</span>
          <span className="tag tag-indigo">School Portal</span>
        </Link>

        {user && (
          <nav className="nav-pills" aria-label="Portal Navigation">
            {navItems.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className={`nav-pill ${location.pathname === item.to ? "active" : ""}`}
              >
                {item.icon}
                {item.label}
              </Link>
            ))}
          </nav>
        )}

        {user && (
          <div className="topbar-stats">
            {student && (
              <>
                <span className="stat-chip xp" title="Experience Points">
                  <Sparkles size={15} /> {student.totalXp} XP · Lv {student.currentLevel}
                </span>
                <span className="stat-chip coins" title="Coins">
                  <Coins size={15} /> {student.coins}
                </span>
                <span className="stat-chip streak" title="Learning Streak">
                  <Flame size={15} /> {student.streakDays}d
                </span>
              </>
            )}
            <span className="tag tag-slate">
              {student?.avatarEmoji ?? "👩‍🏫"} {user.fullName}
            </span>
            <button type="button" className="btn btn-outline btn-sm" onClick={logout}>
              <LogOut size={14} /> Logout
            </button>
          </div>
        )}
      </header>

      <main className="main-container">{children}</main>
    </div>
  );
}

