export function computeLevelFromXp(totalXp: number): number {
  return Math.max(1, Math.floor(totalXp / 150) + 1);
}

export function computeNextStreak(
  currentStreak: number,
  lastActiveAt: Date | null,
  now: Date
): { streakDays: number; changed: boolean } {
  if (!lastActiveAt) {
    return { streakDays: 1, changed: true };
  }
  const prevDay = lastActiveAt.toISOString().slice(0, 10);
  const currDay = now.toISOString().slice(0, 10);
  if (prevDay === currDay) {
    return { streakDays: Math.max(1, currentStreak), changed: false };
  }
  const prevUtc = Date.parse(prevDay + "T00:00:00Z");
  const currUtc = Date.parse(currDay + "T00:00:00Z");
  const diffDays = Math.round((currUtc - prevUtc) / 86_400_000);
  if (diffDays === 1) {
    return { streakDays: currentStreak + 1, changed: true };
  }
  return { streakDays: 1, changed: true };
}

export interface BadgeEvalContext {
  totalXp: number;
  streakDays: number;
  passedCodingCount: number;
  passedDebugCount: number;
  passedPuzzleOrArrangeCount: number;
  perfectTestCount: number;
  dailyChallengeCount: number;
  offlineSyncCount: number;
  totalPassedActivities: number;
}

export function evaluateEligibleBadgeCodes(ctx: BadgeEvalContext): string[] {
  const earned: string[] = [];
  if (ctx.totalPassedActivities >= 1) earned.push("FIRST_HELLO");
  if (ctx.perfectTestCount >= 1) earned.push("QUIZ_WHIZ");
  if (ctx.passedDebugCount >= 1) earned.push("BUG_SQUASHER");
  if (ctx.passedPuzzleOrArrangeCount >= 1) earned.push("PUZZLE_PRO");
  if (ctx.passedCodingCount >= 3) earned.push("CODE_RUNNER");
  if (ctx.dailyChallengeCount >= 1) earned.push("DAILY_HERO");
  if (ctx.streakDays >= 3) earned.push("STREAK_3");
  if (ctx.offlineSyncCount >= 1) earned.push("OFFLINE_EXPLORER");
  if (ctx.totalXp >= 250) earned.push("XP_250");
  if (ctx.totalXp >= 1000) earned.push("XP_1000");
  return earned;
}

