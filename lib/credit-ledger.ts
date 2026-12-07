import "server-only";

import type { GamePurchase, GameResult, ProgressReward } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getDefenseShopItem } from "@/lib/defense-shop";

export type CreditTransactionCategory = "mission" | "development" | "purchase";

export interface CreditTransaction {
  id: string;
  category: CreditTransactionCategory;
  title: string;
  details: string;
  amount: number;
  createdAt: Date;
}

export interface CreditLedgerSummary {
  balance: number;
  earnedCredits: number;
  missionCredits: number;
  progressCredits: number;
  spentCredits: number;
  recent: CreditTransaction[];
}

export interface CreditLedger extends CreditLedgerSummary {
  transactions: CreditTransaction[];
  totalTransactions: number;
  page: number;
  totalPages: number;
}

const gameWhere = (userId: string) => ({ userId, game: "defense", isRanked: true, rewardCredits: { gt: 0 } }) as const;

export async function getCreditLedgerSummary(userId: string, recentLimit = 6): Promise<CreditLedgerSummary> {
  const [missionAggregate, progressAggregate, purchaseAggregate, gameResults, progressRewards, purchases] = await Promise.all([
    prisma.gameResult.aggregate({ where: gameWhere(userId), _sum: { rewardCredits: true } }),
    prisma.progressReward.aggregate({ where: { userId }, _sum: { credits: true } }),
    prisma.gamePurchase.aggregate({ where: { userId }, _sum: { price: true } }),
    prisma.gameResult.findMany({ where: gameWhere(userId), orderBy: { createdAt: "desc" }, take: recentLimit, select: gameResultSelect }),
    prisma.progressReward.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: recentLimit }),
    prisma.gamePurchase.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: recentLimit }),
  ]);

  const missionCredits = missionAggregate._sum.rewardCredits ?? 0;
  const progressCredits = progressAggregate._sum.credits ?? 0;
  const spentCredits = purchaseAggregate._sum.price ?? 0;
  return {
    balance: Math.max(0, missionCredits + progressCredits - spentCredits),
    earnedCredits: missionCredits + progressCredits,
    missionCredits,
    progressCredits,
    spentCredits,
    recent: mergeTransactions(gameResults, progressRewards, purchases).slice(0, recentLimit),
  };
}

export async function getCreditLedger(userId: string, requestedPage = 1, pageSize = 40): Promise<CreditLedger> {
  const [gameResults, progressRewards, purchases] = await Promise.all([
    prisma.gameResult.findMany({ where: gameWhere(userId), orderBy: { createdAt: "desc" }, select: gameResultSelect }),
    prisma.progressReward.findMany({ where: { userId }, orderBy: { createdAt: "desc" } }),
    prisma.gamePurchase.findMany({ where: { userId }, orderBy: { createdAt: "desc" } }),
  ]);
  const all = mergeTransactions(gameResults, progressRewards, purchases);
  const missionCredits = gameResults.reduce((sum, result) => sum + result.rewardCredits, 0);
  const progressCredits = progressRewards.reduce((sum, reward) => sum + reward.credits, 0);
  const spentCredits = purchases.reduce((sum, purchase) => sum + purchase.price, 0);
  const totalPages = Math.max(1, Math.ceil(all.length / pageSize));
  const page = Math.max(1, Math.min(totalPages, requestedPage));
  return {
    balance: Math.max(0, missionCredits + progressCredits - spentCredits),
    earnedCredits: missionCredits + progressCredits,
    missionCredits,
    progressCredits,
    spentCredits,
    recent: all.slice(0, 6),
    transactions: all.slice((page - 1) * pageSize, page * pageSize),
    totalTransactions: all.length,
    page,
    totalPages,
  };
}

const gameResultSelect = {
  id: true,
  score: true,
  wpm: true,
  accuracy: true,
  destroyed: true,
  difficulty: true,
  language: true,
  rewardCredits: true,
  rewardBox: true,
  boxCredits: true,
  createdAt: true,
} as const;

type LedgerGameResult = Pick<GameResult, keyof typeof gameResultSelect>;

function mergeTransactions(gameResults: LedgerGameResult[], progressRewards: ProgressReward[], purchases: GamePurchase[]) {
  return [
    ...gameResults.map(gameTransaction),
    ...progressRewards.map(progressTransaction),
    ...purchases.map(purchaseTransaction),
  ].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || b.id.localeCompare(a.id));
}

function gameTransaction(result: LedgerGameResult): CreditTransaction {
  const box = result.boxCredits > 0 ? ` · NOVA Box +${result.boxCredits}` : "";
  return {
    id: `game-${result.id}`,
    category: "mission",
    title: `Миссия Defense · ${difficultyLabel(result.difficulty)}`,
    details: `${result.score.toLocaleString("ru-RU")} очков · ${result.wpm} WPM · ${Math.round(result.accuracy)}% · ${result.destroyed} целей · ${result.language.toUpperCase()}${box}`,
    amount: result.rewardCredits,
    createdAt: result.createdAt,
  };
}

function progressTransaction(reward: ProgressReward): CreditTransaction {
  return {
    id: `progress-${reward.id}`,
    category: "development",
    title: reward.label,
    details: reward.key.startsWith("manual-") || reward.key.startsWith("admin-") ? "Начислено супер-администратором" : "Одноразовая награда за развитие",
    amount: reward.credits,
    createdAt: reward.createdAt,
  };
}

function purchaseTransaction(purchase: GamePurchase): CreditTransaction {
  const item = getDefenseShopItem(purchase.itemId);
  return {
    id: `purchase-${purchase.id}`,
    category: "purchase",
    title: item?.title ?? "Покупка в магазине NOVA",
    details: item ? `${item.subtitle} · ${categoryLabel(item.category)}` : purchase.itemId,
    amount: -purchase.price,
    createdAt: purchase.createdAt,
  };
}

function difficultyLabel(value: string) {
  return value === "hard" ? "Hard" : value === "medium" ? "Medium" : "Easy";
}

function categoryLabel(value: string) {
  const labels: Record<string, string> = { arena: "арена", laser: "лазер", core: "ядро", burst: "эффект", music: "музыка", avatar: "аватар", frame: "рамка", banner: "обложка", profileTitle: "титул" };
  return labels[value] ?? "оформление";
}
