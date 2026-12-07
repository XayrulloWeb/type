import "server-only";

import type { Class, Prisma, User, VerifiedTypingRecord } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getSpeedStandard } from "@/lib/speed-standard";
import { buildPracticeRewardCandidates, calculatePracticeProgress, type PracticeProgressSnapshot } from "@/lib/practice-achievements";

export const PROGRESS_TITLES = [
  { id: "rookie", label: "Новичок", minimum: 0 },
  { id: "confident", label: "Уверенный наборщик", minimum: 10 },
  { id: "fast", label: "Быстрые пальцы", minimum: 20 },
  { id: "master", label: "Мастер клавиатуры", minimum: 30 },
  { id: "elite", label: "Элита NOVA", minimum: 40 },
] as const;

export interface StudentProgressSnapshot {
  tests: number;
  initialWpm: number;
  initialWpmSource: "admin" | "first_test" | "none";
  stableWpm: number;
  bestWpm: number;
  growthWpm: number;
  growthPercent: number;
  growthMultiplier: number;
  title: string;
  titleId: string;
  nextGoal: number;
  goalProgress: number;
  recommendation: string;
  verifiedWpm: number;
  verifiedRecord: VerifiedTypingRecord | null;
  diplomaEligible: boolean;
  practice: PracticeProgressSnapshot;
}

export interface SchoolProgressRecord extends StudentProgressSnapshot {
  user: Pick<User, "id" | "firstName" | "lastName" | "username" | "archivedAt" | "isActive"> & { class: Class | null };
  bestRu: number;
  bestEn: number;
  bestByDifficulty: Record<"easy" | "medium" | "hard", number>;
  lastActiveAt: Date | null;
  bestAt: Date | null;
}

type ProgressTest = {
  wpm: number;
  accuracy: number;
  duration: number;
  language: string;
  difficulty: string;
  createdAt: Date;
};

export const validProgressResultWhere = {
  isRanked: true,
  language: { in: ["ru", "en"] },
  OR: [{ reviewStatus: null }, { reviewStatus: "approved" }],
} satisfies Prisma.TestResultWhereInput;

function average(values: number[]) {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
}

function round(value: number, digits = 0) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function resolveProgressTitle(stableWpm: number, bestWpm: number, verifiedWpm: number, grade: number) {
  let titleId = PROGRESS_TITLES[0].id as string;
  let title = PROGRESS_TITLES[0].label as string;
  for (const item of PROGRESS_TITLES) {
    if (stableWpm >= item.minimum) {
      titleId = item.id;
      title = item.label;
    }
  }
  const standard = getSpeedStandard(grade);
  if (stableWpm >= Math.max(20, standard.average * 1.8) || bestWpm >= 50) {
    titleId = "phenomenon";
    title = "Феномен класса";
  }
  if (verifiedWpm >= 50) {
    titleId = "legend";
    title = "Легенда школы";
  }
  return { titleId, title };
}

export function calculateStudentProgress(
  user: Pick<User, "initialWpm"> & { class: Pick<Class, "grade"> | null },
  tests: ProgressTest[],
  verifiedRecords: VerifiedTypingRecord[] = [],
): StudentProgressSnapshot {
  const easy = tests.filter((test) => test.difficulty === "easy").sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  const lastTen = easy.slice(-10).map((test) => test.wpm);
  const measuredInitial = easy[0]?.wpm ?? 0;
  const manualInitial = user.initialWpm !== null && user.initialWpm > 0 ? user.initialWpm : null;
  const initialWpm = Math.max(0, round(easy.length ? measuredInitial : manualInitial ?? 0, 1));
  const initialWpmSource = easy.length ? "first_test" : manualInitial !== null ? "admin" : "none";
  const stableWpm = Math.max(0, round(average(lastTen), 1));
  const bestWpm = easy.length ? Math.max(...easy.map((test) => test.wpm)) : 0;
  const growthWpm = round(stableWpm - initialWpm, 1);
  const growthMultiplier = initialWpm > 0 ? round(stableWpm / initialWpm, 2) : 0;
  const growthPercent = initialWpm > 0 ? Math.round(((stableWpm - initialWpm) / initialWpm) * 100) : 0;
  const verifiedRecord = [...verifiedRecords].sort((a, b) => b.wpm - a.wpm || b.createdAt.getTime() - a.createdAt.getTime())[0] ?? null;
  const verifiedWpm = verifiedRecord?.wpm ?? 0;
  const standard = getSpeedStandard(user.class?.grade ?? 1);

  const { titleId, title } = resolveProgressTitle(stableWpm, bestWpm, verifiedWpm, user.class?.grade ?? 1);
  const practice = calculatePracticeProgress(tests);

  const nextGoal = Math.max(5, Math.ceil((stableWpm + 0.1) / 5) * 5);
  const previousGoal = Math.max(0, nextGoal - 5);
  const goalProgress = Math.max(0, Math.min(100, ((stableWpm - previousGoal) / Math.max(1, nextGoal - previousGoal)) * 100));
  const recommendation = stableWpm >= standard.excellent + 10
    ? "Hard: 10 минут в день, работа над пунктуацией и стабильностью."
    : stableWpm >= standard.excellent
      ? "Medium: 10 минут в день, длинные слова и заглавные буквы."
      : "Easy: 10 минут в день, точность не ниже 90%.";

  return {
    tests: easy.length,
    initialWpm,
    initialWpmSource,
    stableWpm,
    bestWpm,
    growthWpm,
    growthPercent,
    growthMultiplier,
    title,
    titleId,
    nextGoal,
    goalProgress: round(goalProgress),
    recommendation,
    verifiedWpm,
    verifiedRecord,
    diplomaEligible: easy.length >= 10 && growthMultiplier >= 2 && verifiedWpm > 0,
    practice,
  };
}

export async function getStudentHeaderProgress(userId: string) {
  const resultWhere = { userId, difficulty: "easy", ...validProgressResultWhere } satisfies Prisma.TestResultWhereInput;
  const [user, recentTests, bestResult, verifiedRecord] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { role: true, class: { select: { grade: true } } } }),
    prisma.testResult.findMany({ where: resultWhere, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 10, select: { wpm: true } }),
    prisma.testResult.aggregate({ where: resultWhere, _max: { wpm: true } }),
    prisma.verifiedTypingRecord.findFirst({ where: { userId }, orderBy: [{ wpm: "desc" }, { createdAt: "desc" }], select: { wpm: true } }),
  ]);
  if (!user || user.role !== "STUDENT") return null;
  const stableWpm = round(average(recentTests.map((test) => test.wpm)), 1);
  const bestWpm = bestResult._max.wpm ?? 0;
  const verifiedWpm = verifiedRecord?.wpm ?? 0;
  return { ...resolveProgressTitle(stableWpm, bestWpm, verifiedWpm, user.class?.grade ?? 1), stableWpm };
}

export async function getStudentProgress(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      class: true,
      testResults: { where: validProgressResultWhere, orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { wpm: true, accuracy: true, duration: true, language: true, difficulty: true, createdAt: true } },
      verifiedRecords: { orderBy: [{ wpm: "desc" }, { createdAt: "desc" }] },
      progressRewards: { orderBy: { createdAt: "desc" } },
    },
  });
  if (!user) return null;
  return {
    user,
    snapshot: calculateStudentProgress(user, user.testResults, user.verifiedRecords),
    rewardCredits: user.progressRewards.reduce((sum, reward) => sum + reward.credits, 0),
  };
}

export async function syncStudentProgress(userId: string) {
  const progress = await getStudentProgress(userId);
  if (!progress || progress.user.role !== "STUDENT") return { created: 0, credits: 0 };
  const { snapshot } = progress;
  const rewards: Array<{ key: string; credits: number; label: string; metadata: Prisma.InputJsonValue }> = [];
  if (snapshot.bestWpm >= 20) rewards.push({ key: "speed-20", credits: 100, label: "Первые 20 WPM", metadata: { bestWpm: snapshot.bestWpm } });
  if (snapshot.bestWpm >= 30) rewards.push({ key: "speed-30", credits: 250, label: "Первые 30 WPM", metadata: { bestWpm: snapshot.bestWpm } });
  if (snapshot.bestWpm >= 40) rewards.push({ key: "speed-40", credits: 500, label: "Первые 40 WPM", metadata: { bestWpm: snapshot.bestWpm } });
  if (snapshot.growthMultiplier >= 2 && snapshot.tests >= 10) rewards.push({ key: "growth-2x", credits: 300, label: "Скорость увеличена в 2 раза", metadata: { initialWpm: snapshot.initialWpm, stableWpm: snapshot.stableWpm } });
  if (snapshot.growthMultiplier >= 3 && snapshot.tests >= 10) rewards.push({ key: "growth-3x", credits: 700, label: "Скорость увеличена в 3 раза", metadata: { initialWpm: snapshot.initialWpm, stableWpm: snapshot.stableWpm } });
  if (snapshot.verifiedWpm >= 50) rewards.push({ key: "verified-50", credits: 1_000, label: "Подтверждённые 50 WPM", metadata: { verifiedWpm: snapshot.verifiedWpm } });
  rewards.push(...buildPracticeRewardCandidates(snapshot.practice));
  if (!rewards.length) return { created: 0, credits: 0 };

  const existing = await prisma.progressReward.findMany({ where: { userId, key: { in: rewards.map((reward) => reward.key) } }, select: { key: true } });
  const existingKeys = new Set(existing.map((reward) => reward.key));
  const fresh = rewards.filter((reward) => !existingKeys.has(reward.key));
  if (!fresh.length) return { created: 0, credits: 0 };
  const result = await prisma.progressReward.createMany({ data: fresh.map((reward) => ({ userId, ...reward })), skipDuplicates: true });
  return { created: result.count, credits: fresh.reduce((sum, reward) => sum + reward.credits, 0) };
}

export async function getSchoolProgressRecords(): Promise<SchoolProgressRecord[]> {
  const users = await prisma.user.findMany({
    where: { role: "STUDENT" },
    include: {
      class: true,
      testResults: { where: validProgressResultWhere, orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { wpm: true, accuracy: true, duration: true, language: true, difficulty: true, createdAt: true } },
      verifiedRecords: { orderBy: [{ wpm: "desc" }, { createdAt: "desc" }] },
    },
    orderBy: [{ class: { grade: "asc" } }, { firstName: "asc" }],
  });

  return users.map((user) => {
    const snapshot = calculateStudentProgress(user, user.testResults, user.verifiedRecords);
    const best = (language: string, difficulty?: string) => user.testResults
      .filter((test) => test.language === language && (!difficulty || test.difficulty === difficulty))
      .reduce((maximum, test) => Math.max(maximum, test.wpm), 0);
    const bestDifficulty = (difficulty: "easy" | "medium" | "hard") => user.testResults
      .filter((test) => test.difficulty === difficulty)
      .reduce((maximum, test) => Math.max(maximum, test.wpm), 0);
    const bestAt = user.testResults.filter((test) => test.difficulty === "easy" && test.wpm === snapshot.bestWpm).at(-1)?.createdAt ?? null;
    return {
      ...snapshot,
      user: { id: user.id, firstName: user.firstName, lastName: user.lastName, username: user.username, archivedAt: user.archivedAt, isActive: user.isActive, class: user.class },
      bestRu: best("ru"),
      bestEn: best("en"),
      bestByDifficulty: { easy: bestDifficulty("easy"), medium: bestDifficulty("medium"), hard: bestDifficulty("hard") },
      lastActiveAt: user.testResults.at(-1)?.createdAt ?? null,
      bestAt,
    };
  });
}

export function buildProgressInsights(records: SchoolProgressRecord[], now = new Date()) {
  const insights: Array<{ id: string; kind: "success" | "warning" | "info"; title: string; message: string; studentId: string }> = [];
  for (const record of records) {
    if (!record.tests) continue;
    const name = `${record.user.firstName} ${record.user.lastName}`;
    const standard = getSpeedStandard(record.user.class?.grade ?? 1);
    if (record.stableWpm >= standard.average * 2) insights.push({ id: `${record.user.id}-class-2x`, kind: "success", title: "Феномен класса", message: `${name}: стабильные ${record.stableWpm} WPM - больше двойной нормы класса.`, studentId: record.user.id });
    if (record.bestWpm >= 40 && record.verifiedWpm === 0) insights.push({ id: `${record.user.id}-verify`, kind: "warning", title: "Нужна контрольная проверка", message: `${name} установил рекорд ${record.bestWpm} WPM без подтверждённого теста.`, studentId: record.user.id });
    if (record.growthMultiplier >= 2) insights.push({ id: `${record.user.id}-growth`, kind: "success", title: "Сильный прогресс", message: `${name}: ${record.initialWpm} → ${record.stableWpm} WPM (${record.growthMultiplier}×).`, studentId: record.user.id });
    const inactiveDays = record.lastActiveAt ? (now.getTime() - record.lastActiveAt.getTime()) / 86_400_000 : 0;
    const bestAgeDays = record.bestAt ? (now.getTime() - record.bestAt.getTime()) / 86_400_000 : 0;
    if (record.lastActiveAt && inactiveDays >= 14 && !record.user.archivedAt) insights.push({ id: `${record.user.id}-inactive`, kind: "info", title: "Нет практики 14 дней", message: `${name} давно не проходил тренировку.`, studentId: record.user.id });
    else if (record.lastActiveAt && inactiveDays < 7 && bestAgeDays >= 14 && !record.user.archivedAt) insights.push({ id: `${record.user.id}-plateau`, kind: "info", title: "Прогресс остановился", message: `${name} продолжает тренироваться, но не обновлял рекорд более 14 дней.`, studentId: record.user.id });
  }
  const priority = { warning: 0, success: 1, info: 2 } as const;
  return insights.sort((a, b) => priority[a.kind] - priority[b.kind]);
}
