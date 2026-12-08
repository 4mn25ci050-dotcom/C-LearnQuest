import { z } from "zod";

export const UserRoleSchema = z.enum(["STUDENT", "TEACHER", "ADMIN"]);
export type UserRole = z.infer<typeof UserRoleSchema>;

export const StandardGradeSchema = z.number().int().min(5).max(10);
export type StandardGrade = z.infer<typeof StandardGradeSchema>;

export const ActivityTypeSchema = z.enum([
  "QUIZ",
  "PUZZLE",
  "DEBUG",
  "CODE_ARRANGEMENT",
  "C_CODING",
]);
export type ActivityType = z.infer<typeof ActivityTypeSchema>;

export const SyncOutboxActivityTypeSchema = z.enum([
  "QUIZ",
  "PUZZLE",
  "DEBUG",
  "CODE_ARRANGEMENT",
  "C_CODING",
  "DAILY_CHALLENGE",
]);
export type SyncOutboxActivityType = z.infer<typeof SyncOutboxActivityTypeSchema>;

export const SyncEventStatusSchema = z.enum([
  "ACKED",
  "DUPLICATE_IGNORED",
  "REJECTED_LOCKED",
  "REJECTED_INVALID",
]);
export type SyncEventStatus = z.infer<typeof SyncEventStatusSchema>;

export const SyncOutboxEventSchema = z.object({
  clientEventId: z.string().uuid(),
  lessonId: z.string().min(1),
  activityId: z.string().min(1),
  activityType: SyncOutboxActivityTypeSchema,
  submittedCode: z.string().optional(),
  selectedIndex: z.number().int().min(0).optional(),
  answersJson: z.record(z.unknown()).optional(),
  passed: z.boolean(),
  scorePercent: z.number().min(0).max(100),
  durationSeconds: z.number().int().min(0),
  completedAtIso: z.string().datetime(),
});
export type SyncOutboxEvent = z.infer<typeof SyncOutboxEventSchema>;

export const SyncPushRequestSchema = z.object({
  deviceId: z.string().min(1),
  events: z.array(SyncOutboxEventSchema).min(1).max(100),
});
export type SyncPushRequest = z.infer<typeof SyncPushRequestSchema>;

export const HealthResponseSchema = z.object({
  status: z.enum(["ok", "degraded"]),
  service: z.literal("c-learn-quest-backend"),
  database: z.enum(["connected", "unconfigured", "disconnected"]),
  timestamp: z.string().datetime(),
});
export type HealthResponse = z.infer<typeof HealthResponseSchema>;

// ============================================================================
// Auth & Profiles
// ============================================================================

export const RegisterRequestSchema = z
  .object({
    email: z.string().email(),
    username: z
      .string()
      .min(3)
      .max(32)
      .regex(/^[a-zA-Z0-9_.-]+$/, "Username may contain letters, numbers, _, ., -"),
    password: z.string().min(6).max(128),
    fullName: z.string().min(2).max(80),
    role: z.enum(["STUDENT", "TEACHER"]).default("STUDENT"),
    standardGrade: StandardGradeSchema.optional(),
    classroomCode: z.string().optional(),
    schoolName: z.string().max(120).optional(),
    avatarEmoji: z.string().max(8).optional(),
  })
  .superRefine((val, ctx) => {
    if (val.role === "STUDENT" && !val.standardGrade) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "standardGrade (5-10) is required for students",
        path: ["standardGrade"],
      });
    }
  });
export type RegisterRequest = z.infer<typeof RegisterRequestSchema>;

export const LoginRequestSchema = z.object({
  identifier: z.string().min(2), // email or username
  password: z.string().min(1),
});
export type LoginRequest = z.infer<typeof LoginRequestSchema>;

export const RefreshRequestSchema = z.object({
  refreshToken: z.string().min(1),
});
export type RefreshRequest = z.infer<typeof RefreshRequestSchema>;

export const StudentProfileDtoSchema = z.object({
  id: z.string(),
  userId: z.string(),
  standardGrade: StandardGradeSchema,
  classroomId: z.string().nullable(),
  classroomName: z.string().nullable().optional(),
  avatarEmoji: z.string().default("🦊"),
  totalXp: z.number().int().min(0),
  coins: z.number().int().min(0),
  currentLevel: z.number().int().min(1),
  streakDays: z.number().int().min(0),
  lastSyncedAt: z.string().datetime().nullable(),
});
export type StudentProfileDto = z.infer<typeof StudentProfileDtoSchema>;

export const TeacherProfileDtoSchema = z.object({
  id: z.string(),
  userId: z.string(),
  schoolName: z.string().nullable(),
  subjectFocus: z.string().default("C Programming"),
});
export type TeacherProfileDto = z.infer<typeof TeacherProfileDtoSchema>;

export const UserProfileDtoSchema = z.object({
  id: z.string(),
  email: z.string().email(),
  username: z.string(),
  fullName: z.string(),
  role: UserRoleSchema,
  studentProfile: StudentProfileDtoSchema.nullable().optional(),
  teacherProfile: TeacherProfileDtoSchema.nullable().optional(),
});
export type UserProfileDto = z.infer<typeof UserProfileDtoSchema>;

export const AuthResponseSchema = z.object({
  accessToken: z.string(),
  refreshToken: z.string(),
  user: UserProfileDtoSchema,
});
export type AuthResponse = z.infer<typeof AuthResponseSchema>;

export const UpdateStudentProfileSchema = z.object({
  standardGrade: StandardGradeSchema.optional(),
  fullName: z.string().min(2).max(80).optional(),
  avatarEmoji: z.string().min(1).max(8).optional(),
});
export type UpdateStudentProfile = z.infer<typeof UpdateStudentProfileSchema>;

// ============================================================================
// Curriculum, Lessons, Quizzes & Activities
// ============================================================================

export const CodeExampleSchema = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string(),
  code: z.string(),
  expectedOutput: z.string(),
  stdinSample: z.string().optional(),
});
export type CodeExample = z.infer<typeof CodeExampleSchema>;

export const TopicTestQuestionSchema = z.object({
  id: z.string(),
  prompt: z.string(),
  options: z.array(z.string()).min(2),
  correctIndex: z.number().int().min(0),
  explanation: z.string(),
});
export type TopicTestQuestion = z.infer<typeof TopicTestQuestionSchema>;

export const PublicTopicTestQuestionSchema = TopicTestQuestionSchema.omit({
  correctIndex: true,
});
export type PublicTopicTestQuestion = z.infer<typeof PublicTopicTestQuestionSchema>;

export const CodeTestCaseSchema = z.object({
  stdin: z.string().default(""),
  expectedOutput: z.string(),
  description: z.string().optional(),
});
export type CodeTestCase = z.infer<typeof CodeTestCaseSchema>;

export const ActivityDtoSchema = z.object({
  id: z.string(),
  lessonId: z.string(),
  orderIndex: z.number().int(),
  type: ActivityTypeSchema,
  title: z.string(),
  prompt: z.string(),
  payloadJson: z.record(z.unknown()),
  xpReward: z.number().int().min(0),
  coinReward: z.number().int().min(0).default(10),
  completed: z.boolean().optional(),
  bestScorePercent: z.number().int().optional(),
});
export type ActivityDto = z.infer<typeof ActivityDtoSchema>;

export const TopicTestDtoSchema = z.object({
  id: z.string(),
  lessonId: z.string(),
  title: z.string(),
  passPercent: z.number().int().min(1).max(100),
  questions: z.array(TopicTestQuestionSchema),
});
export type TopicTestDto = z.infer<typeof TopicTestDtoSchema>;

export const LessonDtoSchema = z.object({
  id: z.string(),
  levelId: z.string(),
  orderIndex: z.number().int(),
  title: z.string(),
  summary: z.string(),
  difficulty: z.enum(["BEGINNER", "INTERMEDIATE", "ADVANCED"]).default("BEGINNER"),
  estimatedMinutes: z.number().int().min(1).default(15),
  videoUrl: z.string().nullable().optional(),
  notesMarkdown: z.string(),
  examples: z.array(CodeExampleSchema).default([]),
  keyTakeaways: z.array(z.string()).default([]),
  xpReward: z.number().int().min(0),
  coinReward: z.number().int().min(0).default(20),
  syncSeq: z.number().int().default(1),
  unlocked: z.boolean().default(true),
  completed: z.boolean().default(false),
  topicTestPassed: z.boolean().default(false),
  bestTestScore: z.number().int().nullable().optional(),
  topicTest: TopicTestDtoSchema.nullable().optional(),
  activities: z.array(ActivityDtoSchema).default([]),
});
export type LessonDto = z.infer<typeof LessonDtoSchema>;

export const LevelDtoSchema = z.object({
  id: z.string(),
  gradeTrackId: z.string(),
  orderIndex: z.number().int(),
  title: z.string(),
  description: z.string(),
  icon: z.string().default("📘"),
  lessons: z.array(LessonDtoSchema),
});
export type LevelDto = z.infer<typeof LevelDtoSchema>;

export const GradeTrackDtoSchema = z.object({
  id: z.string(),
  standardGrade: StandardGradeSchema,
  title: z.string(),
  tierName: z.string(),
  accentColor: z.string().default("#4f46e5"),
  levels: z.array(LevelDtoSchema),
});
export type GradeTrackDto = z.infer<typeof GradeTrackDtoSchema>;

// ============================================================================
// Assessments & Sandboxed C Execution
// ============================================================================

export const TopicTestSubmitSchema = z.object({
  answers: z.record(z.number().int().min(0)),
});
export type TopicTestSubmit = z.infer<typeof TopicTestSubmitSchema>;

export const TopicTestSubmitResponseSchema = z.object({
  attemptId: z.string(),
  topicTestId: z.string(),
  lessonId: z.string(),
  scorePercent: z.number().int().min(0).max(100),
  correctCount: z.number().int().min(0),
  totalQuestions: z.number().int().min(1),
  passed: z.boolean(),
  passPercent: z.number().int(),
  unlockedLessonIds: z.array(z.string()),
  xpEarned: z.number().int().min(0),
  coinsEarned: z.number().int().min(0),
  totalXp: z.number().int().min(0),
  coins: z.number().int().min(0),
  currentLevel: z.number().int().min(1),
  newlyEarnedBadges: z.array(
    z.object({
      id: z.string(),
      code: z.string(),
      title: z.string(),
      description: z.string(),
      icon: z.string(),
    })
  ),
  questionResults: z.array(
    z.object({
      questionId: z.string(),
      selectedIndex: z.number().int().nullable(),
      correctIndex: z.number().int(),
      isCorrect: z.boolean(),
      explanation: z.string(),
    })
  ),
});
export type TopicTestSubmitResponse = z.infer<typeof TopicTestSubmitResponseSchema>;

export const RunCCodeRequestSchema = z.object({
  code: z.string().min(1).max(20000),
  stdin: z.string().max(4000).optional(),
  activityId: z.string().optional(),
});
export type RunCCodeRequest = z.infer<typeof RunCCodeRequestSchema>;

export const RunCCodeResponseSchema = z.object({
  compiled: z.boolean(),
  stdout: z.string(),
  stderr: z.string(),
  compileError: z.string().nullable(),
  exitCode: z.number().int(),
  executionMs: z.number().int().min(0),
  engine: z.enum(["gcc", "builtin-interpreter"]),
  testCaseResults: z
    .array(
      z.object({
        description: z.string(),
        passed: z.boolean(),
        expectedOutput: z.string(),
        actualOutput: z.string(),
      })
    )
    .optional(),
});
export type RunCCodeResponse = z.infer<typeof RunCCodeResponseSchema>;

export const ActivitySubmitRequestSchema = z.object({
  submittedCode: z.string().optional(),
  answersJson: z.record(z.unknown()).optional(),
  durationSeconds: z.number().int().min(0).default(15),
  stdin: z.string().optional(),
});
export type ActivitySubmitRequest = z.infer<typeof ActivitySubmitRequestSchema>;

export const ActivitySubmitResponseSchema = z.object({
  attemptId: z.string(),
  activityId: z.string(),
  lessonId: z.string(),
  passed: z.boolean(),
  scorePercent: z.number().int().min(0).max(100),
  feedback: z.string(),
  xpEarned: z.number().int().min(0),
  coinsEarned: z.number().int().min(0),
  totalXp: z.number().int().min(0),
  coins: z.number().int().min(0),
  currentLevel: z.number().int().min(1),
  streakDays: z.number().int().min(0),
  codeRun: RunCCodeResponseSchema.optional(),
  newlyEarnedBadges: z.array(
    z.object({
      id: z.string(),
      code: z.string(),
      title: z.string(),
      description: z.string(),
      icon: z.string(),
    })
  ),
});
export type ActivitySubmitResponse = z.infer<typeof ActivitySubmitResponseSchema>;

// ============================================================================
// Gamification, Daily Challenges & Leaderboards
// ============================================================================

export const BadgeDtoSchema = z.object({
  id: z.string(),
  code: z.string(),
  title: z.string(),
  description: z.string(),
  icon: z.string(),
  xpBonus: z.number().int().min(0),
  coinBonus: z.number().int().min(0).default(25),
  earned: z.boolean().default(false),
  earnedAt: z.string().datetime().nullable().optional(),
});
export type BadgeDto = z.infer<typeof BadgeDtoSchema>;

export const DailyChallengeDtoSchema = z.object({
  id: z.string(),
  dateKey: z.string(),
  title: z.string(),
  prompt: z.string(),
  standardGrade: StandardGradeSchema,
  type: z.enum(["QUIZ", "C_CODING"]),
  options: z.array(z.string()).optional(),
  starterCode: z.string().optional(),
  expectedOutput: z.string().optional(),
  xpReward: z.number().int(),
  coinReward: z.number().int(),
  completedToday: z.boolean().default(false),
});
export type DailyChallengeDto = z.infer<typeof DailyChallengeDtoSchema>;

export const DailyChallengeSubmitSchema = z.object({
  selectedIndex: z.number().int().min(0).optional(),
  submittedCode: z.string().optional(),
});
export type DailyChallengeSubmit = z.infer<typeof DailyChallengeSubmitSchema>;

export const LeaderboardEntrySchema = z.object({
  rank: z.number().int().min(1),
  studentId: z.string(),
  fullName: z.string(),
  username: z.string(),
  avatarEmoji: z.string(),
  standardGrade: StandardGradeSchema,
  classroomName: z.string().nullable(),
  totalXp: z.number().int(),
  coins: z.number().int(),
  currentLevel: z.number().int(),
  streakDays: z.number().int(),
  badgesCount: z.number().int(),
});
export type LeaderboardEntry = z.infer<typeof LeaderboardEntrySchema>;

// ============================================================================
// Teacher Management & Assignments
// ============================================================================

export const CreateClassroomSchema = z.object({
  name: z.string().min(2).max(80),
  standardGrade: StandardGradeSchema,
});
export type CreateClassroom = z.infer<typeof CreateClassroomSchema>;

export const EnrollStudentSchema = z.object({
  studentIdentifier: z.string().min(2), // username or email or studentId
});
export type EnrollStudent = z.infer<typeof EnrollStudentSchema>;

export const CreateAssignmentSchema = z.object({
  classroomId: z.string().min(1),
  lessonId: z.string().min(1),
  title: z.string().min(3).max(120),
  instructions: z.string().min(5).max(1000),
  dueDateIso: z.string().datetime(),
  bonusXp: z.number().int().min(10).max(500).default(50),
});
export type CreateAssignment = z.infer<typeof CreateAssignmentSchema>;

export const CreateQuizSchema = z.object({
  lessonId: z.string().min(1),
  title: z.string().min(3).max(120),
  passPercent: z.number().int().min(40).max(100).default(70),
  questions: z.array(TopicTestQuestionSchema).min(1).max(20),
});
export type CreateQuiz = z.infer<typeof CreateQuizSchema>;

export const CreateLessonSchema = z.object({
  levelId: z.string().min(1),
  title: z.string().min(3).max(120),
  summary: z.string().min(5).max(300),
  notesMarkdown: z.string().min(10),
  difficulty: z.enum(["BEGINNER", "INTERMEDIATE", "ADVANCED"]).default("BEGINNER"),
  estimatedMinutes: z.number().int().min(5).max(120).default(15),
  xpReward: z.number().int().min(10).max(500).default(50),
  coinReward: z.number().int().min(5).max(200).default(20),
  examples: z.array(CodeExampleSchema).default([]),
  keyTakeaways: z.array(z.string()).default([]),
});
export type CreateLesson = z.infer<typeof CreateLessonSchema>;

export const UpdateLessonSchema = CreateLessonSchema.partial().omit({ levelId: true });
export type UpdateLesson = z.infer<typeof UpdateLessonSchema>;

// ============================================================================
// Sync API Contracts (Android Offline <-> Cloud Backend)
// ============================================================================

export const SyncPullResponseSchema = z.object({
  serverSeq: z.number().int().min(0),
  syncedAtIso: z.string().datetime(),
  student: StudentProfileDtoSchema,
  unlockedLessonIds: z.array(z.string()),
  completedActivityIds: z.array(z.string()),
  earnedBadges: z.array(BadgeDtoSchema),
  curriculum: z.array(GradeTrackDtoSchema),
  dailyChallenge: DailyChallengeDtoSchema.nullable(),
});
export type SyncPullResponse = z.infer<typeof SyncPullResponseSchema>;

export const SyncPushEventResultSchema = z.object({
  clientEventId: z.string().uuid(),
  status: SyncEventStatusSchema,
  xpAwarded: z.number().int().min(0),
  coinsAwarded: z.number().int().min(0),
  message: z.string().optional(),
});
export type SyncPushEventResult = z.infer<typeof SyncPushEventResultSchema>;

export const SyncPushResponseSchema = z.object({
  deviceId: z.string(),
  processedAtIso: z.string().datetime(),
  results: z.array(SyncPushEventResultSchema),
  totalXp: z.number().int().min(0),
  coins: z.number().int().min(0),
  currentLevel: z.number().int().min(1),
  streakDays: z.number().int().min(0),
  newlyEarnedBadges: z.array(BadgeDtoSchema),
});
export type SyncPushResponse = z.infer<typeof SyncPushResponseSchema>;
