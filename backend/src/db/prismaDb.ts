import { Prisma, PrismaClient } from "@prisma/client";
import type {
  ActivityDto,
  ActivitySubmitRequest,
  ActivitySubmitResponse,
  BadgeDto,
  CodeExample,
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
  TopicTestQuestion,
  TopicTestSubmitResponse,
  UpdateLesson,
  UpdateStudentProfile,
  UserProfileDto,
} from "@clearnquest/shared-contracts";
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

export class PrismaAppRepository implements AppRepository {
  constructor(private readonly prisma: PrismaClient) { }

  private async ensureStarterUnlocks(studentId: string): Promise<void> {
    const existing = await this.prisma.unlockEntitlement.count({ where: { studentId } });
    if (existing > 0) return;

    const firstLessons = await this.prisma.lesson.findMany({
      where: { orderIndex: 1, level: { orderIndex: 1 } },
      select: { id: true, syncSeq: true },
    });
    if (firstLessons.length === 0) return;

    await this.prisma.unlockEntitlement.createMany({
      data: firstLessons.map((l) => ({
        studentId,
        lessonId: l.id,
        sourceAttemptId: "starter-unlock",
        syncSeq: l.syncSeq,
      })),
      skipDuplicates: true,
    });
  }

  private async awardXpAndCoins(
    studentId: string,
    deltaXp: number,
    deltaCoins: number,
    reason: string,
    refId: string
  ): Promise<{ awarded: boolean; totalXp: number; coins: number; currentLevel: number }> {
    const existing = await this.prisma.xpLedger.findUnique({
      where: { studentId_reason_refId: { studentId, reason, refId } },
    });
    const student = await this.prisma.studentProfile.findUniqueOrThrow({ where: { id: studentId } });
    if (existing) {
      return {
        awarded: false,
        totalXp: student.totalXp,
        coins: student.coins,
        currentLevel: student.currentLevel,
      };
    }

    const newXp = student.totalXp + deltaXp;
    const newCoins = student.coins + deltaCoins;
    const newLevel = computeLevelFromXp(newXp);

    await this.prisma.$transaction([
      this.prisma.xpLedger.create({
        data: { studentId, deltaXp, deltaCoins, reason, refId },
      }),
      this.prisma.studentProfile.update({
        where: { id: studentId },
        data: { totalXp: newXp, coins: newCoins, currentLevel: newLevel },
      }),
    ]);

    return { awarded: true, totalXp: newXp, coins: newCoins, currentLevel: newLevel };
  }

  private async evaluateAndGrantBadges(studentId: string): Promise<BadgeDto[]> {
    const [student, allBadges, earned, attempts, tests, dailyCount] = await Promise.all([
      this.prisma.studentProfile.findUniqueOrThrow({ where: { id: studentId } }),
      this.prisma.badge.findMany(),
      this.prisma.studentBadge.findMany({ where: { studentId } }),
      this.prisma.activityAttempt.findMany({
        where: { studentId, passed: true },
        include: { activity: { select: { type: true } } },
      }),
      this.prisma.topicTestAttempt.findMany({ where: { studentId } }),
      this.prisma.dailyChallengeAttempt.count({ where: { studentId, passed: true } }),
    ]);

    const earnedIds = new Set(earned.map((e) => e.badgeId));
    const newlyEarned: BadgeDto[] = [];
    let currentXp = student.totalXp;
    let currentCoins = student.coins;
    let totalBonusXp = 0;
    let totalBonusCoins = 0;
    let grantedAnother = true;

    while (grantedAnother) {
      grantedAnother = false;
      const eligibleCodes = evaluateEligibleBadgeCodes({
        totalXp: currentXp,
        streakDays: student.streakDays,
        passedCodingCount: new Set(
          attempts.filter((a) => a.activity.type === "C_CODING").map((a) => a.activityId)
        ).size,
        passedDebugCount: attempts.filter((a) => a.activity.type === "DEBUG").length,
        passedPuzzleOrArrangeCount: attempts.filter(
          (a) => a.activity.type === "PUZZLE" || a.activity.type === "CODE_ARRANGEMENT"
        ).length,
        perfectTestCount: tests.filter((t) => t.scorePercent === 100).length,
        dailyChallengeCount: dailyCount,
        offlineSyncCount: attempts.filter((a) => a.source === "ANDROID_OFFLINE_SYNC").length,
        totalPassedActivities: attempts.length + tests.filter((t) => t.passed).length,
      });

      for (const code of eligibleCodes) {
        const badge = allBadges.find((b) => b.code === code);
        if (!badge || earnedIds.has(badge.id)) continue;
        const created = await this.prisma.studentBadge.create({
          data: { studentId, badgeId: badge.id },
        });
        earnedIds.add(badge.id);
        currentXp += badge.xpBonus;
        currentCoins += badge.coinBonus;
        totalBonusXp += badge.xpBonus;
        totalBonusCoins += badge.coinBonus;
        newlyEarned.push({
          id: badge.id,
          code: badge.code,
          title: badge.title,
          description: badge.description,
          icon: badge.icon,
          xpBonus: badge.xpBonus,
          coinBonus: badge.coinBonus,
          earned: true,
          earnedAt: created.earnedAt.toISOString(),
        });
        grantedAnother = true;
      }
    }

    if (totalBonusXp > 0 || totalBonusCoins > 0) {
      await this.prisma.studentProfile.update({
        where: { id: studentId },
        data: {
          totalXp: currentXp,
          coins: currentCoins,
          currentLevel: computeLevelFromXp(currentXp),
        },
      });
    }

    return newlyEarned;
  }

  async findAuthUserByIdentifier(identifier: string): Promise<AuthUserRecord | null> {
    const q = identifier.trim();
    const user = await this.prisma.user.findFirst({
      where: {
        OR: [
          { email: { equals: q, mode: "insensitive" } },
          { username: { equals: q, mode: "insensitive" } },
        ],
      },
    });
    if (!user) return null;
    return {
      id: user.id,
      email: user.email,
      username: user.username,
      passwordHash: user.passwordHash,
      fullName: user.fullName,
      role: user.role,
    };
  }

  async getUserProfile(userId: string): Promise<UserProfileDto | null> {
    const u = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        studentProfile: { include: { classroom: true } },
        teacherProfile: true,
      },
    });
    if (!u) return null;
    return {
      id: u.id,
      email: u.email,
      username: u.username,
      fullName: u.fullName,
      role: u.role,
      studentProfile: u.studentProfile
        ? {
          id: u.studentProfile.id,
          userId: u.studentProfile.userId,
          standardGrade: u.studentProfile.standardGrade,
          classroomId: u.studentProfile.classroomId,
          classroomName: u.studentProfile.classroom?.name ?? null,
          avatarEmoji: u.studentProfile.avatarEmoji,
          totalXp: u.studentProfile.totalXp,
          coins: u.studentProfile.coins,
          currentLevel: u.studentProfile.currentLevel,
          streakDays: u.studentProfile.streakDays,
          lastSyncedAt: u.studentProfile.lastSyncedAt?.toISOString() ?? null,
        }
        : null,
      teacherProfile: u.teacherProfile
        ? {
          id: u.teacherProfile.id,
          userId: u.teacherProfile.userId,
          schoolName: u.teacherProfile.schoolName,
          subjectFocus: u.teacherProfile.subjectFocus,
        }
        : null,
    };
  }

  async createUser(input: RegisterRequest, passwordHash: string): Promise<UserProfileDto> {
    const existing = await this.prisma.user.findFirst({
      where: {
        OR: [
          { email: { equals: input.email.trim(), mode: "insensitive" } },
          { username: { equals: input.username.trim(), mode: "insensitive" } },
        ],
      },
    });
    if (existing) throw new Error("EMAIL_OR_USERNAME_EXISTS");

    let classroomId: string | null = null;
    if (input.role === "STUDENT" && input.classroomCode) {
      const classroom = await this.prisma.classroom.findUnique({
        where: { joinCode: input.classroomCode.trim().toUpperCase() },
      });
      classroomId = classroom?.id ?? null;
    }

    const user = await this.prisma.user.create({
      data: {
        email: input.email.trim().toLowerCase(),
        username: input.username.trim(),
        passwordHash,
        fullName: input.fullName.trim(),
        role: input.role,
        ...(input.role === "STUDENT"
          ? {
            studentProfile: {
              create: {
                standardGrade: input.standardGrade ?? 5,
                classroomId,
                avatarEmoji: input.avatarEmoji ?? "🦊",
                coins: 20,
                streakDays: 1,
                lastActiveAt: new Date(),
              },
            },
          }
          : {
            teacherProfile: {
              create: {
                schoolName: input.schoolName ?? "School C-Lab",
              },
            },
          }),
      },
      include: { studentProfile: true },
    });

    if (user.studentProfile) {
      await this.ensureStarterUnlocks(user.studentProfile.id);
    }
    return (await this.getUserProfile(user.id))!;
  }

  async updateStudentProfile(userId: string, patch: UpdateStudentProfile): Promise<UserProfileDto> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { studentProfile: true },
    });
    if (!user || !user.studentProfile) throw new Error("STUDENT_NOT_FOUND");

    await this.prisma.$transaction([
      ...(patch.fullName
        ? [this.prisma.user.update({ where: { id: userId }, data: { fullName: patch.fullName.trim() } })]
        : []),
      this.prisma.studentProfile.update({
        where: { id: user.studentProfile.id },
        data: {
          ...(patch.standardGrade ? { standardGrade: patch.standardGrade } : {}),
          ...(patch.avatarEmoji ? { avatarEmoji: patch.avatarEmoji } : {}),
        },
      }),
    ]);

    return (await this.getUserProfile(userId))!;
  }

  async getCurriculum(studentId: string | null, gradeFilter?: StandardGrade): Promise<GradeTrackDto[]> {
    if (studentId) {
      await this.ensureStarterUnlocks(studentId);
    }
    const [tracks, unlocks, testAttempts, actAttempts] = await Promise.all([
      this.prisma.gradeTrack.findMany({
        where: gradeFilter ? { standardGrade: gradeFilter } : undefined,
        orderBy: { standardGrade: "asc" },
        include: {
          levels: {
            orderBy: { orderIndex: "asc" },
            include: {
              lessons: {
                orderBy: { orderIndex: "asc" },
                include: {
                  topicTest: true,
                  activities: { orderBy: { orderIndex: "asc" } },
                },
              },
            },
          },
        },
      }),
      studentId
        ? this.prisma.unlockEntitlement.findMany({ where: { studentId }, select: { lessonId: true } })
        : Promise.resolve([]),
      studentId
        ? this.prisma.topicTestAttempt.findMany({ where: { studentId } })
        : Promise.resolve([]),
      studentId
        ? this.prisma.activityAttempt.findMany({ where: { studentId } })
        : Promise.resolve([]),
    ]);

    const unlockedIds = new Set(unlocks.map((u) => u.lessonId));

    return tracks.map((track) => ({
      id: track.id,
      standardGrade: track.standardGrade as StandardGrade,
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
        lessons: lvl.lessons.map((l) => {
          const tAttempts = l.topicTest
            ? testAttempts.filter((t) => t.topicTestId === l.topicTest!.id)
            : [];
          const topicTestPassed = tAttempts.some((t) => t.passed);
          const bestTestScore =
            tAttempts.length > 0 ? Math.max(...tAttempts.map((t) => t.scorePercent)) : null;

          const activities: ActivityDto[] = l.activities.map((a) => {
            const aAttempts = actAttempts.filter((at) => at.activityId === a.id);
            return {
              id: a.id,
              lessonId: l.id,
              orderIndex: a.orderIndex,
              type: a.type,
              title: a.title,
              prompt: a.prompt,
              payloadJson: (a.payloadJson ?? {}) as Record<string, unknown>,
              xpReward: a.xpReward,
              coinReward: a.coinReward,
              completed: aAttempts.some((at) => at.passed),
              bestScorePercent:
                aAttempts.length > 0 ? Math.max(...aAttempts.map((at) => at.scorePercent)) : undefined,
            };
          });

          const isFirst = lvl.orderIndex === 1 && l.orderIndex === 1;
          return {
            id: l.id,
            levelId: lvl.id,
            orderIndex: l.orderIndex,
            title: l.title,
            summary: l.summary,
            difficulty: l.difficulty,
            estimatedMinutes: l.estimatedMinutes,
            videoUrl: l.videoUrl,
            notesMarkdown: l.notesMarkdown,
            examples: (l.examplesJson ?? []) as unknown as CodeExample[],
            keyTakeaways: (l.keyTakeawaysJson ?? []) as unknown as string[],
            xpReward: l.xpReward,
            coinReward: l.coinReward,
            syncSeq: l.syncSeq,
            unlocked: studentId ? isFirst || unlockedIds.has(l.id) : true,
            completed: topicTestPassed || (activities.length > 0 && activities.every((a) => a.completed)),
            topicTestPassed,
            bestTestScore,
            topicTest: l.topicTest
              ? {
                id: l.topicTest.id,
                lessonId: l.id,
                title: l.topicTest.title,
                passPercent: l.topicTest.passPercent,
                questions: (l.topicTest.questions ?? []) as unknown as TopicTestQuestion[],
              }
              : null,
            activities,
          };
        }),
      })),
    }));
  }

  async getLessonDetail(lessonId: string, studentId: string | null): Promise<LessonDto | null> {
    const tracks = await this.getCurriculum(studentId);
    for (const track of tracks) {
      for (const lvl of track.levels) {
        const found = lvl.lessons.find((l) => l.id === lessonId);
        if (found) return found;
      }
    }
    return null;
  }

  async getActivityById(activityId: string): Promise<ActivityDto | null> {
    const a = await this.prisma.activity.findUnique({ where: { id: activityId } });
    if (!a) return null;
    return {
      id: a.id,
      lessonId: a.lessonId,
      orderIndex: a.orderIndex,
      type: a.type,
      title: a.title,
      prompt: a.prompt,
      payloadJson: (a.payloadJson ?? {}) as Record<string, unknown>,
      xpReward: a.xpReward,
      coinReward: a.coinReward,
    };
  }

  async submitTopicTest(
    studentId: string,
    lessonId: string,
    answers: Record<string, number>
  ): Promise<TopicTestSubmitResponse> {
    const lesson = await this.prisma.lesson.findUnique({
      where: { id: lessonId },
      include: {
        topicTest: true,
        level: { include: { gradeTrack: true } },
      },
    });
    if (!lesson || !lesson.topicTest) throw new Error("LESSON_NOT_FOUND");
    const questions = (lesson.topicTest.questions ?? []) as unknown as TopicTestQuestion[];
    const questionResults = questions.map((q) => {
      const selected = answers[q.id] ?? null;
      return {
        questionId: q.id,
        selectedIndex: selected,
        correctIndex: q.correctIndex,
        isCorrect: selected === q.correctIndex,
        explanation: q.explanation,
      };
    });
    const correctCount = questionResults.filter((r) => r.isCorrect).length;
    const scorePercent = Math.round((correctCount / Math.max(1, questions.length)) * 100);
    const passed = scorePercent >= lesson.topicTest.passPercent;

    const attempt = await this.prisma.topicTestAttempt.create({
      data: {
        studentId,
        topicTestId: lesson.topicTest.id,
        answers: answers as Prisma.InputJsonValue,
        scorePercent,
        passed,
      },
    });

    const unlockedLessonIds: string[] = [];
    let xpEarned = 0;
    let coinsEarned = 0;

    if (passed) {
      const sameTrackLessons = await this.prisma.lesson.findMany({
        where: { level: { gradeTrackId: lesson.level.gradeTrackId } },
        orderBy: [{ level: { orderIndex: "asc" } }, { orderIndex: "asc" }],
      });
      const idx = sameTrackLessons.findIndex((l) => l.id === lessonId);
      const nextLesson = idx >= 0 ? sameTrackLessons[idx + 1] : undefined;
      const toUnlock = [lesson, ...(nextLesson ? [nextLesson] : [])];

      for (const l of toUnlock) {
        await this.prisma.unlockEntitlement.upsert({
          where: { studentId_lessonId: { studentId, lessonId: l.id } },
          update: {},
          create: {
            studentId,
            lessonId: l.id,
            sourceAttemptId: attempt.id,
            syncSeq: l.syncSeq,
          },
        });
        unlockedLessonIds.push(l.id);
      }

      const xpRes = await this.awardXpAndCoins(
        studentId,
        lesson.xpReward,
        lesson.coinReward,
        "TOPIC_TEST_PASS",
        lessonId
      );
      if (xpRes.awarded) {
        xpEarned = lesson.xpReward;
        coinsEarned = lesson.coinReward;
      }
    }

    const st = await this.prisma.studentProfile.findUniqueOrThrow({ where: { id: studentId } });
    const now = new Date();
    const nextStreak = computeNextStreak(st.streakDays, st.lastActiveAt, now);
    await this.prisma.studentProfile.update({
      where: { id: studentId },
      data: { streakDays: nextStreak.streakDays, lastActiveAt: now },
    });

    const newlyEarnedBadges = await this.evaluateAndGrantBadges(studentId);
    const refreshed = await this.prisma.studentProfile.findUniqueOrThrow({ where: { id: studentId } });

    return {
      attemptId: attempt.id,
      topicTestId: lesson.topicTest.id,
      lessonId,
      scorePercent,
      correctCount,
      totalQuestions: questions.length,
      passed,
      passPercent: lesson.topicTest.passPercent,
      unlockedLessonIds,
      xpEarned,
      coinsEarned,
      totalXp: refreshed.totalXp,
      coins: refreshed.coins,
      currentLevel: refreshed.currentLevel,
      newlyEarnedBadges,
      questionResults,
    };
  }

  async submitActivity(
    studentId: string,
    activityId: string,
    input: ActivitySubmitRequest
  ): Promise<ActivitySubmitResponse> {
    const activity = await this.prisma.activity.findUnique({ where: { id: activityId } });
    if (!activity) throw new Error("ACTIVITY_NOT_FOUND");

    const graded = await gradeActivitySubmission({
      type: activity.type,
      payloadJson: (activity.payloadJson ?? {}) as Record<string, unknown>,
      submittedCode: input.submittedCode,
      answersJson: input.answersJson,
      stdin: input.stdin,
    });

    const now = new Date();
    const attempt = await this.prisma.activityAttempt.create({
      data: {
        studentId,
        activityId,
        source: "WEB_ONLINE",
        passed: graded.passed,
        scorePercent: graded.scorePercent,
        durationSeconds: input.durationSeconds,
        submittedCode: input.submittedCode,
        answersJson: input.answersJson as Prisma.InputJsonValue | undefined,
        completedAt: now,
      },
    });

    if (activity.type === "C_CODING" || activity.type === "DEBUG") {
      await this.prisma.codingSubmission.create({
        data: {
          studentId,
          activityId,
          sourceCode: input.submittedCode ?? "",
          stdin: input.stdin ?? "",
          compiled: graded.codeRun?.compiled ?? false,
          stdout: graded.codeRun?.stdout ?? "",
          stderr: graded.codeRun?.stderr ?? "",
          passedTests: graded.codeRun?.testCaseResults?.filter((t) => t.passed).length ?? 0,
          totalTests: graded.codeRun?.testCaseResults?.length ?? 0,
          passed: graded.passed,
          executionMs: graded.codeRun?.executionMs ?? 0,
          source: "WEB_ONLINE",
        },
      });
    }

    let xpEarned = 0;
    let coinsEarned = 0;
    if (graded.passed) {
      const xpRes = await this.awardXpAndCoins(
        studentId,
        activity.xpReward,
        activity.coinReward,
        "ACTIVITY_PASS",
        activityId
      );
      if (xpRes.awarded) {
        xpEarned = activity.xpReward;
        coinsEarned = activity.coinReward;
      }
      const st = await this.prisma.studentProfile.findUniqueOrThrow({ where: { id: studentId } });
      const nextStreak = computeNextStreak(st.streakDays, st.lastActiveAt, now);
      await this.prisma.studentProfile.update({
        where: { id: studentId },
        data: { streakDays: nextStreak.streakDays, lastActiveAt: now },
      });
    }

    const newlyEarnedBadges = await this.evaluateAndGrantBadges(studentId);
    const refreshed = await this.prisma.studentProfile.findUniqueOrThrow({ where: { id: studentId } });

    return {
      attemptId: attempt.id,
      activityId,
      lessonId: activity.lessonId,
      passed: graded.passed,
      scorePercent: graded.scorePercent,
      feedback: graded.feedback,
      xpEarned,
      coinsEarned,
      totalXp: refreshed.totalXp,
      coins: refreshed.coins,
      currentLevel: refreshed.currentLevel,
      streakDays: refreshed.streakDays,
      codeRun: graded.codeRun,
      newlyEarnedBadges,
    };
  }

  private async getBadgesForStudent(studentId: string): Promise<BadgeDto[]> {
    const [all, earned] = await Promise.all([
      this.prisma.badge.findMany(),
      this.prisma.studentBadge.findMany({ where: { studentId } }),
    ]);
    const map = new Map(earned.map((e) => [e.badgeId, e.earnedAt]));
    return all.map((b) => ({
      id: b.id,
      code: b.code,
      title: b.title,
      description: b.description,
      icon: b.icon,
      xpBonus: b.xpBonus,
      coinBonus: b.coinBonus,
      earned: map.has(b.id),
      earnedAt: map.get(b.id)?.toISOString() ?? null,
    }));
  }

  async getStudentDashboard(userId: string): Promise<StudentDashboardPayload> {
    const user = await this.getUserProfile(userId);
    if (!user || !user.studentProfile) throw new Error("STUDENT_NOT_FOUND");
    const studentId = user.studentProfile.id;

    const [gradeTracks, dailyChallenge, badges, assignments, recentAttempts] = await Promise.all([
      this.getCurriculum(studentId),
      this.getDailyChallenge(studentId),
      this.getBadgesForStudent(studentId),
      user.studentProfile.classroomId
        ? this.prisma.assignment.findMany({
          where: { classroomId: user.studentProfile.classroomId },
          include: {
            lesson: true,
            classroom: true,
            submissions: { where: { studentId } },
          },
        })
        : Promise.resolve([]),
      this.prisma.activityAttempt.findMany({
        where: { studentId },
        orderBy: { completedAt: "desc" },
        take: 8,
        include: { activity: { include: { lesson: true } } },
      }),
    ]);

    return {
      profile: user.studentProfile,
      user,
      dailyChallenge,
      badges,
      assignments: assignments.map((a) => ({
        id: a.id,
        title: a.title,
        instructions: a.instructions,
        lessonId: a.lessonId,
        lessonTitle: a.lesson.title,
        classroomName: a.classroom.name,
        dueDateIso: a.dueDate.toISOString(),
        bonusXp: a.bonusXp,
        completed: a.submissions.some((s) => s.completed),
      })),
      recentActivity: recentAttempts.map((a) => ({
        id: a.id,
        activityTitle: a.activity.title,
        lessonTitle: a.activity.lesson.title,
        type: a.activity.type,
        passed: a.passed,
        scorePercent: a.scorePercent,
        source: a.source,
        completedAtIso: a.completedAt.toISOString(),
      })),
      gradeTracks,
    };
  }

  async getStudentProgressReport(studentId: string): Promise<StudentProgressReportPayload> {
    const st = await this.prisma.studentProfile.findUniqueOrThrow({ where: { id: studentId } });
    const user = (await this.getUserProfile(st.userId))!;
    const [tracks, actAttempts, testAttempts, dailyAttempts, ledger, badges] = await Promise.all([
      this.getCurriculum(studentId),
      this.prisma.activityAttempt.findMany({
        where: { studentId },
        include: { activity: true },
        orderBy: { completedAt: "desc" },
      }),
      this.prisma.topicTestAttempt.findMany({
        where: { studentId },
        include: { topicTest: { include: { lesson: true } } },
        orderBy: { submittedAt: "desc" },
      }),
      this.prisma.dailyChallengeAttempt.findMany({
        where: { studentId },
        include: { dailyChallenge: true },
        orderBy: { submittedAt: "desc" },
      }),
      this.prisma.xpLedger.findMany({ where: { studentId }, orderBy: { createdAt: "desc" } }),
      this.getBadgesForStudent(studentId),
    ]);

    const chapterBreakdown: StudentProgressReportPayload["chapterBreakdown"] = [];
    let lessonsUnlocked = 0;
    let lessonsCompleted = 0;
    let totalLessonsInGrade = 0;
    const testScores: number[] = [];

    for (const track of tracks) {
      for (const lvl of track.levels) {
        for (const lesson of lvl.lessons) {
          if (lesson.unlocked) lessonsUnlocked++;
          if (lesson.bestTestScore !== null && lesson.bestTestScore !== undefined) {
            testScores.push(lesson.bestTestScore);
          }
          if (track.standardGrade === st.standardGrade) {
            totalLessonsInGrade++;
            if (lesson.topicTestPassed) lessonsCompleted++;
          }
          chapterBreakdown.push({
            lessonId: lesson.id,
            lessonTitle: lesson.title,
            standardGrade: track.standardGrade,
            unlocked: lesson.unlocked,
            topicTestPassed: lesson.topicTestPassed,
            bestTestScore: lesson.bestTestScore ?? null,
            activitiesCompleted: lesson.activities.filter((a) => a.completed).length,
            totalActivities: lesson.activities.length,
          });
        }
      }
    }

    const recentAttempts: NonNullable<StudentProgressReportPayload["recentAttempts"]> = [
      ...actAttempts.map((a) => ({
        id: a.id,
        title: a.activity.title,
        kind: "ACTIVITY" as const,
        passed: a.passed,
        scorePercent: a.scorePercent,
        source: a.source,
        completedAtIso: a.completedAt.toISOString(),
        syncedAtIso: a.source === "ANDROID_OFFLINE_SYNC" ? a.syncedAt.toISOString() : null,
      })),
      ...testAttempts.map((t) => ({
        id: t.id,
        title: t.topicTest.title || `Topic Test: ${t.topicTest.lesson.title}`,
        kind: "TOPIC_TEST" as const,
        passed: t.passed,
        scorePercent: t.scorePercent,
        source: "WEB_ONLINE",
        completedAtIso: t.submittedAt.toISOString(),
        syncedAtIso: null,
      })),
      ...dailyAttempts.map((d) => ({
        id: d.id,
        title: `Daily Challenge: ${d.dailyChallenge.title}`,
        kind: "DAILY_CHALLENGE" as const,
        passed: d.passed,
        scorePercent: d.scorePercent,
        source: d.source,
        completedAtIso: d.submittedAt.toISOString(),
        syncedAtIso: d.syncedAt ? d.syncedAt.toISOString() : null,
      })),
    ]
      .sort((a, b) => b.completedAtIso.localeCompare(a.completedAtIso))
      .slice(0, 25);

    return {
      student: user.studentProfile!,
      user,
      summary: {
        lessonsUnlocked,
        lessonsCompleted,
        totalLessonsInGrade,
        activitiesPassed: new Set(actAttempts.filter((a) => a.passed).map((a) => a.activityId)).size,
        onlineAttempts:
          actAttempts.filter((a) => a.source === "WEB_ONLINE").length +
          testAttempts.length +
          dailyAttempts.filter((d) => d.source === "WEB_ONLINE").length,
        offlineSyncedAttempts:
          actAttempts.filter((a) => a.source === "ANDROID_OFFLINE_SYNC").length +
          dailyAttempts.filter((d) => d.source === "ANDROID_OFFLINE_SYNC").length,
        averageQuizScore:
          testScores.length > 0
            ? Math.round(testScores.reduce((a, b) => a + b, 0) / testScores.length)
            : 0,
      },
      chapterBreakdown,
      xpLedger: ledger.map((x) => ({
        id: x.id,
        deltaXp: x.deltaXp,
        deltaCoins: x.deltaCoins,
        reason: x.reason,
        createdAtIso: x.createdAt.toISOString(),
      })),
      badges,
      dailyChallengeAttempts: dailyAttempts.map((d) => ({
        id: d.id,
        challengeId: d.dailyChallengeId,
        title: d.dailyChallenge.title,
        passed: d.passed,
        scorePercent: d.scorePercent,
        source: d.source,
        submittedCode: d.submittedCode ?? null,
        submittedAtIso: d.submittedAt.toISOString(),
        syncedAtIso: d.syncedAt ? d.syncedAt.toISOString() : null,
      })),
      recentAttempts,
    };
  }

  async getDailyChallenge(studentId: string): Promise<DailyChallengeDto | null> {
    const ch = await this.prisma.dailyChallenge.findFirst({ orderBy: { dateKey: "desc" } });
    if (!ch) return null;
    const attempt = await this.prisma.dailyChallengeAttempt.findUnique({
      where: { dailyChallengeId_studentId: { dailyChallengeId: ch.id, studentId } },
    });
    const payload = (ch.payloadJson ?? {}) as Record<string, unknown>;
    return {
      id: ch.id,
      dateKey: ch.dateKey,
      title: ch.title,
      prompt: ch.prompt,
      standardGrade: ch.standardGrade as StandardGrade,
      type: ch.type === "QUIZ" ? "QUIZ" : "C_CODING",
      options: payload.options as string[] | undefined,
      starterCode: payload.starterCode as string | undefined,
      expectedOutput: payload.expectedOutput as string | undefined,
      xpReward: ch.xpReward,
      coinReward: ch.coinReward,
      completedToday: Boolean(attempt?.passed),
    };
  }


  async submitDailyChallenge(studentId: string, input: DailyChallengeSubmit) {
    const ch = await this.prisma.dailyChallenge.findFirst({
      orderBy: { dateKey: "desc" },
    });

    if (!ch) {
      throw new Error("DAILY_CHALLENGE_NOT_FOUND");
    }

    const payload = (ch.payloadJson ?? {}) as Record<string, unknown>;

    const graded = await gradeDailyChallengeSubmission({
      type: ch.type === "QUIZ" ? "QUIZ" : "C_CODING",
      correctIndex:
        typeof payload.correctIndex === "number"
          ? payload.correctIndex
          : Number(payload.correctIndex ?? 0),
      expectedOutput:
        typeof payload.expectedOutput === "string"
          ? payload.expectedOutput
          : "",
      selectedIndex: input.selectedIndex,
      submittedCode: input.submittedCode,
    });

    const now = new Date();

    const existing = await this.prisma.dailyChallengeAttempt.findUnique({
      where: {
        dailyChallengeId_studentId: {
          dailyChallengeId: ch.id,
          studentId,
        },
      },
    });

    const preserveSuccessfulAttempt =
      existing?.passed === true && !graded.passed;

    const combinedPassed = Boolean(existing?.passed || graded.passed);

    const combinedScore = Math.max(
      existing?.scorePercent ?? 0,
      graded.scorePercent
    );

    await this.prisma.dailyChallengeAttempt.upsert({
      where: {
        dailyChallengeId_studentId: {
          dailyChallengeId: ch.id,
          studentId,
        },
      },
      update: {
        passed: combinedPassed,
        scorePercent: combinedScore,
        submittedCode: preserveSuccessfulAttempt
          ? existing!.submittedCode
          : input.submittedCode ?? existing?.submittedCode,
        selectedIndex: preserveSuccessfulAttempt
          ? existing!.selectedIndex
          : input.selectedIndex ?? existing?.selectedIndex,
        source: existing?.passed
          ? existing.source
          : "WEB_ONLINE",
        submittedAt: preserveSuccessfulAttempt
          ? existing!.submittedAt
          : now,
      },
      create: {
        dailyChallengeId: ch.id,
        studentId,
        passed: graded.passed,
        scorePercent: graded.scorePercent,
        submittedCode: input.submittedCode,
        selectedIndex: input.selectedIndex,
        source: "WEB_ONLINE",
        submittedAt: now,
      },
    });

    let xpEarned = 0;
    let coinsEarned = 0;

    if (graded.passed) {
      const xpRes = await this.awardXpAndCoins(
        studentId,
        ch.xpReward,
        ch.coinReward,
        "DAILY_CHALLENGE",
        ch.id
      );

      if (xpRes.awarded) {
        xpEarned = ch.xpReward;
        coinsEarned = ch.coinReward;
      }
    }

    const newlyEarnedBadges =
      await this.evaluateAndGrantBadges(studentId);

    const refreshed =
      await this.prisma.studentProfile.findUniqueOrThrow({
        where: { id: studentId },
      });

    return {
      passed: graded.passed,
      feedback: graded.feedback,
      xpEarned,
      coinsEarned,
      totalXp: refreshed.totalXp,
      coins: refreshed.coins,
      newlyEarnedBadges,
    };
  }
  async getLeaderboard(grade?: StandardGrade, classroomId?: string): Promise<LeaderboardEntry[]> {
    const students = await this.prisma.studentProfile.findMany({
      where: {
        ...(grade ? { standardGrade: grade } : {}),
        ...(classroomId ? { classroomId } : {}),
      },
      orderBy: [{ totalXp: "desc" }, { streakDays: "desc" }],
      include: {
        user: true,
        classroom: true,
        _count: { select: { badges: true } },
      },
    });

    return students.map((s, idx) => ({
      rank: idx + 1,
      studentId: s.id,
      fullName: s.user.fullName,
      username: s.user.username,
      avatarEmoji: s.avatarEmoji,
      standardGrade: s.standardGrade as StandardGrade,
      classroomName: s.classroom?.name ?? null,
      totalXp: s.totalXp,
      coins: s.coins,
      currentLevel: s.currentLevel,
      streakDays: s.streakDays,
      badgesCount: s._count.badges,
    }));
  }

  async pullSync(studentId: string, _sinceSeq: number): Promise<SyncPullResponse> {
    await this.ensureStarterUnlocks(studentId);
    const st = await this.prisma.studentProfile.findUniqueOrThrow({
      where: { id: studentId },
      include: { classroom: true },
    });
    const [curriculum, unlocks, passedActs, badges, dailyChallenge] = await Promise.all([
      this.getCurriculum(studentId),
      this.prisma.unlockEntitlement.findMany({ where: { studentId } }),
      this.prisma.activityAttempt.findMany({
        where: { studentId, passed: true },
        select: { activityId: true },
      }),
      this.getBadgesForStudent(studentId),
      this.getDailyChallenge(studentId),
    ]);

    const maxSeq = unlocks.reduce((m, u) => Math.max(m, u.syncSeq), 1);

    return {
      serverSeq: maxSeq,
      syncedAtIso: new Date().toISOString(),
      student: {
        id: st.id,
        userId: st.userId,
        standardGrade: st.standardGrade as StandardGrade,
        classroomId: st.classroomId,
        classroomName: st.classroom?.name ?? null,
        avatarEmoji: st.avatarEmoji,
        totalXp: st.totalXp,
        coins: st.coins,
        currentLevel: st.currentLevel,
        streakDays: st.streakDays,
        lastSyncedAt: st.lastSyncedAt?.toISOString() ?? null,
      },
      unlockedLessonIds: unlocks.map((u) => u.lessonId),
      completedActivityIds: Array.from(new Set(passedActs.map((a) => a.activityId))),
      earnedBadges: badges.filter((b) => b.earned),
      curriculum,
      dailyChallenge,
    };
  }

  async pushSync(
    studentId: string,
    deviceId: string,
    events: SyncOutboxEvent[]
  ): Promise<SyncPushResponse> {
    const results: SyncPushEventResult[] = [];
    const sortedEvents = [...events].sort(
      (a, b) => new Date(a.completedAtIso).getTime() - new Date(b.completedAtIso).getTime()
    );

    const existingUnlocks = await this.prisma.unlockEntitlement.findMany({
      where: { studentId },
      select: { lessonId: true },
    });
    const unlockedSet = new Set(existingUnlocks.map((u) => u.lessonId));

    const firstLessonsPerTrack = await this.prisma.gradeTrack.findMany({
      include: {
        levels: {
          orderBy: { orderIndex: "asc" },
          take: 1,
          include: {
            lessons: { orderBy: { orderIndex: "asc" }, take: 1, select: { id: true } },
          },
        },
      },
    });
    for (const track of firstLessonsPerTrack) {
      const firstLesson = track.levels[0]?.lessons[0];
      if (firstLesson) unlockedSet.add(firstLesson.id);
    }

    for (const ev of sortedEvents) {
      const existingSync = await this.prisma.offlineSyncRecord.findUnique({
        where: { studentId_clientEventId: { studentId, clientEventId: ev.clientEventId } },
      });
      const existingAct = await this.prisma.activityAttempt.findUnique({
        where: { studentId_clientEventId: { studentId, clientEventId: ev.clientEventId } },
      });
      if (existingSync || existingAct) {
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
        const ch = await this.prisma.dailyChallenge.findUnique({
          where: { id: ev.activityId },
        });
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

        const payload = (ch.payloadJson ?? {}) as Record<string, unknown>;
        const selectedIndex =
          ev.selectedIndex ??
          (typeof ev.answersJson?.selectedIndex === "number"
            ? ev.answersJson.selectedIndex
            : undefined);

        const graded = await gradeDailyChallengeSubmission({
          type: ch.type === "QUIZ" ? "QUIZ" : "C_CODING",
          correctIndex:
            typeof payload.correctIndex === "number" ? payload.correctIndex : Number(payload.correctIndex ?? 0),
          expectedOutput: typeof payload.expectedOutput === "string" ? payload.expectedOutput : "",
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

        const existingDaily = await this.prisma.dailyChallengeAttempt.findUnique({
          where: {
            dailyChallengeId_studentId: {
              dailyChallengeId: ch.id,
              studentId,
            },
          },
        });

        const combinedPassed = Boolean(
          existingDaily?.passed || graded.passed
        );

        const combinedScore = Math.max(
          existingDaily?.scorePercent ?? 0,
          graded.scorePercent
        );

        const preserveSuccessfulDaily =
          existingDaily?.passed === true && !graded.passed;

        await this.prisma.dailyChallengeAttempt.upsert({
          where: {
            dailyChallengeId_studentId: {
              dailyChallengeId: ch.id,
              studentId,
            },
          },
          update: {
            passed: combinedPassed,
            scorePercent: combinedScore,

            submittedCode: preserveSuccessfulDaily
              ? existingDaily!.submittedCode
              : ev.submittedCode ?? existingDaily?.submittedCode,

            selectedIndex: preserveSuccessfulDaily
              ? existingDaily!.selectedIndex
              : selectedIndex ?? existingDaily?.selectedIndex,

            source: preserveSuccessfulDaily
              ? existingDaily!.source
              : "ANDROID_OFFLINE_SYNC",

            clientEventId: ev.clientEventId,

            submittedAt: preserveSuccessfulDaily
              ? existingDaily!.submittedAt
              : completedAt,

            syncedAt,
          },
          create: {
            dailyChallengeId: ch.id,
            studentId,
            passed: graded.passed,
            scorePercent: graded.scorePercent,
            submittedCode: ev.submittedCode,
            selectedIndex,
            source: "ANDROID_OFFLINE_SYNC",
            clientEventId: ev.clientEventId,
            submittedAt: completedAt,
            syncedAt,
          },
        });
        let xpAwarded = 0;
        let coinsAwarded = 0;
        if (graded.passed) {
          const xpRes = await this.awardXpAndCoins(
            studentId,
            ch.xpReward,
            ch.coinReward,
            "DAILY_CHALLENGE",
            ch.id
          );
          if (xpRes.awarded) {
            xpAwarded = ch.xpReward;
            coinsAwarded = ch.coinReward;
          }
        }

        await this.prisma.offlineSyncRecord.upsert({
          where: { studentId_clientEventId: { studentId, clientEventId: ev.clientEventId } },
          update: {},
          create: {
            studentId,
            deviceId,
            clientEventId: ev.clientEventId,
            status: "ACKED",
            xpAwarded,
            coinsAwarded,
            syncedAt,
          },
        });

        results.push({
          clientEventId: ev.clientEventId,
          status: "ACKED",
          xpAwarded,
          coinsAwarded,
          message: graded.feedback,
        });
        continue;
      }

      const activity = await this.prisma.activity.findUnique({ where: { id: ev.activityId } });
      const lesson = await this.prisma.lesson.findUnique({
        where: { id: ev.lessonId },
        include: { topicTest: true, level: true },
      });
      const isTopicTest = Boolean(lesson?.topicTest && lesson.topicTest.id === ev.activityId);
      if (!lesson || (!activity && !isTopicTest)) {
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

      if (isTopicTest && lesson.topicTest) {
        const parsedAnswers: Record<string, number> = {};
        if (ev.answersJson) {
          for (const [k, v] of Object.entries(ev.answersJson)) {
            if (typeof v === "number") parsedAnswers[k] = v;
          }
        }
        const questions = (lesson.topicTest.questions ?? []) as unknown as TopicTestQuestion[];
        const correctCount = questions.filter(
          (q) => (parsedAnswers[q.id] ?? null) === q.correctIndex
        ).length;
        const serverScorePercent =
          questions.length > 0 ? Math.round((correctCount / questions.length) * 100) : 0;
        const serverPassed = serverScorePercent >= lesson.topicTest.passPercent;

        if (ev.passed && !serverPassed) {
          results.push({
            clientEventId: ev.clientEventId,
            status: "REJECTED_INVALID",
            xpAwarded: 0,
            coinsAwarded: 0,
            message: `Topic test scored ${serverScorePercent}% on backend (needs ${lesson.topicTest.passPercent}%).`,
          });
          continue;
        }

        const attempt = await this.prisma.topicTestAttempt.create({
          data: {
            studentId,
            topicTestId: lesson.topicTest.id,
            answers: parsedAnswers as Prisma.InputJsonValue,
            scorePercent: serverScorePercent,
            passed: serverPassed,
            submittedAt: completedAt,
          },
        });
        if (serverPassed) {
          unlockedSet.add(lesson.id);
          const sameTrackLessons = await this.prisma.lesson.findMany({
            where: { level: { gradeTrackId: lesson.level.gradeTrackId } },
            orderBy: [{ level: { orderIndex: "asc" } }, { orderIndex: "asc" }],
          });
          const idx = sameTrackLessons.findIndex((l) => l.id === lesson.id);
          const nextLesson = idx >= 0 ? sameTrackLessons[idx + 1] : undefined;
          if (nextLesson) unlockedSet.add(nextLesson.id);
          for (const l of [lesson, ...(nextLesson ? [nextLesson] : [])]) {
            await this.prisma.unlockEntitlement.upsert({
              where: { studentId_lessonId: { studentId, lessonId: l.id } },
              update: {},
              create: {
                studentId,
                lessonId: l.id,
                sourceAttemptId: attempt.id,
                syncSeq: l.syncSeq,
              },
            });
          }
          const xpRes = await this.awardXpAndCoins(
            studentId,
            lesson.xpReward,
            lesson.coinReward,
            "TOPIC_TEST_PASS",
            lesson.id
          );
          if (xpRes.awarded) {
            xpAwarded = lesson.xpReward;
            coinsAwarded = lesson.coinReward;
          }
        }
      } else if (activity) {
        const graded = await gradeActivitySubmission({
          type: activity.type,
          payloadJson: (activity.payloadJson ?? {}) as Record<string, unknown>,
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

        await this.prisma.activityAttempt.create({
          data: {
            studentId,
            activityId: ev.activityId,
            clientEventId: ev.clientEventId,
            deviceId,
            source: "ANDROID_OFFLINE_SYNC",
            passed: graded.passed,
            scorePercent: graded.scorePercent,
            durationSeconds: ev.durationSeconds,
            submittedCode: ev.submittedCode,
            answersJson: ev.answersJson as Prisma.InputJsonValue | undefined,
            completedAt,
            syncedAt,
          },
        });

        if (graded.passed) {
          const xpRes = await this.awardXpAndCoins(
            studentId,
            activity.xpReward,
            activity.coinReward,
            "ACTIVITY_PASS",
            ev.activityId
          );
          if (xpRes.awarded) {
            xpAwarded = activity.xpReward;
            coinsAwarded = activity.coinReward;
          }
        }
      }

      await this.prisma.offlineSyncRecord.upsert({
        where: { studentId_clientEventId: { studentId, clientEventId: ev.clientEventId } },
        update: {},
        create: {
          studentId,
          deviceId,
          clientEventId: ev.clientEventId,
          status: "ACKED",
          xpAwarded,
          coinsAwarded,
          syncedAt,
        },
      });

      results.push({
        clientEventId: ev.clientEventId,
        status: "ACKED",
        xpAwarded,
        coinsAwarded,
      });
    }

    const now = new Date();
    const st = await this.prisma.studentProfile.findUniqueOrThrow({ where: { id: studentId } });
    const nextStreak = computeNextStreak(st.streakDays, st.lastActiveAt, now);
    await this.prisma.studentProfile.update({
      where: { id: studentId },
      data: { lastSyncedAt: now, lastActiveAt: now, streakDays: nextStreak.streakDays },
    });

    const newlyEarnedBadges = await this.evaluateAndGrantBadges(studentId);
    const refreshed = await this.prisma.studentProfile.findUniqueOrThrow({ where: { id: studentId } });

    return {
      deviceId,
      processedAtIso: now.toISOString(),
      results,
      totalXp: refreshed.totalXp,
      coins: refreshed.coins,
      currentLevel: refreshed.currentLevel,
      streakDays: refreshed.streakDays,
      newlyEarnedBadges,
    };
  }

  async getTeacherOverview(teacherUserId: string): Promise<TeacherOverviewPayload> {
    const [classes, students, assignments, actAttempts, testAttempts, dailyAttempts] = await Promise.all([
      this.getTeacherClasses(teacherUserId),
      this.getTeacherStudents(teacherUserId),
      this.getTeacherAssignments(teacherUserId),
      this.prisma.activityAttempt.findMany({
        where: { student: { classroom: { teacherId: teacherUserId } } },
        orderBy: { completedAt: "desc" },
        take: 40,
        include: {
          student: { include: { user: true, classroom: true } },
          activity: true,
        },
      }),
      this.prisma.topicTestAttempt.findMany({
        where: { student: { classroom: { teacherId: teacherUserId } } },
        orderBy: { submittedAt: "desc" },
        take: 25,
        include: {
          student: { include: { user: true, classroom: true } },
          topicTest: { include: { lesson: true } },
        },
      }),
      this.prisma.dailyChallengeAttempt.findMany({
        where: { student: { classroom: { teacherId: teacherUserId } } },
        orderBy: { submittedAt: "desc" },
        take: 25,
        include: {
          student: { include: { user: true, classroom: true } },
          dailyChallenge: true,
        },
      }),
    ]);

    const unifiedActivity: NonNullable<TeacherOverviewPayload["recentActivity"]> = [
      ...actAttempts.map((a) => ({
        id: a.id,
        studentId: a.studentId,
        studentName: a.student.user.fullName,
        username: a.student.user.username,
        classroomName: a.student.classroom?.name ?? null,
        title: a.activity.title,
        kind: "ACTIVITY" as const,
        source: a.source,
        passed: a.passed,
        scorePercent: a.scorePercent,
        completedAtIso: a.completedAt.toISOString(),
        syncedAtIso: a.source === "ANDROID_OFFLINE_SYNC" ? a.syncedAt.toISOString() : null,
      })),
      ...testAttempts.map((t) => ({
        id: t.id,
        studentId: t.studentId,
        studentName: t.student.user.fullName,
        username: t.student.user.username,
        classroomName: t.student.classroom?.name ?? null,
        title: t.topicTest.title || `Topic Test: ${t.topicTest.lesson.title}`,
        kind: "TOPIC_TEST" as const,
        source: "WEB_ONLINE",
        passed: t.passed,
        scorePercent: t.scorePercent,
        completedAtIso: t.submittedAt.toISOString(),
        syncedAtIso: null,
      })),
      ...dailyAttempts.map((d) => ({
        id: d.id,
        studentId: d.studentId,
        studentName: d.student.user.fullName,
        username: d.student.user.username,
        classroomName: d.student.classroom?.name ?? null,
        title: `Daily Challenge: ${d.dailyChallenge.title}`,
        kind: "DAILY_CHALLENGE" as const,
        source: d.source,
        passed: d.passed,
        scorePercent: d.scorePercent,
        completedAtIso: d.submittedAt.toISOString(),
        syncedAtIso: d.syncedAt ? d.syncedAt.toISOString() : null,
      })),
    ];

    const offlineItems = unifiedActivity
      .filter((item) => item.source === "ANDROID_OFFLINE_SYNC" && item.syncedAtIso !== null)
      .sort((a, b) => (b.syncedAtIso ?? "").localeCompare(a.syncedAtIso ?? ""));
    const onlineItems = unifiedActivity.filter((item) => item.source === "WEB_ONLINE");

    return {
      stats: {
        totalClasses: classes.length,
        totalStudents: students.length,
        activeAssignments: assignments.length,
        offlineSyncedSessions: offlineItems.length,
        onlineSessions: onlineItems.length,
        dailyChallengeAttemptsCount: dailyAttempts.length,
        averageXp:
          students.length > 0
            ? Math.round(students.reduce((a, s) => a + s.totalXp, 0) / students.length)
            : 0,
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
    const classes = await this.prisma.classroom.findMany({
      where: { teacherId: teacherUserId },
      include: { _count: { select: { students: true, assignments: true } } },
    });
    return classes.map((c) => ({
      id: c.id,
      name: c.name,
      joinCode: c.joinCode,
      standardGrade: c.standardGrade,
      studentCount: c._count.students,
      assignmentCount: c._count.assignments,
    }));
  }

  async createClassroom(teacherUserId: string, input: CreateClassroom) {
    const joinCode = `CLQ-${input.standardGrade}${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
    const c = await this.prisma.classroom.create({
      data: {
        name: input.name,
        standardGrade: input.standardGrade,
        joinCode,
        teacherId: teacherUserId,
      },
    });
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
    const classroom = await this.prisma.classroom.findUnique({ where: { id: classroomId } });
    if (!classroom) throw new Error("CLASSROOM_NOT_FOUND");
    if (classroom.teacherId !== teacherUserId) throw new Error("FORBIDDEN");

    const q = studentIdentifier.trim();
    const student = await this.prisma.studentProfile.findFirst({
      where: {
        OR: [
          { id: q },
          { user: { username: { equals: q, mode: "insensitive" } } },
          { user: { email: { equals: q, mode: "insensitive" } } },
        ],
      },
      include: { user: true, classroom: true },
    });
    if (!student) throw new Error("STUDENT_NOT_FOUND");
    if (student.classroom && student.classroom.teacherId !== teacherUserId) {
      throw new Error("FORBIDDEN");
    }
    await this.prisma.studentProfile.update({
      where: { id: student.id },
      data: { classroomId: classroom.id },
    });
    return { enrolled: true, studentName: student.user.fullName };
  }

  async getTeacherStudents(teacherUserId: string) {
    const students = await this.prisma.studentProfile.findMany({
      where: { classroom: { teacherId: teacherUserId } },
      include: {
        user: true,
        classroom: true,
        topicTestAttempts: { where: { passed: true }, select: { topicTestId: true } },
      },
    });
    return students.map((s) => ({
      studentId: s.id,
      userId: s.userId,
      fullName: s.user.fullName,
      username: s.user.username,
      avatarEmoji: s.avatarEmoji,
      standardGrade: s.standardGrade,
      classroomName: s.classroom?.name ?? null,
      totalXp: s.totalXp,
      coins: s.coins,
      currentLevel: s.currentLevel,
      streakDays: s.streakDays,
      lastSyncedAt: s.lastSyncedAt?.toISOString() ?? null,
      lessonsCompleted: new Set(s.topicTestAttempts.map((t) => t.topicTestId)).size,
    }));
  }

  async getTeacherStudentProgress(
    studentId: string,
    teacherUserId?: string,
    teacherRole?: string
  ): Promise<TeacherStudentProgressPayload | null> {
    const st = await this.prisma.studentProfile.findUnique({
      where: { id: studentId },
      include: { classroom: true },
    });
    if (!st) return null;
    if (teacherUserId && teacherRole !== "ADMIN") {
      if (!st.classroom || st.classroom.teacherId !== teacherUserId) {
        throw new Error("FORBIDDEN");
      }
    }
    const [report, submissions] = await Promise.all([
      this.getStudentProgressReport(studentId),
      this.prisma.codingSubmission.findMany({
        where: { studentId },
        orderBy: { submittedAt: "desc" },
        include: { activity: true },
      }),
    ]);
    return {
      student: report.user,
      report,
      codingSubmissions: submissions.map((s) => ({
        id: s.id,
        activityTitle: s.activity.title,
        sourceCode: s.sourceCode,
        passed: s.passed,
        stdout: s.stdout,
        source: s.source,
        submittedAtIso: s.submittedAt.toISOString(),
      })),
    };
  }

  async getTeacherAssignments(teacherUserId: string) {
    const assignments = await this.prisma.assignment.findMany({
      where: {
        OR: [{ teacherId: teacherUserId }, { classroom: { teacherId: teacherUserId } }],
      },
      orderBy: { createdAt: "desc" },
      include: {
        classroom: { include: { _count: { select: { students: true } } } },
        lesson: true,
        submissions: { where: { completed: true } },
      },
    });
    return assignments.map((a) => ({
      id: a.id,
      title: a.title,
      instructions: a.instructions,
      classroomId: a.classroomId,
      classroomName: a.classroom.name,
      lessonId: a.lessonId,
      lessonTitle: a.lesson.title,
      dueDateIso: a.dueDate.toISOString(),
      bonusXp: a.bonusXp,
      completedCount: a.submissions.length,
      totalStudents: a.classroom._count.students,
    }));
  }

  async createAssignment(teacherUserId: string, input: CreateAssignment) {
    const classroom = await this.prisma.classroom.findUnique({ where: { id: input.classroomId } });
    if (!classroom) throw new Error("CLASSROOM_NOT_FOUND");
    if (classroom.teacherId !== teacherUserId) throw new Error("FORBIDDEN");
    const created = await this.prisma.assignment.create({
      data: {
        classroomId: input.classroomId,
        lessonId: input.lessonId,
        teacherId: teacherUserId,
        title: input.title,
        instructions: input.instructions,
        dueDate: new Date(input.dueDateIso),
        bonusXp: input.bonusXp,
      },
    });
    return { id: created.id, title: created.title };
  }

  async createOrUpdateQuiz(input: CreateQuiz): Promise<TopicTestDto> {
    const saved = await this.prisma.topicTest.upsert({
      where: { lessonId: input.lessonId },
      update: {
        title: input.title,
        passPercent: input.passPercent,
        questions: input.questions as Prisma.InputJsonValue,
      },
      create: {
        lessonId: input.lessonId,
        title: input.title,
        passPercent: input.passPercent,
        questions: input.questions as Prisma.InputJsonValue,
      },
    });
    return {
      id: saved.id,
      lessonId: saved.lessonId,
      title: saved.title,
      passPercent: saved.passPercent,
      questions: input.questions,
    };
  }

  async createLesson(input: CreateLesson): Promise<LessonDto> {
    const count = await this.prisma.lesson.count({ where: { levelId: input.levelId } });
    const created = await this.prisma.lesson.create({
      data: {
        levelId: input.levelId,
        orderIndex: count + 1,
        title: input.title,
        summary: input.summary,
        difficulty: input.difficulty,
        estimatedMinutes: input.estimatedMinutes,
        notesMarkdown: input.notesMarkdown,
        examplesJson: input.examples as unknown as Prisma.InputJsonValue,
        keyTakeawaysJson: input.keyTakeaways as unknown as Prisma.InputJsonValue,
        xpReward: input.xpReward,
        coinReward: input.coinReward,
        syncSeq: count + 100,
      },
    });
    return (await this.getLessonDetail(created.id, null))!;
  }

  async updateLesson(lessonId: string, input: UpdateLesson): Promise<LessonDto> {
    await this.prisma.lesson.update({
      where: { id: lessonId },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.summary !== undefined ? { summary: input.summary } : {}),
        ...(input.notesMarkdown !== undefined ? { notesMarkdown: input.notesMarkdown } : {}),
        ...(input.difficulty !== undefined ? { difficulty: input.difficulty } : {}),
        ...(input.estimatedMinutes !== undefined ? { estimatedMinutes: input.estimatedMinutes } : {}),
        ...(input.xpReward !== undefined ? { xpReward: input.xpReward } : {}),
        ...(input.coinReward !== undefined ? { coinReward: input.coinReward } : {}),
        ...(input.examples !== undefined
          ? { examplesJson: input.examples as unknown as Prisma.InputJsonValue }
          : {}),
        ...(input.keyTakeaways !== undefined
          ? { keyTakeawaysJson: input.keyTakeaways as unknown as Prisma.InputJsonValue }
          : {}),
      },
    });
    return (await this.getLessonDetail(lessonId, null))!;
  }
}
