-- Retroactive NOVA Experience rewards. A valid practice test is ranked, lasts at
-- least 15 seconds, has at least 70% accuracy, and is not pending or rejected.
WITH practice_stats AS (
  SELECT result."userId", COUNT(*)::integer AS valid_tests
  FROM "TestResult" result
  JOIN "User" account ON account.id = result."userId"
  WHERE account.role = 'STUDENT'
    AND result."isRanked" = true
    AND result.language IN ('ru', 'en')
    AND result.duration >= 15
    AND result.accuracy >= 70
    AND (result."reviewStatus" IS NULL OR result."reviewStatus" = 'approved')
  GROUP BY result."userId"
)
INSERT INTO "ProgressReward" (id, "userId", key, credits, label, metadata)
SELECT gen_random_uuid()::text,
       stats."userId",
       'practice-tests-' || reward.threshold,
       reward.credits,
       reward.title || ' · ' || reward.threshold || ' тестов',
       jsonb_build_object('validTests', stats.valid_tests, 'threshold', reward.threshold)
FROM practice_stats stats
CROSS JOIN (VALUES
  (50, 50, 'Начинающий практик'),
  (100, 100, 'Упорный ученик'),
  (250, 250, 'Стабильный наборщик'),
  (500, 500, 'Ветеран клавиатуры'),
  (1000, 1000, 'Железные пальцы'),
  (2000, 2000, 'Легенда практики')
) reward(threshold, credits, title)
WHERE stats.valid_tests >= reward.threshold
ON CONFLICT ("userId", key) DO NOTHING;

WITH practice_time AS (
  SELECT result."userId", SUM(LEAST(result.duration, 300))::bigint AS practice_seconds
  FROM "TestResult" result
  JOIN "User" account ON account.id = result."userId"
  WHERE account.role = 'STUDENT'
    AND result."isRanked" = true
    AND result.language IN ('ru', 'en')
    AND result.duration >= 15
    AND result.accuracy >= 70
    AND (result."reviewStatus" IS NULL OR result."reviewStatus" = 'approved')
  GROUP BY result."userId"
)
INSERT INTO "ProgressReward" (id, "userId", key, credits, label, metadata)
SELECT gen_random_uuid()::text,
       stats."userId",
       'practice-hours-' || reward.hours,
       reward.credits,
       reward.hours || ' часов практики',
       jsonb_build_object('practiceSeconds', stats.practice_seconds, 'thresholdHours', reward.hours)
FROM practice_time stats
CROSS JOIN (VALUES
  (5, 100),
  (10, 200),
  (25, 500),
  (50, 1000),
  (100, 2000)
) reward(hours, credits)
WHERE stats.practice_seconds >= reward.hours * 3600
ON CONFLICT ("userId", key) DO NOTHING;

WITH valid_days AS (
  SELECT DISTINCT result."userId",
    ((result."createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Tashkent')::date AS practice_day
  FROM "TestResult" result
  JOIN "User" account ON account.id = result."userId"
  WHERE account.role = 'STUDENT'
    AND result."isRanked" = true
    AND result.language IN ('ru', 'en')
    AND result.duration >= 15
    AND result.accuracy >= 70
    AND (result."reviewStatus" IS NULL OR result."reviewStatus" = 'approved')
), numbered_days AS (
  SELECT "userId", practice_day,
    practice_day - ROW_NUMBER() OVER (PARTITION BY "userId" ORDER BY practice_day)::integer AS streak_group
  FROM valid_days
), streaks AS (
  SELECT "userId", COUNT(*)::integer AS streak_days
  FROM numbered_days
  GROUP BY "userId", streak_group
), longest_streaks AS (
  SELECT "userId", MAX(streak_days)::integer AS longest_streak
  FROM streaks
  GROUP BY "userId"
)
INSERT INTO "ProgressReward" (id, "userId", key, credits, label, metadata)
SELECT gen_random_uuid()::text,
       stats."userId",
       'practice-streak-' || reward.days,
       reward.credits,
       'Серия ' || reward.days || ' дней',
       jsonb_build_object('longestStreak', stats.longest_streak, 'thresholdDays', reward.days)
FROM longest_streaks stats
CROSS JOIN (VALUES
  (3, 50),
  (7, 150),
  (14, 300),
  (30, 750),
  (100, 2500)
) reward(days, credits)
WHERE stats.longest_streak >= reward.days
ON CONFLICT ("userId", key) DO NOTHING;
