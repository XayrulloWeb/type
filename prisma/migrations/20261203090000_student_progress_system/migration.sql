-- CreateTable
CREATE TABLE "ProgressReward" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "credits" INTEGER NOT NULL,
    "label" TEXT NOT NULL,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ProgressReward_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VerifiedTypingRecord" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "wpm" INTEGER NOT NULL,
    "language" TEXT NOT NULL,
    "difficulty" TEXT NOT NULL,
    "duration" INTEGER NOT NULL,
    "verifiedById" TEXT NOT NULL,
    "verifiedByUsername" TEXT NOT NULL,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "VerifiedTypingRecord_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ProgressReward_userId_key_key" ON "ProgressReward"("userId", "key");
CREATE INDEX "ProgressReward_userId_createdAt_idx" ON "ProgressReward"("userId", "createdAt");
CREATE INDEX "VerifiedTypingRecord_userId_createdAt_idx" ON "VerifiedTypingRecord"("userId", "createdAt");
CREATE INDEX "VerifiedTypingRecord_wpm_createdAt_idx" ON "VerifiedTypingRecord"("wpm", "createdAt");

ALTER TABLE "ProgressReward" ADD CONSTRAINT "ProgressReward_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "VerifiedTypingRecord" ADD CONSTRAINT "VerifiedTypingRecord_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill one-time speed milestone rewards from already approved/ranked Easy results.
INSERT INTO "ProgressReward" (id, "userId", key, credits, label, metadata)
SELECT gen_random_uuid()::text, u.id, reward.key, reward.credits, reward.label,
       jsonb_build_object('source', 'historical_backfill', 'bestWpm', stats.best_wpm)
FROM "User" u
JOIN LATERAL (
  SELECT MAX(t.wpm)::integer AS best_wpm
  FROM "TestResult" t
  WHERE t."userId"=u.id AND t."isRanked"=true AND t.difficulty='easy' AND COALESCE(t."reviewStatus", 'approved') <> 'rejected'
) stats ON stats.best_wpm IS NOT NULL
CROSS JOIN LATERAL (
  VALUES
    ('speed-20', 100, 'Первые 20 WPM', 20),
    ('speed-30', 250, 'Первые 30 WPM', 30),
    ('speed-40', 500, 'Первые 40 WPM', 40)
) reward(key, credits, label, threshold)
WHERE u.role='STUDENT' AND stats.best_wpm >= reward.threshold
ON CONFLICT ("userId", key) DO NOTHING;

-- Backfill sustained x2/x3 progress rewards using first five and latest ten valid Easy attempts.
WITH ordered AS (
  SELECT t."userId", t.wpm,
         row_number() OVER (PARTITION BY t."userId" ORDER BY t."createdAt", t.id) first_rank,
         row_number() OVER (PARTITION BY t."userId" ORDER BY t."createdAt" DESC, t.id DESC) last_rank
  FROM "TestResult" t
  WHERE t."isRanked"=true AND t.difficulty='easy' AND COALESCE(t."reviewStatus", 'approved') <> 'rejected'
), growth AS (
  SELECT "userId", COUNT(*) tests,
         AVG(wpm) FILTER (WHERE first_rank <= 5) initial_wpm,
         AVG(wpm) FILTER (WHERE last_rank <= 10) stable_wpm
  FROM ordered GROUP BY "userId"
)
INSERT INTO "ProgressReward" (id, "userId", key, credits, label, metadata)
SELECT gen_random_uuid()::text, g."userId", reward.key, reward.credits, reward.label,
       jsonb_build_object('source', 'historical_backfill', 'initialWpm', ROUND(g.initial_wpm, 1), 'stableWpm', ROUND(g.stable_wpm, 1))
FROM growth g
CROSS JOIN LATERAL (
  VALUES
    ('growth-2x', 300, 'Скорость увеличена в 2 раза', 2.0),
    ('growth-3x', 700, 'Скорость увеличена в 3 раза', 3.0)
) reward(key, credits, label, multiplier)
WHERE g.tests >= 10 AND g.initial_wpm > 0 AND g.stable_wpm / g.initial_wpm >= reward.multiplier
ON CONFLICT ("userId", key) DO NOTHING;

-- The supervised 42 WPM result for Akmal was confirmed by the school administrator.
INSERT INTO "VerifiedTypingRecord" (id, "userId", wpm, language, difficulty, duration, "verifiedById", "verifiedByUsername", notes)
SELECT gen_random_uuid()::text, student.id, 42, 'en', 'easy', 60, admin.id, admin.username,
       'Контрольный тест проведён лично администратором школы.'
FROM "User" student
CROSS JOIN LATERAL (
  SELECT id, username FROM "User" WHERE role='SUPER_ADMIN' AND "isActive"=true ORDER BY "createdAt" LIMIT 1
) admin
WHERE student.username='akmal.2a'
  AND NOT EXISTS (SELECT 1 FROM "VerifiedTypingRecord" record WHERE record."userId"=student.id AND record.wpm=42);
