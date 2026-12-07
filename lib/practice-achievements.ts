export const PRACTICE_TEST_MILESTONES = [
  { threshold: 50, credits: 50, title: "Начинающий практик" },
  { threshold: 100, credits: 100, title: "Упорный ученик" },
  { threshold: 250, credits: 250, title: "Стабильный наборщик" },
  { threshold: 500, credits: 500, title: "Ветеран клавиатуры" },
  { threshold: 1_000, credits: 1_000, title: "Железные пальцы" },
  { threshold: 2_000, credits: 2_000, title: "Легенда практики" },
] as const;

export const PRACTICE_HOUR_MILESTONES = [
  { threshold: 5, credits: 100, title: "5 часов практики" },
  { threshold: 10, credits: 200, title: "10 часов практики" },
  { threshold: 25, credits: 500, title: "25 часов практики" },
  { threshold: 50, credits: 1_000, title: "50 часов практики" },
  { threshold: 100, credits: 2_000, title: "100 часов практики" },
] as const;

export const PRACTICE_STREAK_MILESTONES = [
  { threshold: 3, credits: 50, title: "Серия 3 дня" },
  { threshold: 7, credits: 150, title: "Серия 7 дней" },
  { threshold: 14, credits: 300, title: "Серия 14 дней" },
  { threshold: 30, credits: 750, title: "Серия 30 дней" },
  { threshold: 100, credits: 2_500, title: "Серия 100 дней" },
] as const;

const TASHKENT_OFFSET_MS = 5 * 60 * 60 * 1_000;
const DAY_MS = 24 * 60 * 60 * 1_000;
const MAX_REWARDED_SECONDS_PER_TEST = 5 * 60;

export interface PracticeTest {
  accuracy: number;
  duration: number;
  createdAt: Date;
}

export interface PracticeProgressSnapshot {
  validTests: number;
  practiceSeconds: number;
  practiceHours: number;
  currentStreak: number;
  longestStreak: number;
  title: string;
  nextTestMilestone: (typeof PRACTICE_TEST_MILESTONES)[number] | null;
  testMilestoneProgress: number;
}

export interface PracticeRewardCandidate {
  key: string;
  credits: number;
  label: string;
  metadata: Record<string, number | string>;
}

export function isValidPracticeTest(test: PracticeTest) {
  return test.duration >= 15 && test.accuracy >= 70;
}

export function calculatePracticeProgress(tests: PracticeTest[], now = new Date()): PracticeProgressSnapshot {
  const valid = tests.filter(isValidPracticeTest);
  const practiceSeconds = valid.reduce((sum, test) => sum + Math.min(test.duration, MAX_REWARDED_SECONDS_PER_TEST), 0);
  const { currentStreak, longestStreak } = calculateStreaks(valid.map((test) => test.createdAt), now);
  const reached = [...PRACTICE_TEST_MILESTONES].reverse().find((item) => valid.length >= item.threshold);
  const nextTestMilestone = PRACTICE_TEST_MILESTONES.find((item) => valid.length < item.threshold) ?? null;
  const previousThreshold = reached?.threshold ?? 0;
  const testMilestoneProgress = nextTestMilestone
    ? Math.round(((valid.length - previousThreshold) / (nextTestMilestone.threshold - previousThreshold)) * 100)
    : 100;

  return {
    validTests: valid.length,
    practiceSeconds,
    practiceHours: Math.round((practiceSeconds / 3_600) * 10) / 10,
    currentStreak,
    longestStreak,
    title: reached?.title ?? "Первые шаги",
    nextTestMilestone,
    testMilestoneProgress: Math.max(0, Math.min(100, testMilestoneProgress)),
  };
}

export function buildPracticeRewardCandidates(snapshot: PracticeProgressSnapshot): PracticeRewardCandidate[] {
  return [
    ...PRACTICE_TEST_MILESTONES.filter((item) => snapshot.validTests >= item.threshold).map((item) => ({
      key: `practice-tests-${item.threshold}`,
      credits: item.credits,
      label: `${item.title} · ${item.threshold.toLocaleString("ru-RU")} тестов`,
      metadata: { validTests: snapshot.validTests, threshold: item.threshold },
    })),
    ...PRACTICE_HOUR_MILESTONES.filter((item) => snapshot.practiceSeconds >= item.threshold * 3_600).map((item) => ({
      key: `practice-hours-${item.threshold}`,
      credits: item.credits,
      label: item.title,
      metadata: { practiceSeconds: snapshot.practiceSeconds, thresholdHours: item.threshold },
    })),
    ...PRACTICE_STREAK_MILESTONES.filter((item) => snapshot.longestStreak >= item.threshold).map((item) => ({
      key: `practice-streak-${item.threshold}`,
      credits: item.credits,
      label: item.title,
      metadata: { longestStreak: snapshot.longestStreak, thresholdDays: item.threshold },
    })),
  ];
}

function calculateStreaks(dates: Date[], now: Date) {
  const days = [...new Set(dates.map(tashkentDayNumber))].sort((a, b) => a - b);
  if (!days.length) return { currentStreak: 0, longestStreak: 0 };

  let longestStreak = 1;
  let runningStreak = 1;
  for (let index = 1; index < days.length; index += 1) {
    if (days[index] === days[index - 1] + 1) {
      runningStreak += 1;
      longestStreak = Math.max(longestStreak, runningStreak);
    } else {
      runningStreak = 1;
    }
  }

  const today = tashkentDayNumber(now);
  const latestDay = days.at(-1) ?? 0;
  if (today - latestDay > 1) return { currentStreak: 0, longestStreak };

  let currentStreak = 1;
  for (let index = days.length - 1; index > 0; index -= 1) {
    if (days[index] !== days[index - 1] + 1) break;
    currentStreak += 1;
  }
  return { currentStreak, longestStreak };
}

function tashkentDayNumber(date: Date) {
  return Math.floor((date.getTime() + TASHKENT_OFFSET_MS) / DAY_MS);
}
