import Fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from "fastify";
import cors from "@fastify/cors";
import argon2 from "argon2";
import { ZodError, z } from "zod";
import {
  ActivitySubmitRequestSchema,
  CreateAssignmentSchema,
  CreateClassroomSchema,
  CreateLessonSchema,
  CreateQuizSchema,
  DailyChallengeSubmitSchema,
  EnrollStudentSchema,
  LoginRequestSchema,
  RefreshRequestSchema,
  RegisterRequestSchema,
  RunCCodeRequestSchema,
  StandardGradeSchema,
  SyncPushRequestSchema,
  TopicTestSubmitSchema,
  UpdateLessonSchema,
  UpdateStudentProfileSchema,
  type HealthResponse,
  type UserRole,
} from "@clearnquest/shared-contracts";
import { InMemoryAppRepository } from "./db/inMemoryDb.js";
import type { AppRepository } from "./db/types.js";
import { runSandboxedCCode } from "./services/cRunner.js";
import { TokenService, type JwtClaims } from "./services/tokenService.js";

export interface BuildAppOptions {
  checkDatabase?: () => Promise<"connected" | "unconfigured" | "disconnected">;
  corsOrigin?: string;
  repository?: AppRepository;
  accessSecret?: string;
  refreshSecret?: string;
}

declare module "fastify" {
  interface FastifyRequest {
    authClaims?: JwtClaims;
  }
}

export function buildApp(options: BuildAppOptions = {}): FastifyInstance {
  const app = Fastify({ logger: true });
  const repo = options.repository ?? new InMemoryAppRepository();
  const tokens = new TokenService(options.accessSecret, options.refreshSecret);

  const rawCors = options.corsOrigin ?? process.env.CORS_ORIGIN;
  const corsOrigin = rawCors
    ? rawCors.includes(",")
      ? rawCors.split(",").map((s) => s.trim())
      : rawCors
    : ["http://localhost:5173", "http://127.0.0.1:5173"];

  app.register(cors, {
    origin: corsOrigin,
    credentials: true,
  });

  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof ZodError) {
      return reply.status(400).send({
        error: "VALIDATION_ERROR",
        message: error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "),
        issues: error.issues,
      });
    }
    const err = error as Error & { statusCode?: number };
    if (err.message === "EMAIL_OR_USERNAME_EXISTS") {
      return reply.status(409).send({ error: "CONFLICT", message: "Email or username already exists." });
    }
    if (err.message === "FORBIDDEN") {
      return reply.status(403).send({ error: "FORBIDDEN", message: "You are not authorized to access this resource." });
    }
    if (
      err.message === "STUDENT_NOT_FOUND" ||
      err.message === "LESSON_NOT_FOUND" ||
      err.message === "ACTIVITY_NOT_FOUND" ||
      err.message === "CLASSROOM_NOT_FOUND" ||
      err.message === "LEVEL_NOT_FOUND" ||
      err.message === "DAILY_CHALLENGE_NOT_FOUND"
    ) {
      return reply.status(404).send({ error: "NOT_FOUND", message: err.message });
    }
    app.log.error(error);
    return reply.status(err.statusCode ?? 500).send({
      error: "INTERNAL_ERROR",
      message: err.message || "Unexpected server error",
    });
  });

  function extractClaims(request: FastifyRequest): JwtClaims | null {
    const authHeader = request.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) return null;
    try {
      return tokens.verifyAccess(authHeader.slice(7).trim());
    } catch {
      return null;
    }
  }

  async function requireAuth(request: FastifyRequest, reply: FastifyReply) {
    const claims = extractClaims(request);
    if (!claims) {
      return reply.status(401).send({ error: "UNAUTHORIZED", message: "Valid bearer token required." });
    }
    request.authClaims = claims;
  }

  function requireRoles(roles: UserRole[]) {
    return async (request: FastifyRequest, reply: FastifyReply) => {
      await requireAuth(request, reply);
      if (reply.sent) return;
      if (!request.authClaims || !roles.includes(request.authClaims.role)) {
        return reply.status(403).send({ error: "FORBIDDEN", message: "Insufficient permissions." });
      }
    };
  }

  async function resolveStudentId(request: FastifyRequest, reply: FastifyReply): Promise<string | null> {
    if (request.authClaims?.studentId) return request.authClaims.studentId;
    if (request.authClaims?.sub) {
      const profile = await repo.getUserProfile(request.authClaims.sub);
      if (profile?.studentProfile?.id) return profile.studentProfile.id;
    }
    reply.status(403).send({ error: "FORBIDDEN", message: "Student profile required." });
    return null;
  }

  // =========================================================================
  // Health Check
  // =========================================================================
  app.get("/api/v1/health", async (): Promise<HealthResponse> => {
    const dbStatus = options.checkDatabase
      ? await options.checkDatabase()
      : process.env.DATABASE_URL
        ? "disconnected"
        : "unconfigured";

    return {
      status: dbStatus === "disconnected" ? "degraded" : "ok",
      service: "c-learn-quest-backend",
      database: dbStatus,
      timestamp: new Date().toISOString(),
    };
  });

  // =========================================================================
  // Authentication & Profiles
  // =========================================================================
  app.post("/api/v1/auth/register", async (request, reply) => {
    const body = RegisterRequestSchema.parse(request.body);
    const passwordHash = await argon2.hash(body.password);
    const user = await repo.createUser(body, passwordHash);
    const pair = tokens.issuePair({
      userId: user.id,
      role: user.role,
      studentId: user.studentProfile?.id ?? null,
    });
    return reply.status(201).send({ ...pair, user });
  });

  app.post("/api/v1/auth/login", async (request, reply) => {
    const body = LoginRequestSchema.parse(request.body);
    const authUser = await repo.findAuthUserByIdentifier(body.identifier);
    if (!authUser) {
      return reply.status(401).send({ error: "INVALID_CREDENTIALS", message: "Invalid username or password." });
    }
    const valid = await argon2.verify(authUser.passwordHash, body.password);
    if (!valid) {
      return reply.status(401).send({ error: "INVALID_CREDENTIALS", message: "Invalid username or password." });
    }
    const user = await repo.getUserProfile(authUser.id);
    if (!user) {
      return reply.status(404).send({ error: "NOT_FOUND", message: "User profile missing." });
    }
    const pair = tokens.issuePair({
      userId: user.id,
      role: user.role,
      studentId: user.studentProfile?.id ?? null,
    });
    return { ...pair, user };
  });

  app.post("/api/v1/auth/refresh", async (request, reply) => {
    const body = RefreshRequestSchema.parse(request.body);
    try {
      const claims = tokens.verifyRefresh(body.refreshToken);
      const user = await repo.getUserProfile(claims.sub);
      if (!user) return reply.status(401).send({ error: "UNAUTHORIZED", message: "User not found." });
      const pair = tokens.issuePair({
        userId: user.id,
        role: user.role,
        studentId: user.studentProfile?.id ?? null,
      });
      return { ...pair, user };
    } catch {
      return reply.status(401).send({ error: "INVALID_REFRESH", message: "Invalid or expired refresh token." });
    }
  });

  app.get("/api/v1/auth/me", { preHandler: requireAuth }, async (request, reply) => {
    const user = await repo.getUserProfile(request.authClaims!.sub);
    if (!user) return reply.status(404).send({ error: "NOT_FOUND", message: "User not found." });
    return { user };
  });

  app.patch(
    "/api/v1/student/profile",
    { preHandler: requireRoles(["STUDENT"]) },
    async (request) => {
      const patch = UpdateStudentProfileSchema.parse(request.body);
      const user = await repo.updateStudentProfile(request.authClaims!.sub, patch);
      return { user };
    }
  );

  // =========================================================================
  // Curriculum & Lessons
  // =========================================================================
  app.get("/api/v1/curriculum", async (request) => {
    const claims = extractClaims(request);
    const query = z
      .object({ grade: z.coerce.number().int().min(5).max(10).optional() })
      .parse(request.query);
    const tracks = await repo.getCurriculum(
      claims?.studentId ?? null,
      query.grade as z.infer<typeof StandardGradeSchema> | undefined
    );
    return { tracks };
  });

  app.get("/api/v1/lessons/:id", async (request, reply) => {
    const claims = extractClaims(request);
    const { id } = z.object({ id: z.string().min(1) }).parse(request.params);
    const lesson = await repo.getLessonDetail(id, claims?.studentId ?? null);
    if (!lesson) return reply.status(404).send({ error: "NOT_FOUND", message: "Lesson not found." });
    return { lesson };
  });

  // =========================================================================
  // Assessments, Sandboxed C Execution & Activities
  // =========================================================================
  app.post(
    "/api/v1/assessments/:lessonId/submit",
    { preHandler: requireRoles(["STUDENT"]) },
    async (request, reply) => {
      const studentId = await resolveStudentId(request, reply);
      if (!studentId) return;
      const { lessonId } = z.object({ lessonId: z.string().min(1) }).parse(request.params);
      const body = TopicTestSubmitSchema.parse(request.body);
      return repo.submitTopicTest(studentId, lessonId, body.answers);
    }
  );

  app.post("/api/v1/code/run", { preHandler: requireAuth }, async (request) => {
    const body = RunCCodeRequestSchema.parse(request.body);
    let testCases;
    if (body.activityId) {
      const activity = await repo.getActivityById(body.activityId);
      if (activity && Array.isArray(activity.payloadJson.testCases)) {
        testCases = activity.payloadJson.testCases as Array<{
          stdin?: string;
          expectedOutput: string;
          description?: string;
        }>;
      }
    }
    return runSandboxedCCode(
      body.code,
      body.stdin ?? "",
      testCases?.map((t) => ({
        stdin: t.stdin ?? "",
        expectedOutput: t.expectedOutput,
        description: t.description,
      }))
    );
  });

  app.post(
    "/api/v1/activities/:activityId/submit",
    { preHandler: requireRoles(["STUDENT"]) },
    async (request, reply) => {
      const studentId = await resolveStudentId(request, reply);
      if (!studentId) return;
      const { activityId } = z.object({ activityId: z.string().min(1) }).parse(request.params);
      const body = ActivitySubmitRequestSchema.parse(request.body);
      return repo.submitActivity(studentId, activityId, body);
    }
  );

  // =========================================================================
  // Student Dashboard, Progress, Daily Challenge & Leaderboard
  // =========================================================================
  app.get(
    "/api/v1/student/dashboard",
    { preHandler: requireRoles(["STUDENT"]) },
    async (request) => {
      return repo.getStudentDashboard(request.authClaims!.sub);
    }
  );

  app.get(
    "/api/v1/student/progress",
    { preHandler: requireRoles(["STUDENT"]) },
    async (request, reply) => {
      const studentId = await resolveStudentId(request, reply);
      if (!studentId) return;
      return repo.getStudentProgressReport(studentId);
    }
  );

  app.get(
    "/api/v1/daily-challenge",
    { preHandler: requireRoles(["STUDENT"]) },
    async (request, reply) => {
      const studentId = await resolveStudentId(request, reply);
      if (!studentId) return;
      const challenge = await repo.getDailyChallenge(studentId);
      return { challenge };
    }
  );

  app.post(
    "/api/v1/daily-challenge/submit",
    { preHandler: requireRoles(["STUDENT"]) },
    async (request, reply) => {
      const studentId = await resolveStudentId(request, reply);
      if (!studentId) return;
      const body = DailyChallengeSubmitSchema.parse(request.body);
      return repo.submitDailyChallenge(studentId, body);
    }
  );

  app.get("/api/v1/leaderboard", { preHandler: requireAuth }, async (request) => {
    const query = z
      .object({
        grade: z.coerce.number().int().min(5).max(10).optional(),
        classroomId: z.string().optional(),
      })
      .parse(request.query);
    const entries = await repo.getLeaderboard(
      query.grade as z.infer<typeof StandardGradeSchema> | undefined,
      query.classroomId
    );
    return { entries };
  });

  // =========================================================================
  // Offline Synchronization (Android Home Dashboard <-> Backend)
  // =========================================================================
  app.get(
    "/api/v1/sync/pull",
    { preHandler: requireRoles(["STUDENT"]) },
    async (request, reply) => {
      const studentId = await resolveStudentId(request, reply);
      if (!studentId) return;
      const query = z.object({ since_seq: z.coerce.number().int().min(0).default(0) }).parse(request.query);
      return repo.pullSync(studentId, query.since_seq);
    }
  );

  app.post(
    "/api/v1/sync/push",
    { preHandler: requireRoles(["STUDENT"]) },
    async (request, reply) => {
      const studentId = await resolveStudentId(request, reply);
      if (!studentId) return;
      const body = SyncPushRequestSchema.parse(request.body);
      return repo.pushSync(studentId, body.deviceId, body.events);
    }
  );

  // =========================================================================
  // Teacher Portal Routes
  // =========================================================================
  const teacherGuard = requireRoles(["TEACHER", "ADMIN"]);

  app.get("/api/v1/teacher/overview", { preHandler: teacherGuard }, async (request) => {
    return repo.getTeacherOverview(request.authClaims!.sub);
  });

  app.get("/api/v1/teacher/classes", { preHandler: teacherGuard }, async (request) => {
    const classes = await repo.getTeacherClasses(request.authClaims!.sub);
    return { classes };
  });

  app.post("/api/v1/teacher/classes", { preHandler: teacherGuard }, async (request, reply) => {
    const body = CreateClassroomSchema.parse(request.body);
    const created = await repo.createClassroom(request.authClaims!.sub, body);
    return reply.status(201).send({ classroom: created });
  });

  app.post(
    "/api/v1/teacher/classes/:classId/students",
    { preHandler: teacherGuard },
    async (request) => {
      const { classId } = z.object({ classId: z.string().min(1) }).parse(request.params);
      const body = EnrollStudentSchema.parse(request.body);
      return repo.enrollStudentInClass(request.authClaims!.sub, classId, body.studentIdentifier);
    }
  );

  app.get("/api/v1/teacher/students", { preHandler: teacherGuard }, async (request) => {
    const students = await repo.getTeacherStudents(request.authClaims!.sub);
    return { students };
  });

  app.get(
    "/api/v1/teacher/students/:studentId/progress",
    { preHandler: teacherGuard },
    async (request, reply) => {
      const { studentId } = z.object({ studentId: z.string().min(1) }).parse(request.params);
      const report = await repo.getTeacherStudentProgress(studentId, request.authClaims!.sub, request.authClaims!.role);
      if (!report) {
        return reply.status(404).send({ error: "NOT_FOUND", message: "Student not found." });
      }
      return report;
    }
  );

  app.get("/api/v1/teacher/assignments", { preHandler: teacherGuard }, async (request) => {
    const assignments = await repo.getTeacherAssignments(request.authClaims!.sub);
    return { assignments };
  });

  app.post("/api/v1/teacher/assignments", { preHandler: teacherGuard }, async (request, reply) => {
    const body = CreateAssignmentSchema.parse(request.body);
    const assignment = await repo.createAssignment(request.authClaims!.sub, body);
    return reply.status(201).send({ assignment });
  });

  app.post("/api/v1/teacher/quizzes", { preHandler: teacherGuard }, async (request) => {
    const body = CreateQuizSchema.parse(request.body);
    const topicTest = await repo.createOrUpdateQuiz(body);
    return { topicTest };
  });

  app.get("/api/v1/teacher/lessons", { preHandler: teacherGuard }, async () => {
    const tracks = await repo.getCurriculum(null);
    return { tracks };
  });

  app.post("/api/v1/teacher/lessons", { preHandler: teacherGuard }, async (request, reply) => {
    const body = CreateLessonSchema.parse(request.body);
    const lesson = await repo.createLesson(body);
    return reply.status(201).send({ lesson });
  });

  app.patch("/api/v1/teacher/lessons/:id", { preHandler: teacherGuard }, async (request) => {
    const { id } = z.object({ id: z.string().min(1) }).parse(request.params);
    const body = UpdateLessonSchema.parse(request.body);
    const lesson = await repo.updateLesson(id, body);
    return { lesson };
  });

  return app;
}
