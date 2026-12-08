import "dotenv/config";
import argon2 from "argon2";
import { Prisma, PrismaClient } from "@prisma/client";
import {
  BADGES_SEED,
  CURRICULUM_SEED,
  DAILY_CHALLENGES_SEED,
} from "../src/data/curriculumSeed.js";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding C-Learn Quest PostgreSQL database...");

  for (const b of BADGES_SEED) {
    await prisma.badge.upsert({
      where: { code: b.code },
      update: {
        title: b.title,
        description: b.description,
        icon: b.icon,
        xpBonus: b.xpBonus,
        coinBonus: b.coinBonus,
      },
      create: b,
    });
  }

  for (const dc of DAILY_CHALLENGES_SEED) {
    await prisma.dailyChallenge.upsert({
      where: { dateKey: dc.dateKey },
      update: {
        title: dc.title,
        prompt: dc.prompt,
        standardGrade: dc.standardGrade,
        type: dc.type,
        payloadJson: {
          options: dc.options,
          correctIndex: dc.correctIndex,
          starterCode: dc.starterCode,
          expectedOutput: dc.expectedOutput,
        } as Prisma.InputJsonValue,
        xpReward: dc.xpReward,
        coinReward: dc.coinReward,
      },
      create: {
        id: dc.id,
        dateKey: dc.dateKey,
        title: dc.title,
        prompt: dc.prompt,
        standardGrade: dc.standardGrade,
        type: dc.type,
        payloadJson: {
          options: dc.options,
          correctIndex: dc.correctIndex,
          starterCode: dc.starterCode,
          expectedOutput: dc.expectedOutput,
        } as Prisma.InputJsonValue,
        xpReward: dc.xpReward,
        coinReward: dc.coinReward,
      },
    });
  }

  for (const track of CURRICULUM_SEED) {
    await prisma.gradeTrack.upsert({
      where: { standardGrade: track.standardGrade },
      update: {
        title: track.title,
        tierName: track.tierName,
        accentColor: track.accentColor,
      },
      create: {
        id: track.id,
        standardGrade: track.standardGrade,
        title: track.title,
        tierName: track.tierName,
        accentColor: track.accentColor,
      },
    });

    for (const lvl of track.levels) {
      await prisma.level.upsert({
        where: { id: lvl.id },
        update: {
          title: lvl.title,
          description: lvl.description,
          icon: lvl.icon,
        },
        create: {
          id: lvl.id,
          gradeTrackId: track.id,
          orderIndex: lvl.orderIndex,
          title: lvl.title,
          description: lvl.description,
          icon: lvl.icon,
        },
      });

      for (const lesson of lvl.lessons) {
        await prisma.lesson.upsert({
          where: { id: lesson.id },
          update: {
            title: lesson.title,
            summary: lesson.summary,
            difficulty: lesson.difficulty,
            estimatedMinutes: lesson.estimatedMinutes,
            notesMarkdown: lesson.notesMarkdown,
            examplesJson: lesson.examples as unknown as Prisma.InputJsonValue,
            keyTakeawaysJson: lesson.keyTakeaways as unknown as Prisma.InputJsonValue,
            xpReward: lesson.xpReward,
            coinReward: lesson.coinReward,
            syncSeq: lesson.syncSeq,
          },
          create: {
            id: lesson.id,
            levelId: lvl.id,
            orderIndex: lesson.orderIndex,
            title: lesson.title,
            summary: lesson.summary,
            difficulty: lesson.difficulty,
            estimatedMinutes: lesson.estimatedMinutes,
            notesMarkdown: lesson.notesMarkdown,
            examplesJson: lesson.examples as unknown as Prisma.InputJsonValue,
            keyTakeawaysJson: lesson.keyTakeaways as unknown as Prisma.InputJsonValue,
            xpReward: lesson.xpReward,
            coinReward: lesson.coinReward,
            syncSeq: lesson.syncSeq,
          },
        });

        await prisma.topicTest.upsert({
          where: { lessonId: lesson.id },
          update: {
            title: lesson.topicTest.title,
            passPercent: lesson.topicTest.passPercent,
            questions: lesson.topicTest.questions as unknown as Prisma.InputJsonValue,
          },
          create: {
            id: lesson.topicTest.id,
            lessonId: lesson.id,
            title: lesson.topicTest.title,
            passPercent: lesson.topicTest.passPercent,
            questions: lesson.topicTest.questions as unknown as Prisma.InputJsonValue,
          },
        });

        for (const act of lesson.activities) {
          await prisma.activity.upsert({
            where: { id: act.id },
            update: {
              title: act.title,
              prompt: act.prompt,
              type: act.type,
              payloadJson: act.payloadJson as Prisma.InputJsonValue,
              xpReward: act.xpReward,
              coinReward: act.coinReward,
            },
            create: {
              id: act.id,
              lessonId: lesson.id,
              orderIndex: act.orderIndex,
              type: act.type,
              title: act.title,
              prompt: act.prompt,
              payloadJson: act.payloadJson as Prisma.InputJsonValue,
              xpReward: act.xpReward,
              coinReward: act.coinReward,
            },
          });
        }
      }
    }
  }

  // Seed demo teacher & students
  const teacherPw = await argon2.hash(process.env.SEED_TEACHER_PASSWORD ?? "teacher123");
  const studentPw = await argon2.hash(process.env.SEED_STUDENT_PASSWORD ?? "student123");

  const teacher = await prisma.user.upsert({
    where: { username: "sharma" },
    update: {},
    create: {
      email: "sharma@clearnquest.school",
      username: "sharma",
      passwordHash: teacherPw,
      fullName: "Priya Sharma",
      role: "TEACHER",
      teacherProfile: {
        create: {
          schoolName: "Sunrise Public School",
          subjectFocus: "C Programming (Classes 5–10)",
        },
      },
    },
  });

  const classroom = await prisma.classroom.upsert({
    where: { joinCode: "CLQ-6A" },
    update: {},
    create: {
      name: "Class 6A — Explorer Coders",
      joinCode: "CLQ-6A",
      standardGrade: 6,
      teacherId: teacher.id,
    },
  });

  await prisma.user.upsert({
    where: { username: "aarav" },
    update: { passwordHash: studentPw },
    create: {
      email: "aarav@clearnquest.school",
      username: "aarav",
      passwordHash: studentPw,
      fullName: "Aarav Patel",
      role: "STUDENT",
      studentProfile: {
        create: {
          standardGrade: 6,
          classroomId: classroom.id,
          avatarEmoji: "🦊",
          totalXp: 195,
          coins: 85,
          currentLevel: 2,
          streakDays: 3,
        },
      },
    },
  });

  console.log("Seed completed successfully!");
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

