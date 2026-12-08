import type {
  ActivityDto,
  ActivitySubmitRequest,
  ActivitySubmitResponse,
  BadgeDto,
  CreateAssignment,
  CreateClassroom,
  CreateLesson,
  CreateQuiz,
  DailyChallengeDto,
  DailyChallengeSubmit,
  GradeTrackDto,
  LeaderboardEntry,
  LessonDto,
  RegisterRequest,
  StandardGrade,
  SyncOutboxEvent,
  SyncPullResponse,
  SyncPushResponse,
  TopicTestDto,
  TopicTestSubmitResponse,
  UpdateLesson,
  UpdateStudentProfile,
  UserProfileDto,
} from "@clearnquest/shared-contracts";

export interface AuthUserRecord {
  id: string;
  email: string;
  username: string;
  passwordHash: string;
  fullName: string;
  role: "STUDENT" | "TEACHER" | "ADMIN";
}

export interface StudentDashboardPayload {
  profile: NonNullable<UserProfileDto["studentProfile"]>;
  user: UserProfileDto;
  dailyChallenge: DailyChallengeDto | null;
  badges: BadgeDto[];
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
}

export interface StudentProgressReportPayload {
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
  badges: BadgeDto[];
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
}

export interface TeacherOverviewPayload {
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
}

export interface TeacherStudentProgressPayload {
  student: UserProfileDto;
  report: StudentProgressReportPayload;
  codingSubmissions: Array<{
    id: string;
    activityTitle: string;
    sourceCode: string;
    passed: boolean;
    stdout: string;
    source: string;
    submittedAtIso: string;
  }>;
}

export interface AppRepository {
  // Auth & Users
  findAuthUserByIdentifier(identifier: string): Promise<AuthUserRecord | null>;
  getUserProfile(userId: string): Promise<UserProfileDto | null>;
  createUser(input: RegisterRequest, passwordHash: string): Promise<UserProfileDto>;
  updateStudentProfile(userId: string, patch: UpdateStudentProfile): Promise<UserProfileDto>;

  // Curriculum & Lessons
  getCurriculum(studentId: string | null, gradeFilter?: StandardGrade): Promise<GradeTrackDto[]>;
  getLessonDetail(lessonId: string, studentId: string | null): Promise<LessonDto | null>;
  getActivityById(activityId: string): Promise<ActivityDto | null>;

  // Assessments & Activities
  submitTopicTest(
    studentId: string,
    lessonId: string,
    answers: Record<string, number>
  ): Promise<TopicTestSubmitResponse>;
  submitActivity(
    studentId: string,
    activityId: string,
    input: ActivitySubmitRequest
  ): Promise<ActivitySubmitResponse>;

  // Gamification & Student Views
  getStudentDashboard(userId: string): Promise<StudentDashboardPayload>;
  getStudentProgressReport(studentId: string): Promise<StudentProgressReportPayload>;
  getDailyChallenge(studentId: string): Promise<DailyChallengeDto | null>;
  submitDailyChallenge(
    studentId: string,
    input: DailyChallengeSubmit
  ): Promise<{
    passed: boolean;
    feedback: string;
    xpEarned: number;
    coinsEarned: number;
    totalXp: number;
    coins: number;
    newlyEarnedBadges: BadgeDto[];
  }>;
  getLeaderboard(grade?: StandardGrade, classroomId?: string): Promise<LeaderboardEntry[]>;

  // Offline Sync
  pullSync(studentId: string, sinceSeq: number): Promise<SyncPullResponse>;
  pushSync(
    studentId: string,
    deviceId: string,
    events: SyncOutboxEvent[]
  ): Promise<SyncPushResponse>;

  // Teacher Operations
  getTeacherOverview(teacherUserId: string): Promise<TeacherOverviewPayload>;
  getTeacherClasses(teacherUserId: string): Promise<TeacherOverviewPayload["classes"]>;
  createClassroom(
    teacherUserId: string,
    input: CreateClassroom
  ): Promise<TeacherOverviewPayload["classes"][number]>;
  enrollStudentInClass(
    teacherUserId: string,
    classroomId: string,
    studentIdentifier: string
  ): Promise<{ enrolled: boolean; studentName: string }>;
  getTeacherStudents(teacherUserId: string): Promise<
    Array<{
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
    }>
  >;
  getTeacherStudentProgress(
    studentId: string,
    teacherUserId?: string,
    teacherRole?: string
  ): Promise<TeacherStudentProgressPayload | null>;
  getTeacherAssignments(teacherUserId: string): Promise<
    Array<{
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
    }>
  >;
  createAssignment(
    teacherUserId: string,
    input: CreateAssignment
  ): Promise<{ id: string; title: string }>;
  createOrUpdateQuiz(input: CreateQuiz): Promise<TopicTestDto>;
  createLesson(input: CreateLesson): Promise<LessonDto>;
  updateLesson(lessonId: string, input: UpdateLesson): Promise<LessonDto>;
}

