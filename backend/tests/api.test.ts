import { describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import { InMemoryAppRepository } from "../src/db/inMemoryDb.js";

describe("C-Learn Quest Full Backend API", () => {
  it("supports student registration, login, class selection, and profile retrieval", async () => {
    const app = buildApp({ repository: new InMemoryAppRepository() });

    const regRes = await app.inject({
      method: "POST",
      url: "/api/v1/auth/register",
      payload: {
        email: "neha@school.edu",
        username: "neha_c",
        password: "password123",
        fullName: "Neha Gupta",
        role: "STUDENT",
        standardGrade: 7,
      },
    });
    expect(regRes.statusCode).toBe(201);
    const regBody = regRes.json();
    expect(regBody.user.studentProfile.standardGrade).toBe(7);
    expect(regBody.accessToken).toBeTruthy();

    const patchRes = await app.inject({
      method: "PATCH",
      url: "/api/v1/student/profile",
      headers: { authorization: `Bearer ${regBody.accessToken}` },
      payload: { standardGrade: 8, avatarEmoji: "🚀" },
    });
    expect(patchRes.statusCode).toBe(200);
    expect(patchRes.json().user.studentProfile.standardGrade).toBe(8);
    expect(patchRes.json().user.studentProfile.avatarEmoji).toBe("🚀");

    await app.close();
  });

  it("grades topic tests, unlocks next lesson, awards XP/coins/badges, and prevents duplicate XP", async () => {
    const app = buildApp({ repository: new InMemoryAppRepository() });

    const loginRes = await app.inject({
      method: "POST",
      url: "/api/v1/auth/login",
      payload: { identifier: "maya", password: "student123" },
    });
    expect(loginRes.statusCode).toBe(200);
    const { accessToken, user } = loginRes.json();
    const initialXp = user.studentProfile.totalXp;

    // Maya takes Class 5 Lesson 2 Topic Test (100% pass)
    const testRes = await app.inject({
      method: "POST",
      url: "/api/v1/assessments/std5-l2/submit",
      headers: { authorization: `Bearer ${accessToken}` },
      payload: {
        answers: {
          "q-5-2-1": 0,
          "q-5-2-2": 0,
          "q-5-2-3": 1,
        },
      },
    });
    expect(testRes.statusCode).toBe(200);
    const testBody = testRes.json();
    expect(testBody.passed).toBe(true);
    expect(testBody.scorePercent).toBe(100);
    expect(testBody.unlockedLessonIds).toContain("std5-l3");
    expect(testBody.xpEarned).toBeGreaterThan(0);
    expect(testBody.newlyEarnedBadges.some((b: { code: string }) => b.code === "QUIZ_WHIZ")).toBe(
      true
    );

    // Retake same test: XP should not be double-awarded
    const retryRes = await app.inject({
      method: "POST",
      url: "/api/v1/assessments/std5-l2/submit",
      headers: { authorization: `Bearer ${accessToken}` },
      payload: {
        answers: {
          "q-5-2-1": 0,
          "q-5-2-2": 0,
          "q-5-2-3": 1,
        },
      },
    });
    expect(retryRes.statusCode).toBe(200);
    expect(retryRes.json().xpEarned).toBe(0);
    expect(retryRes.json().totalXp).toBeGreaterThan(initialXp);

    await app.close();
  });

  it("compiles and runs real C code via gcc and grades C coding activities", { timeout: 30000 }, async () => {
    const app = buildApp({ repository: new InMemoryAppRepository() });

    const loginRes = await app.inject({
      method: "POST",
      url: "/api/v1/auth/login",
      payload: { identifier: "aarav", password: "student123" },
    });
    const { accessToken } = loginRes.json();

    const runRes = await app.inject({
      method: "POST",
      url: "/api/v1/code/run",
      headers: { authorization: `Bearer ${accessToken}` },
      payload: {
        code: '#include <stdio.h>\nint main() { printf("Coins: 120\\n"); return 0; }',
        activityId: "act-std6-l1-code",
      },
    });
    expect(runRes.statusCode).toBe(200);
    const runBody = runRes.json();
    expect(runBody.compiled).toBe(true);
    expect(runBody.stdout.trim()).toBe("Coins: 120");
    expect(runBody.testCaseResults?.[0].passed).toBe(true);

    // Blocks unsafe system() calls
    const unsafeRes = await app.inject({
      method: "POST",
      url: "/api/v1/code/run",
      headers: { authorization: `Bearer ${accessToken}` },
      payload: {
        code: '#include <stdlib.h>\nint main() { system("dir"); return 0; }',
      },
    });
    expect(unsafeRes.statusCode).toBe(200);
    expect(unsafeRes.json().compiled).toBe(false);

    // Submit C coding activity
    const submitRes = await app.inject({
      method: "POST",
      url: "/api/v1/activities/act-std6-l1-code/submit",
      headers: { authorization: `Bearer ${accessToken}` },
      payload: {
        submittedCode: '#include <stdio.h>\nint main() { int coins = 120; printf("Coins: %d\\n", coins); return 0; }',
        durationSeconds: 30,
      },
    });
    expect(submitRes.statusCode).toBe(200);
    expect(submitRes.json().passed).toBe(true);
    expect(submitRes.json().xpEarned).toBe(45);

    await app.close();
  });

  it("synchronizes offline tablet attempts idempotently without duplicate records", async () => {
    const app = buildApp({ repository: new InMemoryAppRepository() });

    const loginRes = await app.inject({
      method: "POST",
      url: "/api/v1/auth/login",
      payload: { identifier: "aarav", password: "student123" },
    });
    const { accessToken } = loginRes.json();
    const eventId = "550e8400-e29b-41d4-a716-446655440099";

    const push1 = await app.inject({
      method: "POST",
      url: "/api/v1/sync/push",
      headers: { authorization: `Bearer ${accessToken}` },
      payload: {
        deviceId: "android-tablet-01",
        events: [
          {
            clientEventId: eventId,
            lessonId: "std6-l1",
            activityId: "act-std6-l1-quiz",
            activityType: "QUIZ",
            answersJson: { selectedIndex: 1 },
            passed: true,
            scorePercent: 100,
            durationSeconds: 22,
            completedAtIso: "2026-12-01T07:00:00.000Z",
          },
        ],
      },
    });
    expect(push1.statusCode).toBe(200);
    expect(push1.json().results[0].status).toBe("ACKED");
    expect(push1.json().results[0].xpAwarded).toBe(25);
    const xpAfterPush1 = push1.json().totalXp;

    // Re-push same clientEventId -> DUPLICATE_IGNORED and 0 extra XP
    const push2 = await app.inject({
      method: "POST",
      url: "/api/v1/sync/push",
      headers: { authorization: `Bearer ${accessToken}` },
      payload: {
        deviceId: "android-tablet-01",
        events: [
          {
            clientEventId: eventId,
            lessonId: "std6-l1",
            activityId: "act-std6-l1-quiz",
            activityType: "QUIZ",
            answersJson: { selectedIndex: 1 },
            passed: true,
            scorePercent: 100,
            durationSeconds: 22,
            completedAtIso: "2026-12-01T07:00:00.000Z",
          },
        ],
      },
    });
    expect(push2.statusCode).toBe(200);
    expect(push2.json().results[0].status).toBe("DUPLICATE_IGNORED");
    expect(push2.json().totalXp).toBe(xpAfterPush1);

    const pullRes = await app.inject({
      method: "GET",
      url: "/api/v1/sync/pull?since_seq=0",
      headers: { authorization: `Bearer ${accessToken}` },
    });
    expect(pullRes.statusCode).toBe(200);
    expect(pullRes.json().completedActivityIds).toContain("act-std6-l1-quiz");

    // Push an offline Topic Test completion and verify unlock + XP + deduplication
    const topicTestEventId = "550e8400-e29b-41d4-a716-446655440123";
    const topicPush = await app.inject({
      method: "POST",
      url: "/api/v1/sync/push",
      headers: { authorization: `Bearer ${accessToken}` },
      payload: {
        deviceId: "android-tablet-01",
        events: [
          {
            clientEventId: topicTestEventId,
            lessonId: "std6-l2",
            activityId: "test-std6-l2",
            activityType: "QUIZ",
            answersJson: { "q-6-2-1": 1, "q-6-2-2": 1, "q-6-2-3": 2 },
            passed: true,
            scorePercent: 100,
            durationSeconds: 30,
            completedAtIso: "2026-12-01T07:10:00.000Z",
          },
        ],
      },
    });
    expect(topicPush.statusCode).toBe(200);
    expect(topicPush.json().results[0].status).toBe("ACKED");
    expect(topicPush.json().results[0].xpAwarded).toBe(65);

    const pullAfterTopic = await app.inject({
      method: "GET",
      url: "/api/v1/sync/pull?since_seq=0",
      headers: { authorization: `Bearer ${accessToken}` },
    });
    expect(pullAfterTopic.statusCode).toBe(200);
    expect(pullAfterTopic.json().unlockedLessonIds).toContain("std6-l3");

    await app.close();
  });

  it("supports teacher class creation, student progress inspection, assignments, and quiz creation", async () => {
    const app = buildApp({ repository: new InMemoryAppRepository() });

    const loginRes = await app.inject({
      method: "POST",
      url: "/api/v1/auth/login",
      payload: { identifier: "sharma", password: "teacher123" },
    });
    expect(loginRes.statusCode).toBe(200);
    const { accessToken } = loginRes.json();

    const overviewRes = await app.inject({
      method: "GET",
      url: "/api/v1/teacher/overview",
      headers: { authorization: `Bearer ${accessToken}` },
    });
    expect(overviewRes.statusCode).toBe(200);
    expect(overviewRes.json().stats.totalStudents).toBeGreaterThanOrEqual(3);

    const createClassRes = await app.inject({
      method: "POST",
      url: "/api/v1/teacher/classes",
      headers: { authorization: `Bearer ${accessToken}` },
      payload: { name: "Class 9B — Pointer Pros", standardGrade: 9 },
    });
    expect(createClassRes.statusCode).toBe(201);
    const classId = createClassRes.json().classroom.id;

    const assignRes = await app.inject({
      method: "POST",
      url: "/api/v1/teacher/assignments",
      headers: { authorization: `Bearer ${accessToken}` },
      payload: {
        classroomId: classId,
        lessonId: "std9-l1",
        title: "Functions Practice",
        instructions: "Complete maxOfTwo in C",
        dueDateIso: "2026-12-15T18:00:00.000Z",
        bonusXp: 60,
      },
    });
    expect(assignRes.statusCode).toBe(201);

    const studentReportRes = await app.inject({
      method: "GET",
      url: "/api/v1/teacher/students/student-aarav/progress",
      headers: { authorization: `Bearer ${accessToken}` },
    });
    expect(studentReportRes.statusCode).toBe(200);
    expect(studentReportRes.json().student.username).toBe("aarav");

    // Verify 404 for unknown classroom assignment
    const badAssignRes = await app.inject({
      method: "POST",
      url: "/api/v1/teacher/assignments",
      headers: { authorization: `Bearer ${accessToken}` },
      payload: {
        classroomId: "nonexistent-class",
        lessonId: "std9-l1",
        title: "Invalid",
        instructions: "Should return 404",
        dueDateIso: "2026-12-15T18:00:00.000Z",
        bonusXp: 20,
      },
    });
    expect(badAssignRes.statusCode).toBe(404);

    // Verify curriculum, lesson detail, and leaderboard endpoints
    const currRes = await app.inject({ method: "GET", url: "/api/v1/curriculum" });
    expect(currRes.statusCode).toBe(200);
    expect(currRes.json().tracks.length).toBe(6);

    const lbRes = await app.inject({
      method: "GET",
      url: "/api/v1/leaderboard",
      headers: { authorization: `Bearer ${accessToken}` },
    });
    expect(lbRes.statusCode).toBe(200);
    expect(lbRes.json().entries.length).toBeGreaterThanOrEqual(3);

    // Verify unauthenticated access to protected route returns 401
    const unauthRes = await app.inject({ method: "GET", url: "/api/v1/student/dashboard" });
    expect(unauthRes.statusCode).toBe(401);

    await app.close();
  });

  it("validates offline daily challenge & locked lessons on sync and surfaces them on teacher dashboard", async () => {
    const repo = new InMemoryAppRepository({
      extraDailyChallenges: [
        {
          id: "daily-quiz-sync-test",
          dateKey: "2026-12-06",
          title: "C Output Quiz Quest",
          prompt: "Which format specifier prints an integer in C?",
          standardGrade: 6,
          type: "QUIZ",
          options: ["%s", "%d", "%c"],
          correctIndex: 1,
          xpReward: 55,
          coinReward: 25,
        },
      ],
    });
    const app = buildApp({ repository: repo });

    const mayaLogin = await app.inject({
      method: "POST",
      url: "/api/v1/auth/login",
      payload: { identifier: "maya", password: "student123" },
    });
    expect(mayaLogin.statusCode).toBe(200);
    const { accessToken: mayaToken } = mayaLogin.json();

    const initialPull = await app.inject({
      method: "GET",
      url: "/api/v1/sync/pull?since_seq=0",
      headers: { authorization: `Bearer ${mayaToken}` },
    });
    expect(initialPull.statusCode).toBe(200);
    expect(initialPull.json().dailyChallenge).toBeTruthy();
    const initialXp = initialPull.json().student.totalXp;

    // 1. Tampered daily challenge (wrong choice index, client claims passed: true) -> REJECTED_INVALID & 0 XP
    const tamperedPush = await app.inject({
      method: "POST",
      url: "/api/v1/sync/push",
      headers: { authorization: `Bearer ${mayaToken}` },
      payload: {
        deviceId: "android-phone-maya",
        events: [
          {
            clientEventId: "550e8400-e29b-41d4-a716-446655440201",
            lessonId: "daily-challenge",
            activityId: "daily-quiz-sync-test",
            activityType: "DAILY_CHALLENGE",
            selectedIndex: 0,
            answersJson: { selectedIndex: 0 },
            passed: true,
            scorePercent: 100,
            durationSeconds: 18,
            completedAtIso: "2026-12-06T06:00:00.000Z",
          },
        ],
      },
    });
    expect(tamperedPush.statusCode).toBe(200);
    expect(tamperedPush.json().results[0].status).toBe("REJECTED_INVALID");
    expect(tamperedPush.json().results[0].xpAwarded).toBe(0);
    expect(tamperedPush.json().totalXp).toBe(initialXp);

    // 2. Locked lesson std5-l3 push -> REJECTED_LOCKED & does not unlock std5-l3
    const lockedPush = await app.inject({
      method: "POST",
      url: "/api/v1/sync/push",
      headers: { authorization: `Bearer ${mayaToken}` },
      payload: {
        deviceId: "android-phone-maya",
        events: [
          {
            clientEventId: "550e8400-e29b-41d4-a716-446655440202",
            lessonId: "std5-l3",
            activityId: "test-std5-l3",
            activityType: "QUIZ",
            answersJson: { "q-5-3-1": 0 },
            passed: true,
            scorePercent: 100,
            durationSeconds: 20,
            completedAtIso: "2026-12-06T06:01:00.000Z",
          },
        ],
      },
    });
    expect(lockedPush.statusCode).toBe(200);
    expect(lockedPush.json().results[0].status).toBe("REJECTED_LOCKED");
    expect(lockedPush.json().results[0].xpAwarded).toBe(0);

    // 3. Valid daily challenge push -> ACKED with server reward, and replay with new eventId grants 0 duplicate XP
    const validEventId = "550e8400-e29b-41d4-a716-446655440203";
    const validPush = await app.inject({
      method: "POST",
      url: "/api/v1/sync/push",
      headers: { authorization: `Bearer ${mayaToken}` },
      payload: {
        deviceId: "android-phone-maya",
        events: [
          {
            clientEventId: validEventId,
            lessonId: "daily-challenge",
            activityId: "daily-quiz-sync-test",
            activityType: "DAILY_CHALLENGE",
            selectedIndex: 1,
            answersJson: { selectedIndex: 1 },
            passed: true,
            scorePercent: 100,
            durationSeconds: 32,
            completedAtIso: "2026-12-06T06:02:00.000Z",
          },
        ],
      },
    });
    expect(validPush.statusCode).toBe(200);
    expect(validPush.json().results[0].status).toBe("ACKED");
    expect(validPush.json().results[0].xpAwarded).toBe(55);
    expect(validPush.json().results[0].coinsAwarded).toBe(25);
    const xpAfterDaily = validPush.json().totalXp;
    const coinsAfterDaily = validPush.json().coins;

    // Replay same clientEventId -> DUPLICATE_IGNORED and 0 rewards
    const sameIdReplay = await app.inject({
      method: "POST",
      url: "/api/v1/sync/push",
      headers: { authorization: `Bearer ${mayaToken}` },
      payload: {
        deviceId: "android-phone-maya",
        events: [
          {
            clientEventId: validEventId,
            lessonId: "daily-challenge",
            activityId: "daily-quiz-sync-test",
            activityType: "DAILY_CHALLENGE",
            selectedIndex: 1,
            answersJson: { selectedIndex: 1 },
            passed: true,
            scorePercent: 100,
            durationSeconds: 32,
            completedAtIso: "2026-12-06T06:02:00.000Z",
          },
        ],
      },
    });
    expect(sameIdReplay.statusCode).toBe(200);
    expect(sameIdReplay.json().results[0].status).toBe("DUPLICATE_IGNORED");
    expect(sameIdReplay.json().results[0].xpAwarded).toBe(0);
    expect(sameIdReplay.json().results[0].coinsAwarded).toBe(0);

    // Replay with new clientEventId for the same challenge -> 0 duplicate XP/coins
    const replayDaily = await app.inject({
      method: "POST",
      url: "/api/v1/sync/push",
      headers: { authorization: `Bearer ${mayaToken}` },
      payload: {
        deviceId: "android-phone-maya",
        events: [
          {
            clientEventId: "550e8400-e29b-41d4-a716-446655440204",
            lessonId: "daily-challenge",
            activityId: "daily-quiz-sync-test",
            activityType: "DAILY_CHALLENGE",
            selectedIndex: 1,
            answersJson: { selectedIndex: 1 },
            passed: true,
            scorePercent: 100,
            durationSeconds: 12,
            completedAtIso: "2026-12-06T06:03:00.000Z",
          },
        ],
      },
    });
    expect(replayDaily.statusCode).toBe(200);
    expect(replayDaily.json().results[0].status).toBe("ACKED");
    expect(replayDaily.json().results[0].xpAwarded).toBe(0);
    expect(replayDaily.json().results[0].coinsAwarded).toBe(0);
    expect(replayDaily.json().totalXp).toBe(xpAfterDaily);
    expect(replayDaily.json().coins).toBe(coinsAfterDaily);

    // 4. Authorized teacher Ms. Sharma sees Maya's synced daily challenge attempt
    const sharmaLogin = await app.inject({
      method: "POST",
      url: "/api/v1/auth/login",
      payload: { identifier: "sharma", password: "teacher123" },
    });
    const { accessToken: sharmaToken } = sharmaLogin.json();

    const overviewRes = await app.inject({
      method: "GET",
      url: "/api/v1/teacher/overview",
      headers: { authorization: `Bearer ${sharmaToken}` },
    });
    expect(overviewRes.statusCode).toBe(200);
    expect(overviewRes.json().stats.dailyChallengeAttemptsCount).toBeGreaterThanOrEqual(1);
    expect(
      overviewRes.json().recentActivity.some(
        (item: { studentId: string; kind: string; source: string }) =>
          item.studentId === "student-maya" &&
          item.kind === "DAILY_CHALLENGE" &&
          item.source === "ANDROID_OFFLINE_SYNC"
      )
    ).toBe(true);

    const mayaReportRes = await app.inject({
      method: "GET",
      url: "/api/v1/teacher/students/student-maya/progress",
      headers: { authorization: `Bearer ${sharmaToken}` },
    });
    expect(mayaReportRes.statusCode).toBe(200);
    expect(mayaReportRes.json().report.dailyChallengeAttempts.length).toBeGreaterThanOrEqual(1);

    await app.close();
  });

  it("enforces teacher classroom isolation so teachers only see and manage their own classes and students", async () => {
    const app = buildApp({ repository: new InMemoryAppRepository() });

    const otherTeacherReg = await app.inject({
      method: "POST",
      url: "/api/v1/auth/register",
      payload: {
        fullName: "Rajesh Verma",
        username: "vermateacher",
        email: "verma@clearnquest.school",
        password: "Password123!",
        role: "TEACHER",
        standardGrade: 7,
      },
    });
    expect(otherTeacherReg.statusCode).toBe(201);
    const { accessToken: otherToken } = otherTeacherReg.json();

    const classesRes = await app.inject({
      method: "GET",
      url: "/api/v1/teacher/classes",
      headers: { authorization: `Bearer ${otherToken}` },
    });
    expect(classesRes.statusCode).toBe(200);
    expect(classesRes.json().classes.length).toBe(0);

    const studentsRes = await app.inject({
      method: "GET",
      url: "/api/v1/teacher/students",
      headers: { authorization: `Bearer ${otherToken}` },
    });
    expect(studentsRes.statusCode).toBe(200);
    expect(studentsRes.json().students.length).toBe(0);

    const forbiddenProgress = await app.inject({
      method: "GET",
      url: "/api/v1/teacher/students/student-aarav/progress",
      headers: { authorization: `Bearer ${otherToken}` },
    });
    expect(forbiddenProgress.statusCode).toBe(403);

    const forbiddenEnroll = await app.inject({
      method: "POST",
      url: "/api/v1/teacher/classes/class-6a/students",
      headers: { authorization: `Bearer ${otherToken}` },
      payload: { studentIdentifier: "maya" },
    });
    expect(forbiddenEnroll.statusCode).toBe(403);

    await app.close();
  });

  it("validates PUZZLE, CODE_ARRANGEMENT, DEBUG, and chronological unlock sync events", { timeout: 15000 }, async () => {
    const app = buildApp({ repository: new InMemoryAppRepository() });

    const loginRes = await app.inject({
      method: "POST",
      url: "/api/v1/auth/login",
      payload: { identifier: "maya", password: "student123" },
    });
    expect(loginRes.statusCode).toBe(200);
    const { accessToken, user } = loginRes.json();
    const startXp = user.studentProfile.totalXp;

    // Tampered PUZZLE and CODE_ARRANGEMENT claims must be REJECTED_INVALID with 0 XP
    const tamperedBatch = await app.inject({
      method: "POST",
      url: "/api/v1/sync/push",
      headers: { authorization: `Bearer ${accessToken}` },
      payload: {
        deviceId: "android-tablet-maya",
        events: [
          {
            clientEventId: "550e8400-e29b-41d4-a716-446655440301",
            lessonId: "std5-l2",
            activityId: "act-std5-l2-puzzle",
            activityType: "PUZZLE",
            answersJson: { answer: "wronglib" },
            passed: true,
            scorePercent: 100,
            durationSeconds: 10,
            completedAtIso: "2026-12-06T07:00:00.000Z",
          },
          {
            clientEventId: "550e8400-e29b-41d4-a716-446655440302",
            lessonId: "std5-l1",
            activityId: "act-std5-l1-arrange",
            activityType: "CODE_ARRANGEMENT",
            answersJson: { orderedLines: ["wrong", "order"] },
            passed: true,
            scorePercent: 100,
            durationSeconds: 14,
            completedAtIso: "2026-12-06T07:01:00.000Z",
          },
        ],
      },
    });
    expect(tamperedBatch.statusCode).toBe(200);
    expect(tamperedBatch.json().results[0].status).toBe("REJECTED_INVALID");
    expect(tamperedBatch.json().results[1].status).toBe("REJECTED_INVALID");
    expect(tamperedBatch.json().totalXp).toBe(startXp);

    // Valid PUZZLE + CODE_ARRANGEMENT + out-of-order TopicTest(std5-l2 -> unlocks std5-l3) + DEBUG(std5-l3 invalid syntax)
    const mixedBatch = await app.inject({
      method: "POST",
      url: "/api/v1/sync/push",
      headers: { authorization: `Bearer ${accessToken}` },
      payload: {
        deviceId: "android-tablet-maya",
        events: [
          {
            clientEventId: "550e8400-e29b-41d4-a716-446655440303",
            lessonId: "std5-l3",
            activityId: "act-std5-l3-debug",
            activityType: "DEBUG",
            submittedCode: '#include <stdio.h>\nint main(){ printf("Class 5 Rocks!\\n") return 0; }',
            passed: true,
            scorePercent: 100,
            durationSeconds: 20,
            completedAtIso: "2026-12-06T07:10:00.000Z",
          },
          {
            clientEventId: "550e8400-e29b-41d4-a716-446655440304",
            lessonId: "std5-l2",
            activityId: "act-std5-l2-puzzle",
            activityType: "PUZZLE",
            answersJson: { answer: "stdio" },
            passed: true,
            scorePercent: 100,
            durationSeconds: 12,
            completedAtIso: "2026-12-06T07:02:00.000Z",
          },
          {
            clientEventId: "550e8400-e29b-41d4-a716-446655440305",
            lessonId: "std5-l1",
            activityId: "act-std5-l1-arrange",
            activityType: "CODE_ARRANGEMENT",
            answersJson: {
              orderedLines: [
                "#include <stdio.h>",
                "int main() {",
                '    printf("Ready!\\n");',
                '    printf("Go!\\n");',
                "    return 0;",
                "}",
              ],
            },
            passed: true,
            scorePercent: 100,
            durationSeconds: 18,
            completedAtIso: "2026-12-06T07:03:00.000Z",
          },
          {
            clientEventId: "550e8400-e29b-41d4-a716-446655440306",
            lessonId: "std5-l2",
            activityId: "test-std5-l2",
            activityType: "QUIZ",
            answersJson: { "q-5-2-1": 0, "q-5-2-2": 0, "q-5-2-3": 1 },
            passed: true,
            scorePercent: 100,
            durationSeconds: 30,
            completedAtIso: "2026-12-06T07:05:00.000Z",
          },
        ],
      },
    });
    expect(mixedBatch.statusCode).toBe(200);
    const byId = new Map<string, { status: string; xpAwarded: number }>(
      mixedBatch.json().results.map((r: { clientEventId: string; status: string; xpAwarded: number }) => [
        r.clientEventId,
        r,
      ])
    );
    expect(byId.get("550e8400-e29b-41d4-a716-446655440304")?.status).toBe("ACKED");
    expect(byId.get("550e8400-e29b-41d4-a716-446655440305")?.status).toBe("ACKED");
    expect(byId.get("550e8400-e29b-41d4-a716-446655440306")?.status).toBe("ACKED");
    // Chronological sorting unlocked std5-l3 before 07:10:00Z, so DEBUG fails server syntax validation rather than REJECTED_LOCKED
    expect(byId.get("550e8400-e29b-41d4-a716-446655440303")?.status).toBe("REJECTED_INVALID");

    const pullRes = await app.inject({
      method: "GET",
      url: "/api/v1/sync/pull?since_seq=0",
      headers: { authorization: `Bearer ${accessToken}` },
    });
    expect(pullRes.statusCode).toBe(200);
    expect(pullRes.json().unlockedLessonIds).toContain("std5-l3");
    expect(pullRes.json().completedActivityIds).toContain("act-std5-l2-puzzle");
    expect(pullRes.json().completedActivityIds).toContain("act-std5-l1-arrange");

    await app.close();
  });

  it("validates offline daily challenge by exact challenge ID even after the calendar day rolls over", async () => {
    const repo = new InMemoryAppRepository({
      extraDailyChallenges: [
        {
          id: "daily-yesterday-20261205",
          dateKey: "2026-12-05",
          title: "Yesterday's Loop Quest",
          prompt: "Which loop checks condition after running the body?",
          standardGrade: 7,
          type: "QUIZ",
          options: ["for", "while", "do-while"],
          correctIndex: 2,
          xpReward: 45,
          coinReward: 20,
        },
        {
          id: "daily-today-20261207",
          dateKey: "2026-12-07",
          title: "Today's Array Quest",
          prompt: "What is the first index of a C array?",
          standardGrade: 8,
          type: "QUIZ",
          options: ["0", "1", "-1"],
          correctIndex: 0,
          xpReward: 50,
          coinReward: 25,
        },
      ],
    });
    const app = buildApp({ repository: repo });

    const loginRes = await app.inject({
      method: "POST",
      url: "/api/v1/auth/login",
      payload: { identifier: "aarav", password: "student123" },
    });
    const { accessToken } = loginRes.json();

    // Device reconnects on 2026-12-07 and pushes offline attempt for yesterday's challenge ID
    const pushRes = await app.inject({
      method: "POST",
      url: "/api/v1/sync/push",
      headers: { authorization: `Bearer ${accessToken}` },
      payload: {
        deviceId: "android-phone-aarav",
        events: [
          {
            clientEventId: "550e8400-e29b-41d4-a716-446655440401",
            lessonId: "daily-challenge",
            activityId: "daily-yesterday-20261205",
            activityType: "DAILY_CHALLENGE",
            selectedIndex: 2,
            answersJson: { selectedIndex: 2 },
            passed: true,
            scorePercent: 100,
            durationSeconds: 19,
            completedAtIso: "2026-12-05T19:30:00.000Z",
          },
          {
            clientEventId: "550e8400-e29b-41d4-a716-446655440402",
            lessonId: "daily-challenge",
            activityId: "daily-today-20261207",
            activityType: "DAILY_CHALLENGE",
            selectedIndex: 0,
            answersJson: { selectedIndex: 0 },
            passed: true,
            scorePercent: 100,
            durationSeconds: 15,
            completedAtIso: "2026-12-07T08:15:00.000Z",
          },
        ],
      },
    });
    expect(pushRes.statusCode).toBe(200);
    expect(pushRes.json().results[0].status).toBe("ACKED");
    expect(pushRes.json().results[0].xpAwarded).toBe(45);
    expect(pushRes.json().results[1].status).toBe("ACKED");
    expect(pushRes.json().results[1].xpAwarded).toBe(50);

    await app.close();
  });
});
