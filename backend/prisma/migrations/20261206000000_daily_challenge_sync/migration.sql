-- Additive migration for Daily Challenge offline/online sync metadata
ALTER TABLE "DailyChallengeAttempt"
  ADD COLUMN IF NOT EXISTS "scorePercent" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "submittedCode" TEXT,
  ADD COLUMN IF NOT EXISTS "selectedIndex" INTEGER,
  ADD COLUMN IF NOT EXISTS "source" "SyncSource" NOT NULL DEFAULT 'WEB_ONLINE',
  ADD COLUMN IF NOT EXISTS "clientEventId" TEXT,
  ADD COLUMN IF NOT EXISTS "syncedAt" TIMESTAMP(3);

