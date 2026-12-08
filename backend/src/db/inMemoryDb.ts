import argon2 from "argon2";
import { randomUUID } from "node:crypto";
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
  SyncPushEventResult,
  SyncPushResponse,
  TopicTestDto,
  TopicTestSubmitResponse,
  UpdateLesson,
  UpdateStudentProfile,
  UserProfileDto,
} from "@clearnquest/shared-contracts";
import {
  BADGES_SEED,
  CURRICULUM_SEED,
  DAILY_CHALLENGES_SEED,
  type SeedBadge,
  type SeedDailyChallenge,
  type SeedGradeTrack,
  type SeedLesson,
} from "../data/curriculumSeed.js";
import { gradeActivitySubmission } from "../services/activityGrader.js";
import { gradeDailyChallengeSubmission } from "../services/dailyChallengeGrader.js";
import {
  computeLevelFromXp,
  computeNextStreak,
  evaluateEligibleBadgeCodes,
} from "../services/gamification.js";
import type {
  AppRepository,
  AuthUserRecord,
  StudentDashboardPayload,
  StudentProgressReportPayload,
  TeacherOverviewPayload,
  TeacherStudentProgressPayload,
} from "./types.js";

interface StoredStudent extends NonNullable<UserProfileDto["studentProfile"]> {
  lastActiveAt: Date | null;
}

interface StoredAttempt {
  id: string;
  studentId: string;
  activityId: string;
  clientEventId?: string;
  deviceId?: string;
  source: "WEB_ONLINE" | "ANDROID_OFFLINE_SYNC";
  passed: boolean;
  scorePercent: number;
  durationSeconds: number;
  submittedCode?: string;
  answersJson?: Record<string, unknown>;
  completedAt: Date;
  syncedAt: Date;
}

interface StoredTopicTestAttempt {
  id: string;
  studentId: string;
  topicTestId: string;
  lessonId: string;
  answers: Record<string, number>;
  scorePercent: number;
  passed: boolean;
  source: "WEB_ONLINE" | "ANDROID_OFFLINE_SYNC";
  clientEventId?: string;
  submittedAt: Date;
  syncedAt: Date | null;
}

interface StoredDailyAttempt {
  id: string;
  challengeId: string;
  studentId: string;
  passed: boolean;
  scorePercent: number;
  submittedCode?: string;
  selectedIndex?: number;
  source: "WEB_ONLINE" | "ANDROID_OFFLINE_SYNC";
  clientEventId?: string;
  submittedAt: Date;
  syncedAt: Date | null;
}

interface StoredClassroom {
  id: string;
  name: string;
  joinCode: string;
  standardGrade: StandardGrade;
  teacherId: string;
}

interface StoredAssignment {
  id: string;
  classroomId: string;
  lessonId: string;
  teacherId: string;
  title: string;
  instructions: string;
  dueDate: Date;
  bonusXp: number;
  createdAt: Date;
}

export class InMemoryAppRepository implements AppRepository {
  private users = new Map<string, AuthUserRecord>();
  private students = new Map<string, StoredStudent>(); // keyed by studentId
  private studentByUser = new Map<string, string>(); // userId -> studentId
  private teachers = new Map<string, { id: string; userId: string; schoolName: string | null; subjectFocus: string }>();
  private classrooms = new Map<string, StoredClassroom>();
  private assignments = new Map<string, StoredAssignment>();
  private assignmentCompletions = new Set<string>(); // `${assignmentId}:${studentId}`

  private tracks: SeedGradeTrack[] = structuredClone(CURRICULUM_SEED);
  private badges: SeedBadge[] = structuredClone(BADGES_SEED);
  private dailyChallenges: SeedDailyChallenge[] = structuredClone(DAILY_CHALLENGES_SEED);

  private unlocks = new Map<string, Set<string>>(); // studentId -> Set<lessonId>
  private testAttempts: StoredTopicTestAttempt[] = [];
  private activityAttempts: StoredAttempt[] = [];
  private codingSubmissions: Array<{
    id: string;
    studentId: string;
    activityId: string;
    sourceCode: string;
    passed: boolean;
    stdout: string;
    source: "WEB_ONLINE" | "ANDROID_OFFLINE_SYNC";
    submittedAt: Date;
  }> = [];
  private xpLedger: Array<{
    id: string;
    studentId: string;
    deltaXp: number;
    deltaCoins: number;
    reason: string;
    refId: string;
    createdAt: Date;
  }> = [];
  private earnedBadges = new Map<string, Map<string, Date>>(); // studentId -> Map<badgeId, earnedAt>
  private dailyAttempts = new Set<string>(); // `${challengeId}:${studentId}`
  private dailyChallengeAttemptsList: StoredDailyAttempt[] = [];
  private clientEventIds = new Map<string, Set<string>>(); // studentId -> Set<clientEventId>
  private syncSeqCounter = 16;
  private readyPromise: Promise<void>;

  constructor(options?: { extraDailyChallenges?: SeedDailyChallenge[] }) {
    if (options?.extraDailyChallenges?.length) {
      this.dailyChallenges.push(...options.extraDailyChallenges);
    }
    this.readyPromise = this.seedDemoData();
  }

  private async ensureReady(): Promise<void> {
    await this.readyPromise;
  }

  private async seedDemoData(): Promise<void> {
    const studentHash = await argon2.hash("student123");
    const teacherHash = await argon2.hash("teacher123");

    const teacherUserId = "user-teacher-sharma";
    this.users.set(teacherUserId, {
      id: teacherUserId,
      email: "sharma@clearnquest.school",
      username: "sharma",
      passwordHash: teacherHash,
      fullName: "Priya Sharma",
      role: "TEACHER",
    });
    this.teachers.set("teacher-1", {
      id: "teacher-1",
      userId: teacherUserId,
      schoolName: "Sunrise Public School",
      subjectFocus: "C Programming (Classes 5–10)",
    });

    const class6Id = "class-6a";
    this.classrooms.set(class6Id, {
      id: class6Id,
      name: "Class 6A — Explorer Coders",
      joinCode: "CLQ-6A",
      standardGrade: 6,
      teacherId: teacherUserId,
    });
    const class5Id = "class-5a";
    this.classrooms.set(class5Id, {
      id: class5Id,
      name: "Class 5A — Seedling Coders",
      joinCode: "CLQ-5A",
      standardGrade: 5,
      teacherId: teacherUserId,
    });

    // Demo Student 1: Aarav (Class 6)
    const aaravUserId = "user-student-aarav";
    const aaravStudentId = "student-aarav";
    this.users.set(aaravUserId, {
      id: aaravUserId,
      email: "aarav@clearnquest.school",
      username: "aarav",
      passwordHash: studentHash,
      fullName: "Aarav Patel",
      role: "STUDENT",
    });
    this.students.set(aaravStudentId, {
      id: aaravStudentId,
      userId: aaravUserId,
      standardGrade: 6,
      classroomId: class6Id,
      classroomName: "Class 6A — Explorer Coders",
      avatarEmoji: "🦊",
      totalXp: 195,
      coins: 85,
      currentLevel: computeLevelFromXp(195),
      streakDays: 3,
      lastSyncedAt: new Date(Date.now() - 3600_000).toISOString(),
      lastActiveAt: new Date(),
    });
    this.studentByUser.set(aaravUserId, aaravStudentId);
    this.unlocks.set(aaravStudentId, new Set(["std5-l1", "std5-l2", "std5-l3", "std6-l1", "std6-l2"]));
    this.earnedBadges.set(
      aaravStudentId,
      new Map([
        ["badge-first-hello", new Date(Date.now() - 86400_000 * 2)],
        ["badge-streak-3", new Date()],
      ])
    );

    // Demo Student 2: Maya (Class 5)
    const mayaUserId = "user-student-maya";
    const mayaStudentId = "student-maya";
    this.users.set(mayaUserId, {
      id: mayaUserId,
      email: "maya@clearnquest.school",
      username: "maya",
      passwordHash: studentHash,
      fullName: "Maya Nair",
      role: "STUDENT",
    });
    this.students.set(mayaStudentId, {
      id: mayaStudentId,
      userId: mayaUserId,
      standardGrade: 5,
      classroomId: class5Id,
      classroomName: "Class 5A — Seedling Coders",
      avatarEmoji: "🐼",
      totalXp: 140,
      coins: 60,
      currentLevel: computeLevelFromXp(140),
      streakDays: 2,
      lastSyncedAt: null,
      lastActiveAt: new Date(),
    });
    this.studentByUser.set(mayaUserId, mayaStudentId);
    this.unlocks.set(mayaStudentId, new Set(["std5-l1", "std5-l2"]));
    this.earnedBadges.set(mayaStudentId, new Map([["badge-first-hello", new Date()]]));

    // Demo Student 3: Kabir (Class 8)
    const kabirUserId = "user-student-kabir";
    const kabirStudentId = "student-kabir";
    this.users.set(kabirUserId, {
      id: kabirUserId,
      email: "kabir@clearnquest.school",
      username: "kabir",
      passwordHash: studentHash,
      fullName: "Kabir Verma",
      role: "STUDENT",
    });
    this.students.set(kabirStudentId, {
      id: kabirStudentId,
      userId: kabirUserId,
      standardGrade: 8,
      classroomId: class6Id,
      classroomName: "Class 6A — Explorer Coders",
      avatarEmoji: "🦁",
      totalXp: 320,
      coins: 130,
      currentLevel: computeLevelFromXp(320),
      streakDays: 5,
      lastSyncedAt: new Date(Date.now() - 7200_000).toISOString(),
      lastActiveAt: new Date(),
    });
    this.studentByUser.set(kabirUserId, kabirStudentId);
    this.unlocks.set(kabirStudentId, new Set(["std5-l1", "std6-l1", "std7-l1", "std8-l1", "std8-l2"]));
    this.earnedBadges.set(
      kabirStudentId,
      new Map([
        ["badge-first-hello", new Date(Date.now() - 86400_000 * 4)],
        ["badge-streak-3", new Date(Date.now() - 86400_000)],
        ["badge-xp-250", new Date()],
      ])
    );

    // Demo Assignment
    this.assignments.set("assign-1", {
      id: "assign-1",
      classroomId: class6Id,
      lessonId: "std6-l1",
      teacherId: teacherUserId,
      title: "Variables & Data Types Lab",
      instructions: "Read Lesson 1, complete the Coins coding exercise, and pass the checkpoint quiz.",
      dueDate: new Date(Date.now() + 86400_000 * 5),
      bonusXp: 50,
      createdAt: new Date(),
    });

    // Seed initial XP ledger entry for Aarav
    this.xpLedger.push({
      id: "xp-seed-1",
      studentId: aaravStudentId,
      deltaXp: 65,
      deltaCoins: 25,
      reason: "TOPIC_TEST_PASS",
      refId: "std6-l1",
      createdAt: new Date(Date.now() - 86400_000),
    });
  }

  private getUnlockedSetForStudent(studentId: string): Set<string> {
    let set = this.unlocks.get(studentId);
    if (!set) {
      set = new Set<string>();
      this.unlocks.set(studentId, set);
    }
    // First lesson of every grade track is always unlocked so students can start right away!
    for (const track of this.tracks) {
      const firstLesson = track.levels[0]?.lessons[0];
      if (firstLesson) set.add(firstLesson.id);
    }
    return set;
  }

  private findLessonAndNeighbors(lessonId: string): {
    track: SeedGradeTrack;
    level: SeedGradeTrack["levels"][number];
    lesson: SeedLesson;
    nextLesson: SeedLesson | null;
  } | null {
    const flat: Array<{
      track: SeedGradeTrack;
      level: SeedGradeTrack["levels"][number];
      lesson: SeedLesson;
    }> = [];
    for (const track of this.tracks) {
      for (const level of track.levels) {
        for (const lesson of level.lessons) {
          flat.push({ track, level, lesson });
        }
      }
    }
    const idx = flat.findIndex((item) => item.lesson.id === lessonId);
    if (idx === -1) return null;
    const current = flat[idx];
    const nextSameTrack =
      flat[idx + 1] && flat[idx + 1].track.standardGrade === current.track.standardGrade
        ? flat[idx + 1].lesson
        : null;
    return { ...current, nextLesson: nextSameTrack };
  }

  private findActivity(activityId: string): {
    lesson: SeedLesson;
    activity: SeedLesson["activities"][number];
  } | null {
    for (const track of this.tracks) {
      for (const level of track.levels) {
        for (const lesson of level.lessons) {
          const activity = lesson.activities.find((a) => a.id === activityId);
          if (activity) return { lesson, activity };
        }
      }
    }
    return null;
  }

  private buildLessonDto(lesson: SeedLesson, levelId: string, studentId: string | null): LessonDto {
    const unlockedSet = studentId ? this.getUnlockedSetForStudent(studentId) : null;
    const unlocked = unlockedSet ? unlockedSet.has(lesson.id) : true;
    const studentAttempts = studentId
      ? this.testAttempts.filter((t) => t.studentId === studentId && t.lessonId === lesson.id)
      : [];
    const topicTestPassed = studentAttempts.some((t) => t.passed);
    const bestTestScore =
      studentAttempts.length > 0 ? Math.max(...studentAttempts.map((t) => t.scorePercent)) : null;

    const activities: ActivityDto[] = lesson.activities.map((a) => {
      const actAttempts = studentId
        ? this.activityAttempts.filter((at) => at.studentId === studentId && at.activityId === a.id)
        : [];
      const completed = actAttempts.some((at) => at.passed);
      const bestScorePercent =
        actAttempts.length > 0 ? Math.max(...actAttempts.map((at) => at.scorePercent)) : undefined;
      return {
        id: a.id,
        lessonId: lesson.id,
        orderIndex: a.orderIndex,
        type: a.type,
        title: a.title,
        prompt: a.prompt,
        payloadJson: a.payloadJson,
        xpReward: a.xpReward,
        coinReward: a.coinReward,
        completed,
        bestScorePercent,
      };
    });

    const completed = topicTestPassed || (activities.length > 0 && activities.every((a) => a.completed));

    return {
      id: lesson.id,
      levelId,
      orderIndex: lesson.orderIndex,
      title: lesson.title,
      summary: lesson.summary,
      difficulty: lesson.difficulty,
      estimatedMinutes: lesson.estimatedMinutes,
      videoUrl: null,
      notesMarkdown: lesson.notesMarkdown,
      examples: lesson.examples,
      keyTakeaways: lesson.keyTakeaways,
      xpReward: lesson.xpReward,
      coinReward: lesson.coinReward,
      syncSeq: lesson.syncSeq,
      unlocked,
      completed,
      topicTestPassed,
      bestTestScore,
      topicTest: {
        id: lesson.topicTest.id,
        lessonId: lesson.id,
        title: lesson.topicTest.title,
        passPercent: lesson.topicTest.passPercent,
        questions: lesson.topicTest.questions,
      },
      activities,
    };
  }

  private awardXpAndCoins(
    student: StoredStudent,
    deltaXp: number,
    deltaCoins: number,
    reason: string,
    refId: string
  ): boolean {
    const exists = this.xpLedger.some(
      (entry) => entry.studentId === student.id && entry.reason === reason && entry.refId === refId
    );
    if (exists) return false;
    this.xpLedger.push({
      id: randomUUID(),
      studentId: student.id,
      deltaXp,
      deltaCoins,
      reason,
      refId,
      createdAt: new Date(),
    });
    student.totalXp += deltaXp;
    student.coins += deltaCoins;
    student.currentLevel = computeLevelFromXp(student.totalXp);
    return true;
  }

  private evaluateAndGrantBadges(student: StoredStudent): BadgeDto[] {
    let earnedMap = this.earnedBadges.get(student.id);
    if (!earnedMap) {
      earnedMap = new Map();
      this.earnedBadges.set(student.id, earnedMap);
    }

    const attempts = this.activityAttempts.filter((a) => a.studentId === student.id && a.passed);
    const passedCodingCount = new Set(
      attempts
        .filter((a) => this.findActivity(a.activityId)?.activity.type === "C_CODING")
        .map((a) => a.activityId)
    ).size;
    const passedDebugCount = attempts.filter(
      (a) => this.findActivity(a.activityId)?.activity.type === "DEBUG"
    ).length;
    const passedPuzzleOrArrangeCount = attempts.filter((a) => {
      const t = this.findActivity(a.activityId)?.activity.type;
      return t === "PUZZLE" || t === "CODE_ARRANGEMENT";
    }).length;
    const perfectTestCount = this.testAttempts.filter(
      (t) => t.studentId === student.id && t.scorePercent === 100
    ).length;
    const dailyChallengeCount = this.dailyChallenges.filter((dc) =>
      this.dailyAttempts.has(`${dc.id}:${student.id}`)
    ).length;
    const offlineSyncCount = attempts.filter((a) => a.source === "ANDROID_OFFLINE_SYNC").length;

    const newlyEarned: BadgeDto[] = [];
    let grantedAnother = true;
    while (grantedAnother) {
      grantedAnother = false;
      const eligibleCodes = evaluateEligibleBadgeCodes({
        totalXp: student.totalXp,
        streakDays: student.streakDays,
        passedCodingCount,
        passedDebugCount,
        passedPuzzleOrArrangeCount,
        perfectTestCount,
        dailyChallengeCount,
        offlineSyncCount,
        totalPassedActivities:
          attempts.length +
          this.testAttempts.filter((t) => t.studentId === student.id && t.passed).length,
      });

      for (const code of eligibleCodes) {
        const badge = this.badges.find((b) => b.code === code);
        if (!badge || earnedMap.has(badge.id)) continue;
        const now = new Date();
        earnedMap.set(badge.id, now);
        student.totalXp += badge.xpBonus;
        student.coins += badge.coinBonus;
        student.currentLevel = computeLevelFromXp(student.totalXp);
        newlyEarned.push({
          ...badge,
          earned: true,
          earnedAt: now.toISOString(),
        });
        grantedAnother = true;
      }
    }
    return newlyEarned;
  }

  private getBadgesListForStudent(studentId: string): BadgeDto[] {
    const earnedMap = this.earnedBadges.get(studentId) ?? new Map<string, Date>();
    return this.badges.map((b) => {
      const earnedAt = earnedMap.get(b.id);
      return {
        ...b,
        earned: Boolean(earnedAt),
        earnedAt: earnedAt ? earnedAt.toISOString() : null,
      };
    });
  }

  async findAuthUserByIdentifier(identifier: string): Promise<AuthUserRecord | null> {
    await this.ensureReady();
    const q = identifier.trim().toLowerCase();
    for (const u of this.users.values()) {
      if (u.email.toLowerCase() === q || u.username.toLowerCase() === q) {
        return u;
      }
    }
    return null;
  }

  async getUserProfile(userId: string): Promise<UserProfileDto | null> {
    await this.ensureReady();
    const u = this.users.get(userId);
    if (!u) return null;
    const studentId = this.studentByUser.get(u.id);
    const student = studentId ? this.students.get(studentId) ?? null : null;
    const teacher = Array.from(this.teachers.values()).find((t) => t.userId === u.id) ?? null;

    return {
      id: u.id,
      email: u.email,
      username: u.username,
      fullName: u.fullName,
      role: u.role,
      studentProfile: student
        ? {
          id: student.id,
          userId: student.userId,
          standardGrade: student.standardGrade,
          classroomId: student.classroomId,
          classroomName: student.classroomName,
          avatarEmoji: student.avatarEmoji,
          totalXp: student.totalXp,
          coins: student.coins,
          currentLevel: student.currentLevel,
          streakDays: student.streakDays,
          lastSyncedAt: student.lastSyncedAt,
        }
        : null,
      teacherProfile: teacher
        ? {
          id: teacher.id,
          userId: teacher.userId,
          schoolName: teacher.schoolName,
          subjectFocus: teacher.subjectFocus,
        }
        : null,
    };
  }

  async createUser(input: RegisterRequest, passwordHash: string): Promise<UserProfileDto> {
    await this.ensureReady();
    const existing = await this.findAuthUserByIdentifier(input.email)
      ?? await this.findAuthUserByIdentifier(input.username);
    if (existing) {
      throw new Error("EMAIL_OR_USERNAME_EXISTS");
    }

    const userId = `user-${randomUUID()}`;
    const user: AuthUserRecord = {
      id: userId,
      email: input.email.trim().toLowerCase(),
      username: input.username.trim(),
      passwordHash,
      fullName: input.fullName.trim(),
      role: input.role,
    };
    this.users.set(userId, user);

    if (input.role === "STUDENT") {
      let classroom: StoredClassroom | undefined;
      if (input.classroomCode) {
        classroom = Array.from(this.classrooms.values()).find(
          (c) => c.joinCode.toLowerCase() === input.classroomCode!.trim().toLowerCase()
        );
      }
      const studentId = `student-${randomUUID()}`;
      const student: StoredStudent = {
        id: studentId,
        userId,
        standardGrade: input.standardGrade ?? 5,
        classroomId: classroom?.id ?? null,
        classroomName: classroom?.name ?? null,
        avatarEmoji: input.avatarEmoji ?? "🦊",
        totalXp: 0,
        coins: 20, // Welcome coins
        currentLevel: 1,
        streakDays: 1,
        lastSyncedAt: null,
        lastActiveAt: new Date(),
      };
      this.students.set(studentId, student);
      this.studentByUser.set(userId, studentId);
      this.getUnlockedSetForStudent(studentId);
    } else {
      const teacherId = `teacher-${randomUUID()}`;
      this.teachers.set(teacherId, {
        id: teacherId,
        userId,
        schoolName: input.schoolName ?? "School C-Lab",
        subjectFocus: "C Programming",
      });
    }

    return (await this.getUserProfile(userId))!;
  }

  async updateStudentProfile(userId: string, patch: UpdateStudentProfile): Promise<UserProfileDto> {
    await this.ensureReady();
    const user = this.users.get(userId);
    const studentId = this.studentByUser.get(userId);
    const student = studentId ? this.students.get(studentId) : undefined;
    if (!user || !student) throw new Error("STUDENT_NOT_FOUND");
    if (patch.fullName) user.fullName = patch.fullName.trim();
    if (patch.standardGrade) student.standardGrade = patch.standardGrade;
    if (patch.avatarEmoji) student.avatarEmoji = patch.avatarEmoji;
    return (await this.getUserProfile(userId))!;
  }

  async getCurriculum(studentId: string | null, gradeFilter?: StandardGrade): Promise<GradeTrackDto[]> {
    await this.ensureReady();
    const filtered = gradeFilter
      ? this.tracks.filter((t) => t.standardGrade === gradeFilter)
      : this.tracks;
    return filtered.map((track) => ({
      id: track.id,
      standardGrade: track.standardGrade,
      title: track.title,
      tierName: track.tierName,
      accentColor: track.accentColor,
      levels: track.levels.map((lvl) => ({
        id: lvl.id,
        gradeTrackId: track.id,
        orderIndex: lvl.orderIndex,
        title: lvl.title,
        description: lvl.description,
        icon: lvl.icon,
        lessons: lvl.lessons.map((l) => this.buildLessonDto(l, lvl.id, studentId)),
      })),
    }));
  }

  async getLessonDetail(lessonId: string, studentId: string | null): Promise<LessonDto | null> {
    await this.ensureReady();
    const found = this.findLessonAndNeighbors(lessonId);
    if (!found) return null;
    return this.buildLessonDto(found.lesson, found.level.id, studentId);
  }

  async getActivityById(activityId: string): Promise<ActivityDto | null> {
    await this.ensureReady();
    const found = this.findActivity(activityId);
    if (!found) return null;
    return {
      id: found.activity.id,
      lessonId: found.lesson.id,
      orderIndex: found.activity.orderIndex,
      type: found.activity.type,
      title: found.activity.title,
      prompt: found.activity.prompt,
      payloadJson: found.activity.payloadJson,
      xpReward: found.activity.xpReward,
      coinReward: found.activity.coinReward,
    };
  }

  async submitTopicTest(
    studentId: string,
    lessonId: string,
    answers: Record<string, number>
  ): Promise<TopicTestSubmitResponse> {
    await this.ensureReady();
    const student = this.students.get(studentId);
    if (!student) throw new Error("STUDENT_NOT_FOUND");
    const found = this.findLessonAndNeighbors(lessonId);
    if (!found) throw new Error("LESSON_NOT_FOUND");

    const test = found.lesson.topicTest;
    const questionResults = test.questions.map((q) => {
      const selected = answers[q.id] ?? null;
      const isCorrect = selected === q.correctIndex;
      return {
        questionId: q.id,
        selectedIndex: selected,
        correctIndex: q.correctIndex,
        isCorrect,
        explanation: q.explanation,
      };
    });

    const correctCount = questionResults.filter((r) => r.isCorrect).length;
    const scorePercent = Math.round((correctCount / test.questions.length) * 100);
    const passed = scorePercent >= test.passPercent;
    const attemptId = randomUUID();

    this.testAttempts.push({
      id: attemptId,
      studentId,
      topicTestId: test.id,
      lessonId,
      answers,
      scorePercent,
      passed,
      source: "WEB_ONLINE",
      submittedAt: new Date(),
      syncedAt: null,
    });

    const unlockedLessonIds: string[] = [];
    let xpEarned = 0;
    let coinsEarned = 0;

    if (passed) {
      const unlockedSet = this.getUnlockedSetForStudent(studentId);
      unlockedSet.add(lessonId);
      unlockedLessonIds.push(lessonId);
      if (found.nextLesson) {
        unlockedSet.add(found.nextLesson.id);
        unlockedLessonIds.push(found.nextLesson.id);
      }

      if (
        this.awardXpAndCoins(
          student,
          found.lesson.xpReward,
          found.lesson.coinReward,
          "TOPIC_TEST_PASS",
          lessonId
        )
      ) {
        xpEarned = found.lesson.xpReward;
        coinsEarned = found.lesson.coinReward;
      }

      // Mark matching assignments complete
      for (const assign of this.assignments.values()) {
        if (assign.lessonId === lessonId && assign.classroomId === student.classroomId) {
          const key = `${assign.id}:${studentId}`;
          if (!this.assignmentCompletions.has(key)) {
            this.assignmentCompletions.add(key);
            if (this.awardXpAndCoins(student, assign.bonusXp, 20, "ASSIGNMENT_COMPLETE", assign.id)) {
              xpEarned += assign.bonusXp;
              coinsEarned += 20;
            }
          }
        }
      }
    }

    const now = new Date();
    const nextStreak = computeNextStreak(student.streakDays, student.lastActiveAt, now);
    student.streakDays = nextStreak.streakDays;
    student.lastActiveAt = now;

    const newlyEarnedBadges = this.evaluateAndGrantBadges(student);

    return {
      attemptId,
      topicTestId: test.id,
      lessonId,
      scorePercent,
      correctCount,
      totalQuestions: test.questions.length,
      passed,
      passPercent: test.passPercent,
      unlockedLessonIds,
      xpEarned,
      coinsEarned,
      totalXp: student.totalXp,
      coins: student.coins,
      currentLevel: student.currentLevel,
      newlyEarnedBadges,
      questionResults,
    };
  }

  async submitActivity(
    studentId: string,
    activityId: string,
    input: ActivitySubmitRequest
  ): Promise<ActivitySubmitResponse> {
    await this.ensureReady();
    const student = this.students.get(studentId);
    if (!student) throw new Error("STUDENT_NOT_FOUND");
    const found = this.findActivity(activityId);
    if (!found) throw new Error("ACTIVITY_NOT_FOUND");

    const graded = await gradeActivitySubmission({
      type: found.activity.type,
      payloadJson: found.activity.payloadJson,
      submittedCode: input.submittedCode,
      answersJson: input.answersJson,
      stdin: input.stdin,
    });

    const attemptId = randomUUID();
    const now = new Date();
    this.activityAttempts.push({
      id: attemptId,
      studentId,
      activityId,
      source: "WEB_ONLINE",
      passed: graded.passed,
      scorePercent: graded.scorePercent,
      durationSeconds: input.durationSeconds,
      submittedCode: input.submittedCode,
      answersJson: input.answersJson,
      completedAt: now,
      syncedAt: now,
    });

    if (found.activity.type === "C_CODING" || found.activity.type === "DEBUG") {
      this.codingSubmissions.push({
        id: randomUUID(),
        studentId,
        activityId,
        sourceCode: input.submittedCode ?? "",
        passed: graded.passed,
        stdout: graded.codeRun?.stdout ?? "",
        source: "WEB_ONLINE",
        submittedAt: now,
      });
    }

    let xpEarned = 0;
    let coinsEarned = 0;
    if (graded.passed) {
      if (
        this.awardXpAndCoins(
          student,
          found.activity.xpReward,
          found.activity.coinReward,
          "ACTIVITY_PASS",
          activityId
        )
      ) {
        xpEarned = found.activity.xpReward;
        coinsEarned = found.activity.coinReward;
      }
      const nextStreak = computeNextStreak(student.streakDays, student.lastActiveAt, now);
      student.streakDays = nextStreak.streakDays;
      student.lastActiveAt = now;
    }

    const newlyEarnedBadges = this.evaluateAndGrantBadges(student);

    return {
      attemptId,
      activityId,
      lessonId: found.lesson.id,
      passed: graded.passed,
      scorePercent: graded.scorePercent,
      feedback: graded.feedback,
      xpEarned,
      coinsEarned,
      totalXp: student.totalXp,
      coins: student.coins,
      currentLevel: student.currentLevel,
      streakDays: student.streakDays,
      codeRun: graded.codeRun,
      newlyEarnedBadges,
    };
  }

  async getStudentDashboard(userId: string): Promise<StudentDashboardPayload> {
    await this.ensureReady();
    const user = await this.getUserProfile(userId);
    if (!user || !user.studentProfile) throw new Error("STUDENT_NOT_FOUND");
    const studentId = user.studentProfile.id;

    const gradeTracks = await this.getCurriculum(studentId);
    const dailyChallenge = await this.getDailyChallenge(studentId);
    const badges = this.getBadgesListForStudent(studentId);

    const assignments = Array.from(this.assignments.values())
      .filter((a) => a.classroomId === user.studentProfile!.classroomId)
      .map((a) => {
        const lesson = this.findLessonAndNeighbors(a.lessonId)?.lesson;
        const classroom = this.classrooms.get(a.classroomId);
        return {
          id: a.id,
          title: a.title,
          instructions: a.instructions,
          lessonId: a.lessonId,
          lessonTitle: lesson?.title ?? "C Lesson",
          classroomName: classroom?.name ?? "Classroom",
          dueDateIso: a.dueDate.toISOString(),
          bonusXp: a.bonusXp,
          completed: this.assignmentCompletions.has(`${a.id}:${studentId}`),
        };
      });

    const recentActivity = this.activityAttempts
      .filter((a) => a.studentId === studentId)
      .sort((a, b) => b.completedAt.getTime() - a.completedAt.getTime())
      .slice(0, 8)
      .map((a) => {
        const act = this.findActivity(a.activityId);
        return {
          id: a.id,
          activityTitle: act?.activity.title ?? a.activityId,
          lessonTitle: act?.lesson.title ?? "",
          type: act?.activity.type ?? "QUIZ",
          passed: a.passed,
          scorePercent: a.scorePercent,
          source: a.source,
          completedAtIso: a.completedAt.toISOString(),
        };
      });

    return {
      profile: user.studentProfile,
      user,
      dailyChallenge,
      badges,
      assignments,
      recentActivity,
      gradeTracks,
    };
  }

  async getStudentProgressReport(studentId: string): Promise<StudentProgressReportPayload> {
    await this.ensureReady();
    const student = this.students.get(studentId);
    if (!student) throw new Error("STUDENT_NOT_FOUND");
    const user = (await this.getUserProfile(student.userId))!;
    const unlockedSet = this.getUnlockedSetForStudent(studentId);

    const chapterBreakdown: StudentProgressReportPayload["chapterBreakdown"] = [];
    let totalLessonsInGrade = 0;
    let lessonsCompleted = 0;

    for (const track of this.tracks) {
      for (const lvl of track.levels) {
        for (const lesson of lvl.lessons) {
          const attempts = this.testAttempts.filter(
            (t) => t.studentId === studentId && t.lessonId === lesson.id
          );
          const topicTestPassed = attempts.some((t) => t.passed);
          const bestTestScore =
            attempts.length > 0 ? Math.max(...attempts.map((t) => t.scorePercent)) : null;
          const completedActs = lesson.activities.filter((act) =>
            this.activityAttempts.some(
              (at) => at.studentId === studentId && at.activityId === act.id && at.passed
            )
          ).length;

          if (track.standardGrade === student.standardGrade) {
            totalLessonsInGrade++;
            if (topicTestPassed) lessonsCompleted++;
          }

          chapterBreakdown.push({
            lessonId: lesson.id,
            lessonTitle: lesson.title,
            standardGrade: track.standardGrade,
            unlocked: unlockedSet.has(lesson.id),
            topicTestPassed,
            bestTestScore,
            activitiesCompleted: completedActs,
            totalActivities: lesson.activities.length,
          });
        }
      }
    }

    const studentActivityAttempts = this.activityAttempts.filter((a) => a.studentId === studentId);
    const studentTests = this.testAttempts.filter((t) => t.studentId === studentId);
    const studentDailyAttempts = this.dailyChallengeAttemptsList
      .filter((d) => d.studentId === studentId)
      .sort((a, b) => b.submittedAt.getTime() - a.submittedAt.getTime());
    const avgScore =
      studentTests.length > 0
        ? Math.round(studentTests.reduce((acc, t) => acc + t.scorePercent, 0) / studentTests.length)
        : 0;

    const recentAttempts: NonNullable<StudentProgressReportPayload["recentAttempts"]> = [
      ...studentActivityAttempts.map((a) => {
        const act = this.findActivity(a.activityId);
        return {
          id: a.id,
          title: act?.activity.title ?? a.activityId,
          kind: "ACTIVITY" as const,
          passed: a.passed,
          scorePercent: a.scorePercent,
          source: a.source,
          completedAtIso: a.completedAt.toISOString(),
          syncedAtIso: a.source === "ANDROID_OFFLINE_SYNC" ? a.syncedAt.toISOString() : null,
        };
      }),
      ...studentTests.map((t) => {
        const lesson = this.findLessonAndNeighbors(t.lessonId)?.lesson;
        return {
          id: t.id,
          title: lesson?.topicTest.title ?? `Topic Test: ${lesson?.title ?? t.lessonId}`,
          kind: "TOPIC_TEST" as const,
          passed: t.passed,
          scorePercent: t.scorePercent,
          source: t.source,
          completedAtIso: t.submittedAt.toISOString(),
          syncedAtIso: t.syncedAt ? t.syncedAt.toISOString() : null,
        };
      }),
      ...studentDailyAttempts.map((d) => {
        const ch = this.dailyChallenges.find((c) => c.id === d.challengeId);
        return {
          id: d.id,
          title: ch ? `Daily Challenge: ${ch.title}` : `Daily Challenge (${d.challengeId})`,
          kind: "DAILY_CHALLENGE" as const,
          passed: d.passed,
          scorePercent: d.scorePercent,
          source: d.source,
          completedAtIso: d.submittedAt.toISOString(),
          syncedAtIso: d.syncedAt ? d.syncedAt.toISOString() : null,
        };
      }),
    ]
      .sort((a, b) => b.completedAtIso.localeCompare(a.completedAtIso))
      .slice(0, 25);

    return {
      student: user.studentProfile!,
      user,
      summary: {
        lessonsUnlocked: unlockedSet.size,
        lessonsCompleted,
        totalLessonsInGrade,
        activitiesPassed: new Set(
          studentActivityAttempts.filter((a) => a.passed).map((a) => a.activityId)
        ).size,
        onlineAttempts:
          studentActivityAttempts.filter((a) => a.source === "WEB_ONLINE").length +
          studentTests.filter((t) => t.source === "WEB_ONLINE").length +
          studentDailyAttempts.filter((d) => d.source === "WEB_ONLINE").length,
        offlineSyncedAttempts:
          studentActivityAttempts.filter((a) => a.source === "ANDROID_OFFLINE_SYNC").length +
          studentTests.filter((t) => t.source === "ANDROID_OFFLINE_SYNC").length +
          studentDailyAttempts.filter((d) => d.source === "ANDROID_OFFLINE_SYNC").length,
        averageQuizScore: avgScore,
      },
      chapterBreakdown,
      xpLedger: this.xpLedger
        .filter((x) => x.studentId === studentId)
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .map((x) => ({
          id: x.id,
          deltaXp: x.deltaXp,
          deltaCoins: x.deltaCoins,
          reason: x.reason,
          createdAtIso: x.createdAt.toISOString(),
        })),
      badges: this.getBadgesListForStudent(studentId),
      dailyChallengeAttempts: studentDailyAttempts.map((d) => {
        const ch = this.dailyChallenges.find((c) => c.id === d.challengeId);
        return {
          id: d.id,
          challengeId: d.challengeId,
          title: ch?.title ?? "Daily Challenge",
          passed: d.passed,
          scorePercent: d.scorePercent,
          source: d.source,
          submittedCode: d.submittedCode ?? null,
          submittedAtIso: d.submittedAt.toISOString(),
          syncedAtIso: d.syncedAt ? d.syncedAt.toISOString() : null,
        };
      }),
      recentAttempts,
    };
  }

  async getDailyChallenge(studentId: string): Promise<DailyChallengeDto | null> {
    await this.ensureReady();
    const ch = this.dailyChallenges[0];
    if (!ch) return null;
    return {
      id: ch.id,
      dateKey: ch.dateKey,
      title: ch.title,
      prompt: ch.prompt,
      standardGrade: ch.standardGrade,
      type: ch.type,
      options: ch.options,
      starterCode: ch.starterCode,
      expectedOutput: ch.expectedOutput,
      xpReward: ch.xpReward,
      coinReward: ch.coinReward,
      completedToday: this.dailyAttempts.has(`${ch.id}:${studentId}`),
    };
  }

  async submitDailyChallenge(studentId: string, input: DailyChallengeSubmit) {
    await this.ensureReady();
    const student = this.students.get(studentId);
    const ch = this.dailyChallenges[0];
    if (!student || !ch) throw new Error("DAILY_CHALLENGE_NOT_FOUND");

    const graded = await gradeDailyChallengeSubmission({
      type: ch.type,
      correctIndex: ch.correctIndex,
      expectedOutput: ch.expectedOutput,
      selectedIndex: input.selectedIndex,
      submittedCode: input.submittedCode,
    });

    const now = new Date();
    this.dailyChallengeAttemptsList.push({
      id: randomUUID(),
      challengeId: ch.id,
      studentId,
      passed: graded.passed,
      scorePercent: graded.scorePercent,
      submittedCode: input.submittedCode,
      selectedIndex: input.selectedIndex,
      source: "WEB_ONLINE",
      submittedAt: now,
      syncedAt: null,
    });

    let xpEarned = 0;
    let coinsEarned = 0;
    if (graded.passed) {
      this.dailyAttempts.add(`${ch.id}:${studentId}`);
      if (
        this.awardXpAndCoins(student, ch.xpReward, ch.coinReward, "DAILY_CHALLENGE", ch.id)
      ) {
        xpEarned = ch.xpReward;
        coinsEarned = ch.coinReward;
      }
      const nextStreak = computeNextStreak(student.streakDays, student.lastActiveAt, now);
      student.streakDays = nextStreak.streakDays;
      student.lastActiveAt = now;
    }

    const newlyEarnedBadges = this.evaluateAndGrantBadges(student);
    return {
      passed: graded.passed,
      feedback: graded.feedback,
      xpEarned,
      coinsEarned,
      totalXp: student.totalXp,
      coins: student.coins,
      newlyEarnedBadges,
    };
  }

  async getLeaderboard(grade?: StandardGrade, classroomId?: string): Promise<LeaderboardEntry[]> {
    await this.ensureReady();
    const list = Array.from(this.students.values())
      .filter((s) => (grade ? s.standardGrade === grade : true))
      .filter((s) => (classroomId ? s.classroomId === classroomId : true))
      .sort((a, b) => b.totalXp - a.totalXp || b.streakDays - a.streakDays);

    return list.map((s, idx) => {
      const u = this.users.get(s.userId)!;
      const badgesCount = this.earnedBadges.get(s.id)?.size ?? 0;
      return {
        rank: idx + 1,
        studentId: s.id,
        fullName: u.fullName,
        username: u.username,
        avatarEmoji: s.avatarEmoji,
        standardGrade: s.standardGrade,
        classroomName: s.classroomName ?? null,
        totalXp: s.totalXp,
        coins: s.coins,
        currentLevel: s.currentLevel,
        streakDays: s.streakDays,
        badgesCount,
      };
    });
  }

  async pullSync(studentId: string, _sinceSeq: number): Promise<SyncPullResponse> {
    await this.ensureReady();
    const student = this.students.get(studentId);
    if (!student) throw new Error("STUDENT_NOT_FOUND");
    const unlockedLessonIds = Array.from(this.getUnlockedSetForStudent(studentId));
    const completedActivityIds = Array.from(
      new Set(
        this.activityAttempts
          .filter((a) => a.studentId === studentId && a.passed)
          .map((a) => a.activityId)
      )
    );
    const curriculum = await this.getCurriculum(studentId);
    const dailyChallenge = await this.getDailyChallenge(studentId);

    return {
      serverSeq: this.syncSeqCounter,
      syncedAtIso: new Date().toISOString(),
      student: {
        id: student.id,
        userId: student.userId,
        standardGrade: student.standardGrade,
        classroomId: student.classroomId,
        classroomName: student.classroomName,
        avatarEmoji: student.avatarEmoji,
        totalXp: student.totalXp,
        coins: student.coins,
        currentLevel: student.currentLevel,
        streakDays: student.streakDays,
        lastSyncedAt: student.lastSyncedAt,
      },
      unlockedLessonIds,
      completedActivityIds,
      earnedBadges: this.getBadgesListForStudent(studentId).filter((b) => b.earned),
      curriculum,
      dailyChallenge,
    };
  }

  async pushSync(
    studentId: string,
    deviceId: string,
    events: SyncOutboxEvent[]
  ): Promise<SyncPushResponse> {
    await this.ensureReady();
    const student = this.students.get(studentId);
    if (!student) throw new Error("STUDENT_NOT_FOUND");

    let seenIds = this.clientEventIds.get(studentId);
    if (!seenIds) {
      seenIds = new Set();
      this.clientEventIds.set(studentId, seenIds);
    }

    const results: SyncPushEventResult[] = [];
    const unlockedSet = this.getUnlockedSetForStudent(studentId);
    const sortedEvents = [...events].sort(
      (a, b) => new Date(a.completedAtIso).getTime() - new Date(b.completedAtIso).getTime()
    );

    for (const ev of sortedEvents) {
      if (seenIds.has(ev.clientEventId)) {
        results.push({
          clientEventId: ev.clientEventId,
          status: "DUPLICATE_IGNORED",
          xpAwarded: 0,
          coinsAwarded: 0,
          message: "Already synchronized.",
        });
        continue;
      }

      const completedAt = new Date(ev.completedAtIso);
      const syncedAt = new Date();

      if (ev.activityType === "DAILY_CHALLENGE") {
        const ch = this.dailyChallenges.find((c) => c.id === ev.activityId);
        if (!ch) {
          results.push({
            clientEventId: ev.clientEventId,
            status: "REJECTED_INVALID",
            xpAwarded: 0,
            coinsAwarded: 0,
            message: "Unknown daily challenge ID.",
          });
          continue;
        }

        const selectedIndex =
          ev.selectedIndex ??
          (typeof ev.answersJson?.selectedIndex === "number"
            ? ev.answersJson.selectedIndex
            : undefined);

        const graded = await gradeDailyChallengeSubmission({
          type: ch.type,
          correctIndex: ch.correctIndex,
          expectedOutput: ch.expectedOutput,
          selectedIndex,
          submittedCode: ev.submittedCode,
        });

        if (ev.passed && !graded.passed) {
          results.push({
            clientEventId: ev.clientEventId,
            status: "REJECTED_INVALID",
            xpAwarded: 0,
            coinsAwarded: 0,
            message: `Daily challenge failed backend verification: ${graded.feedback}`,
          });
          continue;
        }

        seenIds.add(ev.clientEventId);
        this.dailyChallengeAttemptsList.push({
          id: randomUUID(),
          challengeId: ch.id,
          studentId,
          passed: graded.passed,
          scorePercent: graded.scorePercent,
          submittedCode: ev.submittedCode,
          selectedIndex,
          source: "ANDROID_OFFLINE_SYNC",
          clientEventId: ev.clientEventId,
          submittedAt: completedAt,
          syncedAt,
        });

        let xpAwarded = 0;
        let coinsAwarded = 0;
        if (graded.passed) {
          this.dailyAttempts.add(`${ch.id}:${studentId}`);
          if (
            this.awardXpAndCoins(student, ch.xpReward, ch.coinReward, "DAILY_CHALLENGE", ch.id)
          ) {
            xpAwarded = ch.xpReward;
            coinsAwarded = ch.coinReward;
          }
          const nextStreak = computeNextStreak(student.streakDays, student.lastActiveAt, completedAt);
          student.streakDays = nextStreak.streakDays;
          if (!student.lastActiveAt || completedAt.getTime() > student.lastActiveAt.getTime()) {
            student.lastActiveAt = completedAt;
          }
        }

        results.push({
          clientEventId: ev.clientEventId,
          status: "ACKED",
          xpAwarded,
          coinsAwarded,
          message: graded.feedback,
        });
        continue;
      }

      const foundAct = this.findActivity(ev.activityId);
      const foundLesson = this.findLessonAndNeighbors(ev.lessonId);
      const isTopicTest = Boolean(
        foundLesson && foundLesson.lesson.topicTest.id === ev.activityId
      );
      if (!foundLesson || (!foundAct && !isTopicTest)) {
        results.push({
          clientEventId: ev.clientEventId,
          status: "REJECTED_INVALID",
          xpAwarded: 0,
          coinsAwarded: 0,
          message: "Unknown lesson or activity ID.",
        });
        continue;
      }

      if (!unlockedSet.has(ev.lessonId)) {
        results.push({
          clientEventId: ev.clientEventId,
          status: "REJECTED_LOCKED",
          xpAwarded: 0,
          coinsAwarded: 0,
          message: "Lesson is locked for this student.",
        });
        continue;
      }

      let xpAwarded = 0;
      let coinsAwarded = 0;

      if (isTopicTest) {
        const parsedAnswers: Record<string, number> = {};
        if (ev.answersJson) {
          for (const [k, v] of Object.entries(ev.answersJson)) {
            if (typeof v === "number") parsedAnswers[k] = v;
          }
        }
        const test = foundLesson.lesson.topicTest;
        const correctCount = test.questions.filter(
          (q) => (parsedAnswers[q.id] ?? null) === q.correctIndex
        ).length;
        const serverScorePercent =
          test.questions.length > 0 ? Math.round((correctCount / test.questions.length) * 100) : 0;
        const serverPassed = serverScorePercent >= test.passPercent;

        if (ev.passed && !serverPassed) {
          results.push({
            clientEventId: ev.clientEventId,
            status: "REJECTED_INVALID",
            xpAwarded: 0,
            coinsAwarded: 0,
            message: `Topic test scored ${serverScorePercent}% on backend (needs ${test.passPercent}%).`,
          });
          continue;
        }

        seenIds.add(ev.clientEventId);
        this.testAttempts.push({
          id: randomUUID(),
          studentId,
          topicTestId: test.id,
          lessonId: ev.lessonId,
          answers: parsedAnswers,
          scorePercent: serverScorePercent,
          passed: serverPassed,
          source: "ANDROID_OFFLINE_SYNC",
          clientEventId: ev.clientEventId,
          submittedAt: completedAt,
          syncedAt,
        });

        if (serverPassed) {
          unlockedSet.add(ev.lessonId);
          if (foundLesson.nextLesson) {
            unlockedSet.add(foundLesson.nextLesson.id);
          }
          if (
            this.awardXpAndCoins(
              student,
              foundLesson.lesson.xpReward,
              foundLesson.lesson.coinReward,
              "TOPIC_TEST_PASS",
              ev.lessonId
            )
          ) {
            xpAwarded = foundLesson.lesson.xpReward;
            coinsAwarded = foundLesson.lesson.coinReward;
          }
          for (const assign of this.assignments.values()) {
            if (assign.lessonId === ev.lessonId && assign.classroomId === student.classroomId) {
              const key = `${assign.id}:${studentId}`;
              if (!this.assignmentCompletions.has(key)) {
                this.assignmentCompletions.add(key);
                if (this.awardXpAndCoins(student, assign.bonusXp, 20, "ASSIGNMENT_COMPLETE", assign.id)) {
                  xpAwarded += assign.bonusXp;
                  coinsAwarded += 20;
                }
              }
            }
          }
          const nextStreak = computeNextStreak(student.streakDays, student.lastActiveAt, completedAt);
          student.streakDays = nextStreak.streakDays;
          if (!student.lastActiveAt || completedAt.getTime() > student.lastActiveAt.getTime()) {
            student.lastActiveAt = completedAt;
          }
        }
      } else if (foundAct) {
        const graded = await gradeActivitySubmission({
          type: foundAct.activity.type,
          payloadJson: foundAct.activity.payloadJson,
          submittedCode: ev.submittedCode,
          answersJson: ev.answersJson,
        });

        if (ev.passed && !graded.passed) {
          results.push({
            clientEventId: ev.clientEventId,
            status: "REJECTED_INVALID",
            xpAwarded: 0,
            coinsAwarded: 0,
            message: `Activity failed backend verification: ${graded.feedback}`,
          });
          continue;
        }

        seenIds.add(ev.clientEventId);
        this.activityAttempts.push({
          id: randomUUID(),
          studentId,
          activityId: ev.activityId,
          clientEventId: ev.clientEventId,
          deviceId,
          source: "ANDROID_OFFLINE_SYNC",
          passed: graded.passed,
          scorePercent: graded.scorePercent,
          durationSeconds: ev.durationSeconds,
          submittedCode: ev.submittedCode,
          answersJson: ev.answersJson,
          completedAt,
          syncedAt,
        });

        if (ev.submittedCode) {
          this.codingSubmissions.push({
            id: randomUUID(),
            studentId,
            activityId: ev.activityId,
            sourceCode: ev.submittedCode,
            passed: graded.passed,
            stdout: graded.codeRun?.stdout ?? "",
            source: "ANDROID_OFFLINE_SYNC",
            submittedAt: completedAt,
          });
        }

        if (graded.passed) {
          if (
            this.awardXpAndCoins(
              student,
              foundAct.activity.xpReward,
              foundAct.activity.coinReward,
              "ACTIVITY_PASS",
              ev.activityId
            )
          ) {
            xpAwarded = foundAct.activity.xpReward;
            coinsAwarded = foundAct.activity.coinReward;
          }
          const nextStreak = computeNextStreak(student.streakDays, student.lastActiveAt, completedAt);
          student.streakDays = nextStreak.streakDays;
          if (!student.lastActiveAt || completedAt.getTime() > student.lastActiveAt.getTime()) {
            student.lastActiveAt = completedAt;
          }
        }
      }

      results.push({
        clientEventId: ev.clientEventId,
        status: "ACKED",
        xpAwarded,
        coinsAwarded,
      });
    }

    student.lastSyncedAt = new Date().toISOString();
    const newlyEarnedBadges = this.evaluateAndGrantBadges(student);

    return {
      deviceId,
      processedAtIso: student.lastSyncedAt,
      results,
      totalXp: student.totalXp,
      coins: student.coins,
      currentLevel: student.currentLevel,
      streakDays: student.streakDays,
      newlyEarnedBadges,
    };
  }

  async getTeacherOverview(teacherUserId: string): Promise<TeacherOverviewPayload> {
    await this.ensureReady();
    const classes = await this.getTeacherClasses(teacherUserId);
    const students = await this.getTeacherStudents(teacherUserId);
    const assignments = await this.getTeacherAssignments(teacherUserId);
    const allowedStudentIds = new Set(students.map((s) => s.studentId));

    const teacherActs = this.activityAttempts.filter((a) => allowedStudentIds.has(a.studentId));
    const teacherTests = this.testAttempts.filter((t) => allowedStudentIds.has(t.studentId));
    const teacherDaily = this.dailyChallengeAttemptsList.filter((d) =>
      allowedStudentIds.has(d.studentId)
    );

    const unifiedActivity: NonNullable<TeacherOverviewPayload["recentActivity"]> = [
      ...teacherActs.map((a) => {
        const st = this.students.get(a.studentId);
        const u = st ? this.users.get(st.userId) : undefined;
        const act = this.findActivity(a.activityId);
        return {
          id: a.id,
          studentId: a.studentId,
          studentName: u?.fullName ?? "Student",
          username: u?.username ?? "student",
          classroomName: st?.classroomName ?? null,
          title: act?.activity.title ?? a.activityId,
          kind: "ACTIVITY" as const,
          source: a.source,
          passed: a.passed,
          scorePercent: a.scorePercent,
          completedAtIso: a.completedAt.toISOString(),
          syncedAtIso: a.source === "ANDROID_OFFLINE_SYNC" ? a.syncedAt.toISOString() : null,
        };
      }),
      ...teacherTests.map((t) => {
        const st = this.students.get(t.studentId);
        const u = st ? this.users.get(st.userId) : undefined;
        const lesson = this.findLessonAndNeighbors(t.lessonId)?.lesson;
        return {
          id: t.id,
          studentId: t.studentId,
          studentName: u?.fullName ?? "Student",
          username: u?.username ?? "student",
          classroomName: st?.classroomName ?? null,
          title: lesson?.topicTest.title ?? `Topic Test: ${lesson?.title ?? t.lessonId}`,
          kind: "TOPIC_TEST" as const,
          source: t.source,
          passed: t.passed,
          scorePercent: t.scorePercent,
          completedAtIso: t.submittedAt.toISOString(),
          syncedAtIso: t.syncedAt ? t.syncedAt.toISOString() : null,
        };
      }),
      ...teacherDaily.map((d) => {
        const st = this.students.get(d.studentId);
        const u = st ? this.users.get(st.userId) : undefined;
        const ch = this.dailyChallenges.find((c) => c.id === d.challengeId);
        return {
          id: d.id,
          studentId: d.studentId,
          studentName: u?.fullName ?? "Student",
          username: u?.username ?? "student",
          classroomName: st?.classroomName ?? null,
          title: ch ? `Daily Challenge: ${ch.title}` : `Daily Challenge (${d.challengeId})`,
          kind: "DAILY_CHALLENGE" as const,
          source: d.source,
          passed: d.passed,
          scorePercent: d.scorePercent,
          completedAtIso: d.submittedAt.toISOString(),
          syncedAtIso: d.syncedAt ? d.syncedAt.toISOString() : null,
        };
      }),
    ];

    const offlineItems = unifiedActivity
      .filter((item) => item.source === "ANDROID_OFFLINE_SYNC" && item.syncedAtIso !== null)
      .sort((a, b) => (b.syncedAtIso ?? "").localeCompare(a.syncedAtIso ?? ""));
    const onlineItems = unifiedActivity.filter((item) => item.source === "WEB_ONLINE");

    const avgXp =
      students.length > 0
        ? Math.round(students.reduce((acc, s) => acc + s.totalXp, 0) / students.length)
        : 0;

    return {
      stats: {
        totalClasses: classes.length,
        totalStudents: students.length,
        activeAssignments: assignments.length,
        offlineSyncedSessions: offlineItems.length,
        onlineSessions: onlineItems.length,
        dailyChallengeAttemptsCount: teacherDaily.length,
        averageXp: avgXp,
      },
      classes,
      recentSyncs: offlineItems.slice(0, 15).map((item) => ({
        studentId: item.studentId,
        studentName: item.studentName,
        username: item.username,
        activityTitle: item.title,
        kind: item.kind,
        source: item.source,
        passed: item.passed,
        scorePercent: item.scorePercent,
        completedAtIso: item.completedAtIso,
        syncedAtIso: item.syncedAtIso!,
      })),
      recentActivity: [...unifiedActivity]
        .sort((a, b) => b.completedAtIso.localeCompare(a.completedAtIso))
        .slice(0, 25),
    };
  }

  async getTeacherClasses(teacherUserId: string) {
    await this.ensureReady();
    return Array.from(this.classrooms.values())
      .filter((c) => c.teacherId === teacherUserId)
      .map((c) => ({
        id: c.id,
        name: c.name,
        joinCode: c.joinCode,
        standardGrade: c.standardGrade,
        studentCount: Array.from(this.students.values()).filter((s) => s.classroomId === c.id)
          .length,
        assignmentCount: Array.from(this.assignments.values()).filter(
          (a) => a.classroomId === c.id
        ).length,
      }));
  }

  async createClassroom(teacherUserId: string, input: CreateClassroom) {
    await this.ensureReady();
    const id = `class-${randomUUID().slice(0, 8)}`;
    const joinCode = `CLQ-${input.standardGrade}${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
    const c: StoredClassroom = {
      id,
      name: input.name,
      joinCode,
      standardGrade: input.standardGrade,
      teacherId: teacherUserId,
    };
    this.classrooms.set(id, c);
    return {
      id: c.id,
      name: c.name,
      joinCode: c.joinCode,
      standardGrade: c.standardGrade,
      studentCount: 0,
      assignmentCount: 0,
    };
  }

  async enrollStudentInClass(
    teacherUserId: string,
    classroomId: string,
    studentIdentifier: string
  ) {
    await this.ensureReady();
    const classroom = this.classrooms.get(classroomId);
    if (!classroom) throw new Error("CLASSROOM_NOT_FOUND");
    if (classroom.teacherId !== teacherUserId) throw new Error("FORBIDDEN");

    const q = studentIdentifier.trim().toLowerCase();
    const student = Array.from(this.students.values()).find((s) => {
      const u = this.users.get(s.userId);
      return (
        s.id.toLowerCase() === q ||
        u?.username.toLowerCase() === q ||
        u?.email.toLowerCase() === q
      );
    });
    if (!student) throw new Error("STUDENT_NOT_FOUND");
    if (student.classroomId) {
      const currentClass = this.classrooms.get(student.classroomId);
      if (currentClass && currentClass.teacherId !== teacherUserId) {
        throw new Error("FORBIDDEN");
      }
    }
    student.classroomId = classroom.id;
    student.classroomName = classroom.name;
    const user = this.users.get(student.userId)!;
    return { enrolled: true, studentName: user.fullName };
  }

  async getTeacherStudents(teacherUserId: string) {
    await this.ensureReady();
    const teacherClassIds = new Set(
      Array.from(this.classrooms.values())
        .filter((c) => c.teacherId === teacherUserId)
        .map((c) => c.id)
    );
    return Array.from(this.students.values())
      .filter((s) => s.classroomId !== null && teacherClassIds.has(s.classroomId))
      .map((s) => {
        const u = this.users.get(s.userId)!;
        const lessonsCompleted = new Set(
          this.testAttempts
            .filter((t) => t.studentId === s.id && t.passed)
            .map((t) => t.lessonId)
        ).size;
        return {
          studentId: s.id,
          userId: s.userId,
          fullName: u.fullName,
          username: u.username,
          avatarEmoji: s.avatarEmoji,
          standardGrade: s.standardGrade,
          classroomName: s.classroomName ?? null,
          totalXp: s.totalXp,
          coins: s.coins,
          currentLevel: s.currentLevel,
          streakDays: s.streakDays,
          lastSyncedAt: s.lastSyncedAt,
          lessonsCompleted,
        };
      });
  }

  async getTeacherStudentProgress(
    studentId: string,
    teacherUserId?: string,
    teacherRole?: string
  ): Promise<TeacherStudentProgressPayload | null> {
    await this.ensureReady();
    const student = this.students.get(studentId);
    if (!student) return null;
    if (teacherUserId && teacherRole !== "ADMIN") {
      const classroom = student.classroomId ? this.classrooms.get(student.classroomId) : undefined;
      if (!classroom || classroom.teacherId !== teacherUserId) {
        throw new Error("FORBIDDEN");
      }
    }
    const report = await this.getStudentProgressReport(studentId);
    const submissions = this.codingSubmissions
      .filter((c) => c.studentId === studentId)
      .sort((a, b) => b.submittedAt.getTime() - a.submittedAt.getTime())
      .map((c) => {
        const act = this.findActivity(c.activityId);
        return {
          id: c.id,
          activityTitle: act?.activity.title ?? c.activityId,
          sourceCode: c.sourceCode,
          passed: c.passed,
          stdout: c.stdout,
          source: c.source,
          submittedAtIso: c.submittedAt.toISOString(),
        };
      });

    return {
      student: report.user,
      report,
      codingSubmissions: submissions,
    };
  }

  async getTeacherAssignments(teacherUserId: string) {
    await this.ensureReady();
    const teacherClassIds = new Set(
      Array.from(this.classrooms.values())
        .filter((c) => c.teacherId === teacherUserId)
        .map((c) => c.id)
    );
    return Array.from(this.assignments.values())
      .filter((a) => a.teacherId === teacherUserId || teacherClassIds.has(a.classroomId))
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map((a) => {
        const classroom = this.classrooms.get(a.classroomId);
        const lesson = this.findLessonAndNeighbors(a.lessonId)?.lesson;
        const studentsInClass = Array.from(this.students.values()).filter(
          (s) => s.classroomId === a.classroomId
        );
        const completedCount = studentsInClass.filter((s) =>
          this.assignmentCompletions.has(`${a.id}:${s.id}`)
        ).length;
        return {
          id: a.id,
          title: a.title,
          instructions: a.instructions,
          classroomId: a.classroomId,
          classroomName: classroom?.name ?? "Classroom",
          lessonId: a.lessonId,
          lessonTitle: lesson?.title ?? a.lessonId,
          dueDateIso: a.dueDate.toISOString(),
          bonusXp: a.bonusXp,
          completedCount,
          totalStudents: studentsInClass.length,
        };
      });
  }

  async createAssignment(teacherUserId: string, input: CreateAssignment) {
    await this.ensureReady();
    const classroom = this.classrooms.get(input.classroomId);
    if (!classroom) throw new Error("CLASSROOM_NOT_FOUND");
    if (classroom.teacherId !== teacherUserId) throw new Error("FORBIDDEN");
    if (!this.findLessonAndNeighbors(input.lessonId)) throw new Error("LESSON_NOT_FOUND");
    const id = `assign-${randomUUID().slice(0, 8)}`;
    this.assignments.set(id, {
      id,
      classroomId: input.classroomId,
      lessonId: input.lessonId,
      teacherId: teacherUserId,
      title: input.title,
      instructions: input.instructions,
      dueDate: new Date(input.dueDateIso),
      bonusXp: input.bonusXp,
      createdAt: new Date(),
    });
    return { id, title: input.title };
  }

  async createOrUpdateQuiz(input: CreateQuiz): Promise < TopicTestDto > {
          await this.ensureReady();
          const found = this.findLessonAndNeighbors(input.lessonId);
          if(!found) throw new Error("LESSON_NOT_FOUND");
          found.lesson.topicTest = {
            id: found.lesson.topicTest.id,
            title: input.title,
            passPercent: input.passPercent,
            questions: input.questions,
          };
          found.lesson.syncSeq = ++this.syncSeqCounter;
          return {
            id: found.lesson.topicTest.id,
            lessonId: input.lessonId,
            title: input.title,
            passPercent: input.passPercent,
            questions: input.questions,
          };
        }

  async createLesson(input: CreateLesson): Promise < LessonDto > {
          await this.ensureReady();
          for(const track of this.tracks) {
          const level = track.levels.find((l) => l.id === input.levelId);
          if (level) {
            const lessonId = `custom-${randomUUID().slice(0, 8)}`;
            const newLesson: SeedLesson = {
              id: lessonId,
              orderIndex: level.lessons.length + 1,
              title: input.title,
              summary: input.summary,
              difficulty: input.difficulty,
              estimatedMinutes: input.estimatedMinutes,
              notesMarkdown: input.notesMarkdown,
              examples: input.examples,
              keyTakeaways: input.keyTakeaways,
              xpReward: input.xpReward,
              coinReward: input.coinReward,
              syncSeq: ++this.syncSeqCounter,
              topicTest: {
                id: `test-${lessonId}`,
                title: `${input.title} Checkpoint`,
                passPercent: 70,
                questions: [
                  {
                    id: `q-${lessonId}-1`,
                    prompt: `Have you reviewed ${input.title}?`,
                    options: ["Yes, ready to code!", "Need more practice"],
                    correctIndex: 0,
                    explanation: "Great job completing the lesson review!",
                  },
                ],
              },
              activities: [],
            };
            level.lessons.push(newLesson);
            return this.buildLessonDto(newLesson, level.id, null);
          }
        }
        throw new Error("LEVEL_NOT_FOUND");
      }

  async updateLesson(lessonId: string, input: UpdateLesson): Promise < LessonDto > {
        await this.ensureReady();
        const found = this.findLessonAndNeighbors(lessonId);
        if(!found) throw new Error("LESSON_NOT_FOUND");
        if(input.title !== undefined) found.lesson.title = input.title;
        if(input.summary !== undefined) found.lesson.summary = input.summary;
        if(input.notesMarkdown !== undefined) found.lesson.notesMarkdown = input.notesMarkdown;
        if(input.difficulty !== undefined) found.lesson.difficulty = input.difficulty;
        if(input.estimatedMinutes !== undefined) found.lesson.estimatedMinutes = input.estimatedMinutes;
        if(input.xpReward !== undefined) found.lesson.xpReward = input.xpReward;
        if(input.coinReward !== undefined) found.lesson.coinReward = input.coinReward;
        if(input.examples !== undefined) found.lesson.examples = input.examples;
        if(input.keyTakeaways !== undefined) found.lesson.keyTakeaways = input.keyTakeaways;
        found.lesson.syncSeq = ++this.syncSeqCounter;
        return this.buildLessonDto(found.lesson, found.level.id, null);
      }
    }
