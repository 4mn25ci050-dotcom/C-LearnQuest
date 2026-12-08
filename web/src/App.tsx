import { Navigate, Route, Routes } from "react-router-dom";
import type { UserRole } from "@clearnquest/shared-contracts";
import { Layout } from "./components/Layout";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { LeaderboardPage } from "./pages/LeaderboardPage";
import { LessonWorkspacePage } from "./pages/LessonWorkspacePage";
import { LoginPage } from "./pages/LoginPage";
import { StudentDashboardPage } from "./pages/StudentDashboardPage";
import { StudentProgressPage } from "./pages/StudentProgressPage";
import { TeacherDashboardPage } from "./pages/TeacherDashboardPage";

export function RoleRoute({
  allowedRoles,
  currentRole,
  children,
}: {
  allowedRoles: UserRole[];
  currentRole: UserRole | null;
  children: React.ReactNode;
}) {
  if (!currentRole || !allowedRoles.includes(currentRole)) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
}

function ProtectedRoute({
  allowedRoles,
  children,
}: {
  allowedRoles: UserRole[];
  children: React.ReactNode;
}) {
  const { user, loading } = useAuth();
  if (loading) return <div className="card">Loading session...</div>;
  return (
    <RoleRoute allowedRoles={allowedRoles} currentRole={user?.role ?? null}>
      <Layout>{children}</Layout>
    </RoleRoute>
  );
}

export function AppRoutes() {
  const { user } = useAuth();
  return (
    <Routes>
      <Route
        path="/login"
        element={
          user ? (
            <Navigate
              to={user.role === "TEACHER" || user.role === "ADMIN" ? "/teacher" : "/student"}
              replace
            />
          ) : (
            <LoginPage />
          )
        }
      />
      <Route
        path="/student"
        element={
          <ProtectedRoute allowedRoles={["STUDENT"]}>
            <StudentDashboardPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/student/lesson/:id"
        element={
          <ProtectedRoute allowedRoles={["STUDENT"]}>
            <LessonWorkspacePage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/student/progress"
        element={
          <ProtectedRoute allowedRoles={["STUDENT"]}>
            <StudentProgressPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/student/leaderboard"
        element={
          <ProtectedRoute allowedRoles={["STUDENT"]}>
            <LeaderboardPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/teacher"
        element={
          <ProtectedRoute allowedRoles={["TEACHER", "ADMIN"]}>
            <TeacherDashboardPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/teacher/leaderboard"
        element={
          <ProtectedRoute allowedRoles={["TEACHER", "ADMIN"]}>
            <LeaderboardPage />
          </ProtectedRoute>
        }
      />
      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  );
}

export function App() {
  return (
    <AuthProvider>
      <AppRoutes />
    </AuthProvider>
  );
}
