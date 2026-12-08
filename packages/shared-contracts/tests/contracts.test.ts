import { describe, expect, it } from "vitest";
import { SyncPushRequestSchema } from "../src/index.js";

describe("shared-contracts", () => {
  it("validates a real SyncPushRequest payload", () => {
    const parsed = SyncPushRequestSchema.safeParse({
      deviceId: "tablet-emu-01",
      events: [
        {
          clientEventId: "550e8400-e29b-41d4-a716-446655440000",
          lessonId: "std5-lesson-1",
          activityId: "act-quiz-1",
          activityType: "QUIZ",
          passed: true,
          scorePercent: 90,
          durationSeconds: 45,
          completedAtIso: "2026-12-01T06:00:00.000Z",
        },
      ],
    });
    expect(parsed.success).toBe(true);
  });
});

