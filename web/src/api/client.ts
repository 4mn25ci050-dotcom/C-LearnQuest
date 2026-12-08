import type {
  ActivitySubmitRequest,
  ActivitySubmitResponse,
  AuthResponse,
  CreateAssignment,
  CreateClassroom,
  CreateLesson,
  CreateQuiz,
  DailyChallengeDto,
  DailyChallengeSubmit,
  GradeTrackDto,
  LeaderboardEntry,
  LessonDto,
  LoginRequest,
  RegisterRequest,
  RunCCodeRequest,
  RunCCodeResponse,
  StandardGrade,
  TopicTestDto,
  TopicTestSubmitResponse,
  UpdateLesson,
  UpdateStudentProfile,
  UserProfileDto,
} from "@clearnquest/shared-contracts";

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? "/api/v1";

const ACCESS_KEY = "clq_access_token";
const REFRESH_KEY = "clq_refresh_token";
const memoryStorage = new Map<string, string>();

function getStorage(): Pick<Storage, "getItem" | "setItem" | "removeItem"> {
  if (typeof globalThis !== "undefined" && globalThis.localStorage && typeof globalThis.localStorage.getItem === "function") {
    return globalThis.localStorage;
  }
  return {
    getItem: (k) => memoryStorage.get(k) ?? null,
    setItem: (k, v) => {
      memoryStorage.set(k, v);
    },
    removeItem: (k) => {
      memoryStorage.delete(k);
    },
  };
}

export function getStoredTokens() {
  const storage = getStorage();
  return {
    accessToken: storage.getItem(ACCESS_KEY),
    refreshToken: storage.getItem(REFRESH_KEY),
  };
}

export function saveStoredTokens(accessToken: string, refreshToken: string) {
  const storage = getStorage();
  storage.setItem(ACCESS_KEY, accessToken);
  storage.setItem(REFRESH_KEY, refreshToken);
}

export function clearStoredTokens() {
  const storage = getStorage();
  storage.removeItem(ACCESS_KEY);
  storage.removeItem(REFRESH_KEY);
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string
  ) {
    super(message);
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const { accessToken } = getStoredTokens();
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (accessToken && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${accessToken}`);
  }

  const res = await fetch(`${API_BASE}${path}`, { ...init, headers });
  const text = await res.text();
  let data: Record<string, unknown> | null = null;
  if (text) {
    try {
      data = JSON.parse(text) as Record<string, unknown>;
    } catch {
      if (!res.ok) {
        throw new ApiError(res.status, text.slice(0, 160) || `Request failed (${res.status})`);
      }
      throw new ApiError(res.status, "Server returned an unexpected non-JSON response.");
    }
  }
  if (!res.ok) {
    const message = typeof data?.message === "string" ? data.message : `Request failed (${res.status})`;
    throw new ApiError(res.status, message);
  }
  return data as T;
}

export const api = {
  login: (payload: LoginRequest) =>
    request<AuthResponse>("/auth/login", { method: "POST", body: JSON.stringify(payload) }),
  register: (payload: RegisterRequest) =>
    request<AuthResponse>("/auth/register", { method: "POST", body: JSON.stringify(payload) }),
  me: () => request<{ user: UserProfileDto }>("/auth/me"),
  updateStudentProfile: (payload: UpdateStudentProfile) =>
    request<{ user: UserProfileDto }>("/student/profile", {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  getCurriculum: (grade?: StandardGrade) =>
    request<{ tracks: GradeTrackDto[] }>(grade ? `/curriculum?grade=${grade}` : "/curriculum"),
  getLesson: (id: string) => request<{ lesson: LessonDto }>(`/lessons/${id}`),

  submitTopicTest: (lessonId: string, answers: Record<string, number>) =>
    request<TopicTestSubmitResponse>(`/assessments/${lessonId}/submit`, {
      method: "POST",
      body: JSON.stringify({ answers }),
    }),
  runCode: (payload: RunCCodeRequest) =>
    request<RunCCodeResponse>("/code/run", { method: "POST", body: JSON.stringify(payload) }),
  submitActivity: (activityId: string, payload: ActivitySubmitRequest) =>
    request<ActivitySubmitResponse>(`/activities/${activityId}/submit`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getStudentDashboard: () =>
    request<{
      profile: NonNullable<UserProfileDto["studentProfile"]>;
      user: UserProfileDto;
      dailyChallenge: DailyChallengeDto | null;
      badges: Array<{
        id: string;
        code: string;
        title: string;
        description: string;
        icon: string;
        xpBonus: number;
        coinBonus: number;
        earned: boolean;
        earnedAt?: string | null;
      }>;
      assignments: Array<{
        id: string;
        title: string;
        instructions: string;
        lessonId: string;
        lessonTitle: string;
        classroomName: string;
        dueDateIso: string;
        bonusXp: number;
        completed: boolean;
      }>;
      recentActivity: Array<{
        id: string;
        activityTitle: string;
        lessonTitle: string;
        type: string;
        passed: boolean;
        scorePercent: number;
        source: string;
        completedAtIso: string;
      }>;
      gradeTracks: GradeTrackDto[];
    }>("/student/dashboard"),

  getStudentProgress: () =>
    request<{
      student: NonNullable<UserProfileDto["studentProfile"]>;
      user: UserProfileDto;
      summary: {
        lessonsUnlocked: number;
        lessonsCompleted: number;
        totalLessonsInGrade: number;
        activitiesPassed: number;
        onlineAttempts: number;
        offlineSyncedAttempts: number;
        averageQuizScore: number;
      };
      chapterBreakdown: Array<{
        lessonId: string;
        lessonTitle: string;
        standardGrade: number;
        unlocked: boolean;
        topicTestPassed: boolean;
        bestTestScore: number | null;
        activitiesCompleted: number;
        totalActivities: number;
      }>;
      xpLedger: Array<{
        id: string;
        deltaXp: number;
        deltaCoins: number;
        reason: string;
        createdAtIso: string;
      }>;
      badges: Array<{
        id: string;
        code: string;
        title: string;
        description: string;
        icon: string;
        xpBonus: number;
        coinBonus: number;
        earned: boolean;
        earnedAt?: string | null;
      }>;
      dailyChallengeAttempts?: Array<{
        id: string;
        challengeId: string;
        title: string;
        passed: boolean;
        scorePercent: number;
        source: string;
        submittedCode: string | null;
        submittedAtIso: string;
        syncedAtIso: string | null;
      }>;
      recentAttempts?: Array<{
        id: string;
        title: string;
        kind: "ACTIVITY" | "TOPIC_TEST" | "DAILY_CHALLENGE";
        passed: boolean;
        scorePercent: number;
        source: string;
        completedAtIso: string;
        syncedAtIso: string | null;
      }>;
    }>("/student/progress"),

  submitDailyChallenge: (payload: DailyChallengeSubmit) =>
    request<{
      passed: boolean;
      feedback: string;
      xpEarned: number;
      coinsEarned: number;
      totalXp: number;
      coins: number;
      newlyEarnedBadges: Array<{
        id: string;
        code: string;
        title: string;
        description: string;
        icon: string;
      }>;
    }>("/daily-challenge/submit", { method: "POST", body: JSON.stringify(payload) }),

  getLeaderboard: (grade?: StandardGrade) =>
    request<{ entries: LeaderboardEntry[] }>(grade ? `/leaderboard?grade=${grade}` : "/leaderboard"),

  // Teacher APIs
  getTeacherOverview: () =>
    request<{
      stats: {
        totalClasses: number;
        totalStudents: number;
        activeAssignments: number;
        offlineSyncedSessions: number;
        onlineSessions?: number;
        dailyChallengeAttemptsCount?: number;
        averageXp: number;
      };
      classes: Array<{
        id: string;
        name: string;
        joinCode: string;
        standardGrade: number;
        studentCount: number;
        assignmentCount: number;
      }>;
      recentSyncs: Array<{
        studentId?: string;
        studentName: string;
        username: string;
        activityTitle: string;
        kind?: "ACTIVITY" | "TOPIC_TEST" | "DAILY_CHALLENGE";
        source?: string;
        passed: boolean;
        scorePercent: number;
        completedAtIso?: string;
        syncedAtIso: string;
      }>;
      recentActivity?: Array<{
        id: string;
        studentId: string;
        studentName: string;
        username: string;
        classroomName: string | null;
        title: string;
        kind: "ACTIVITY" | "TOPIC_TEST" | "DAILY_CHALLENGE";
        source: string;
        passed: boolean;
        scorePercent: number;
        completedAtIso: string;
        syncedAtIso: string | null;
      }>;
    }>("/teacher/overview"),

  createClassroom: (payload: CreateClassroom) =>
    request<{ classroom: { id: string; name: string; joinCode: string; standardGrade: number } }>(
      "/teacher/classes",
      { method: "POST", body: JSON.stringify(payload) }
    ),

  enrollStudent: (classId: string, studentIdentifier: string) =>
    request<{ enrolled: boolean; studentName: string }>(`/teacher/classes/${classId}/students`, {
      method: "POST",
      body: JSON.stringify({ studentIdentifier }),
    }),

  getTeacherStudents: () =>
    request<{
      students: Array<{
        studentId: string;
        userId: string;
        fullName: string;
        username: string;
        avatarEmoji: string;
        standardGrade: number;
        classroomName: string | null;
        totalXp: number;
        coins: number;
        currentLevel: number;
        streakDays: number;
        lastSyncedAt: string | null;
        lessonsCompleted: number;
      }>;
    }>("/teacher/students"),

  getTeacherStudentProgress: (studentId: string) =>
    request<{
      student: UserProfileDto;
      report: Awaited<ReturnType<typeof api.getStudentProgress>>;
      codingSubmissions: Array<{
        id: string;
        activityTitle: string;
        sourceCode: string;
        passed: boolean;
        stdout: string;
        source: string;
        submittedAtIso: string;
      }>;
    }>(`/teacher/students/${studentId}/progress`),

  getTeacherAssignments: () =>
    request<{
      assignments: Array<{
        id: string;
        title: string;
        instructions: string;
        classroomId: string;
        classroomName: string;
        lessonId: string;
        lessonTitle: string;
        dueDateIso: string;
        bonusXp: number;
        completedCount: number;
        totalStudents: number;
      }>;
    }>("/teacher/assignments"),

  createAssignment: (payload: CreateAssignment) =>
    request<{ assignment: { id: string; title: string } }>("/teacher/assignments", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  createOrUpdateQuiz: (payload: CreateQuiz) =>
    request<{ topicTest: TopicTestDto }>("/teacher/quizzes", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  createLesson: (payload: CreateLesson) =>
    request<{ lesson: LessonDto }>("/teacher/lessons", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateLesson: (id: string, payload: UpdateLesson) =>
    request<{ lesson: LessonDto }>(`/teacher/lessons/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
};
