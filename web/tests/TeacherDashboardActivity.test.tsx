import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { api } from "../src/api/client";
import { TeacherDashboardPage } from "../src/pages/TeacherDashboardPage";

vi.mock("../src/context/AuthContext", () => ({
  useAuth: () => ({
    user: {
      id: "user-teacher-sharma",
      email: "sharma@clearnquest.school",
      username: "sharma",
      fullName: "Priya Sharma",
      role: "TEACHER",
      teacherProfile: {
        id: "teacher-1",
        userId: "user-teacher-sharma",
        schoolName: "Sunrise Public School",
        subjectFocus: "C Programming",
      },
    },
    loading: false,
    login: vi.fn(),
    register: vi.fn(),
    refreshUser: vi.fn(),
    logout: vi.fn(),
  }),
}));

describe("Teacher Dashboard Activity Feed & Synced Reports", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("displays online and offline-synced activities, daily challenges, stats, and student detail report", async () => {
    vi.spyOn(api, "getTeacherOverview").mockResolvedValue({
      stats: {
        totalClasses: 2,
        totalStudents: 2,
        activeAssignments: 1,
        offlineSyncedSessions: 2,
        onlineSessions: 1,
        dailyChallengeAttemptsCount: 1,
        averageXp: 210,
      },
      classes: [
        {
          id: "class-5a",
          name: "Class 5A — Seedling Coders",
          joinCode: "CLQ-5A",
          standardGrade: 5,
          studentCount: 1,
          assignmentCount: 1,
        },
      ],
      recentSyncs: [
        {
          studentId: "student-maya",
          studentName: "Maya Nair",
          username: "maya",
          activityTitle: "Daily Challenge: Today's C Quest",
          kind: "DAILY_CHALLENGE",
          source: "ANDROID_OFFLINE_SYNC",
          passed: true,
          scorePercent: 100,
          completedAtIso: "2026-12-06T06:00:00.000Z",
          syncedAtIso: "2026-12-06T06:05:00.000Z",
        },
      ],
      recentActivity: [
        {
          id: "act-feed-1",
          studentId: "student-maya",
          studentName: "Maya Nair",
          username: "maya",
          classroomName: "Class 5A — Seedling Coders",
          title: "Daily Challenge: Today's C Quest",
          kind: "DAILY_CHALLENGE",
          source: "ANDROID_OFFLINE_SYNC",
          passed: true,
          scorePercent: 100,
          completedAtIso: "2026-12-06T06:00:00.000Z",
          syncedAtIso: "2026-12-06T06:05:00.000Z",
        },
        {
          id: "act-feed-2",
          studentId: "student-aarav",
          studentName: "Aarav Patel",
          username: "aarav",
          classroomName: "Class 6A — Explorer Coders",
          title: "Variables Quiz",
          kind: "QUIZ" as unknown as "ACTIVITY",
          source: "WEB_ONLINE",
          passed: true,
          scorePercent: 100,
          completedAtIso: "2026-12-06T05:30:00.000Z",
          syncedAtIso: null,
        },
      ],
    });

    vi.spyOn(api, "getTeacherStudents").mockResolvedValue({
      students: [
        {
          studentId: "student-maya",
          userId: "user-student-maya",
          fullName: "Maya Nair",
          username: "maya",
          avatarEmoji: "🐼",
          standardGrade: 5,
          classroomName: "Class 5A — Seedling Coders",
          totalXp: 195,
          coins: 85,
          currentLevel: 2,
          streakDays: 3,
          lastSyncedAt: "2026-12-06T06:05:00.000Z",
          lessonsCompleted: 1,
        },
      ],
    });

    vi.spyOn(api, "getTeacherAssignments").mockResolvedValue({ assignments: [] });
    vi.spyOn(api, "getCurriculum").mockResolvedValue({ tracks: [] });
    vi.spyOn(api, "getTeacherStudentProgress").mockResolvedValue({
      student: {
        id: "user-student-maya",
        email: "maya@clearnquest.school",
        username: "maya",
        fullName: "Maya Nair",
        role: "STUDENT",
        studentProfile: {
          id: "student-maya",
          userId: "user-student-maya",
          standardGrade: 5,
          classroomId: "class-5a",
          classroomName: "Class 5A — Seedling Coders",
          avatarEmoji: "🐼",
          totalXp: 195,
          coins: 85,
          currentLevel: 2,
          streakDays: 3,
          lastSyncedAt: "2026-12-06T06:05:00.000Z",
        },
      },
      report: {
        student: {
          id: "student-maya",
          userId: "user-student-maya",
          standardGrade: 5,
          classroomId: "class-5a",
          classroomName: "Class 5A — Seedling Coders",
          avatarEmoji: "🐼",
          totalXp: 195,
          coins: 85,
          currentLevel: 2,
          streakDays: 3,
          lastSyncedAt: "2026-12-06T06:05:00.000Z",
        },
        user: {
          id: "user-student-maya",
          email: "maya@clearnquest.school",
          username: "maya",
          fullName: "Maya Nair",
          role: "STUDENT",
        },
        summary: {
          lessonsUnlocked: 2,
          lessonsCompleted: 1,
          totalLessonsInGrade: 3,
          activitiesPassed: 2,
          onlineAttempts: 1,
          offlineSyncedAttempts: 2,
          averageQuizScore: 100,
        },
        chapterBreakdown: [],
        xpLedger: [],
        badges: [],
        dailyChallengeAttempts: [
          {
            id: "dc-1",
            challengeId: "daily-default",
            title: "Today's C Quest",
            passed: true,
            scorePercent: 100,
            source: "ANDROID_OFFLINE_SYNC",
            submittedCode: 'int main(){return 0;}',
            submittedAtIso: "2026-12-06T06:00:00.000Z",
            syncedAtIso: "2026-12-06T06:05:00.000Z",
          },
        ],
        recentAttempts: [
          {
            id: "dc-1",
            title: "Daily Challenge: Today's C Quest",
            kind: "DAILY_CHALLENGE",
            passed: true,
            scorePercent: 100,
            source: "ANDROID_OFFLINE_SYNC",
            completedAtIso: "2026-12-06T06:00:00.000Z",
            syncedAtIso: "2026-12-06T06:05:00.000Z",
          },
        ],
      },
      codingSubmissions: [],
    });

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <TeacherDashboardPage />
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(await screen.findByText(/Online & Synced Student Activity/i)).toBeTruthy();
    expect(await screen.findByText(/1 online · 1 daily challenges · Avg XP: 210/i)).toBeTruthy();
    expect(screen.getAllByText(/Maya Nair/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("Daily Challenge: Today's C Quest")).toBeTruthy();
    expect(screen.getByText("Variables Quiz")).toBeTruthy();
    expect(screen.getByText("Android Offline Sync")).toBeTruthy();
    expect(screen.getByText("School Web")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /View Report/i }));

    await waitFor(() => {
      expect(screen.getByText(/Daily Challenge Attempts/i)).toBeTruthy();
      expect(screen.getByText("Today's C Quest")).toBeTruthy();
      expect(screen.getByText(/Recent Activity Timeline/i)).toBeTruthy();
    });
  });
});

