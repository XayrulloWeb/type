import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { format } from "date-fns";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getLevel } from "@/lib/typing";
import { Header } from "@/components/Header";
import { ProgressChart } from "@/components/charts/ProgressChart";
import { getI18n } from "@/lib/i18n";
import { SpeedStandardCard } from "@/components/SpeedStandardCard";
import { normalizeDifficulty, type DifficultyFilter } from "@/lib/leaderboard";
import { getDefenseShopItemForCategory, normalizeDefenseLoadout, type ProfileFrameTheme } from "@/lib/defense-shop";
import { Award, BadgeCheck, Clock3, Coins, Crown, Download, Flame, Gamepad2, Keyboard, ReceiptText, ShoppingBag, Target, TrendingUp, Trophy } from "lucide-react";
import { getStudentProgress } from "@/lib/student-progress";
import { getCreditLedgerSummary } from "@/lib/credit-ledger";

function calculateStreak(dates: Date[]) {
  const days = [...new Set(dates.map((date) => Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())))] .sort((a, b) => b - a);
  if (!days.length) return 0;
  const today = new Date();
  const todayUtc = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  const day = 86_400_000;
  if (todayUtc - days[0] > day) return 0;
  let streak = 1;
  for (let index = 1; index < days.length; index += 1) {
    if (days[index - 1] - days[index] !== day) break;
    streak += 1;
  }
  return streak;
}

export default async function ProfilePage({ searchParams }: { searchParams: Promise<{ difficulty?: string | string[] }> }) {
  const session = await getServerSession(authOptions);
  if (!session?.user) redirect("/login");
  const [user, tests, { t }, query, progressData, creditSummary] = await Promise.all([
    prisma.user.findUnique({ where: { id: session.user.id }, include: { class: true, gameLoadout: true } }),
    prisma.testResult.findMany({ where: { userId: session.user.id, language: { in: ["ru", "en"] } }, orderBy: { createdAt: "asc" } }),
    getI18n(),
    searchParams,
    getStudentProgress(session.user.id),
    getCreditLedgerSummary(session.user.id),
  ]);
  if (!user) redirect("/login");
  const difficulty = normalizeDifficulty(query.difficulty);
  const adminMode = user.role === "SUPER_ADMIN";
  const loadout = normalizeDefenseLoadout(user.gameLoadout);
  const avatar = getDefenseShopItemForCategory("avatar", loadout.avatar);
  const banner = getDefenseShopItemForCategory("banner", loadout.banner);
  const profileTitle = getDefenseShopItemForCategory("profileTitle", loadout.profileTitle);
  const bannerStyle = banner?.image ? { backgroundImage: `url(${banner.image})` } : { background: banner?.preview };
  const avatarImage = loadout.avatar === "custom" ? user.gameLoadout?.customAvatarUrl : avatar?.image;
  const selectedTests = tests.filter((test) => test.difficulty === difficulty);
  const ranked = selectedTests.filter((test) => test.isRanked);
  const bestWpm = ranked.length ? Math.max(...ranked.map((test) => test.wpm)) : 0;
  const avgWpm = ranked.length ? Math.round(ranked.reduce((sum, test) => sum + test.wpm, 0) / ranked.length) : 0;
  const avgAccuracy = ranked.length ? ranked.reduce((sum, test) => sum + test.accuracy, 0) / ranked.length : 0;
  const typingSeconds = selectedTests.reduce((sum, test) => sum + test.duration, 0);
  const streak = calculateStreak(ranked.map((test) => test.createdAt));
  const recent = [...selectedTests].reverse().slice(0, 8);
  const chart = ranked.slice(-30).map((test) => ({ date: format(test.createdAt, "MMM dd"), wpm: test.wpm }));
  const languageStats = (["ru", "en"] as const).map((language) => {
    const languageTests = ranked.filter((test) => test.language === language);
    return {
      language,
      tests: languageTests.length,
      averageWpm: languageTests.length ? Math.round(languageTests.reduce((sum, test) => sum + test.wpm, 0) / languageTests.length) : 0,
      bestWpm: languageTests.length ? Math.max(...languageTests.map((test) => test.wpm)) : 0,
      accuracy: languageTests.length ? languageTests.reduce((sum, test) => sum + test.accuracy, 0) / languageTests.length : 0,
    };
  });

  return <div className="min-h-screen"><Header user={session.user} /><main className="page-shell">
    <section className="data-card relative overflow-hidden p-6 sm:p-8">
      <div className="absolute inset-0 bg-cover bg-center opacity-60" style={bannerStyle} />
      <div className="absolute inset-0 bg-gradient-to-r from-[#0b0e0f]/95 via-[#0b0e0f]/74 to-[#0b0e0f]/38" />
      <div className="absolute -right-16 -top-20 h-52 w-52 rounded-full bg-nova-accent/[0.09] blur-3xl" />
      <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center">
        <div className={profileFrameClass(loadout.frame)}>
          {avatarImage
            ? <Image src={avatarImage} alt={avatar?.title ?? "NOVA avatar"} width={96} height={96} className="h-full w-full rounded-[1.05rem] object-cover" priority unoptimized={loadout.avatar === "custom"} />
            : <span>{user.firstName[0]}{user.lastName[0]}</span>}
        </div>
        <div className="flex-1">
          <div className="page-eyebrow">Личный профиль</div>
          <h1 className="mt-2 text-3xl font-semibold tracking-[-0.035em]">{user.firstName} {user.lastName}</h1>
          <div className="mt-2 inline-flex rounded-full border border-nova-accent/20 bg-black/35 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-nova-accent backdrop-blur">{profileTitle?.title ?? "Защитник NOVA"}</div>
          {progressData && <div className="ml-2 mt-2 inline-flex items-center gap-1.5 rounded-full border border-emerald-300/15 bg-emerald-300/[0.07] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-emerald-200"><Crown size={11} />{progressData.snapshot.title}</div>}
          <p className="mt-3 text-sm text-nova-muted">{adminMode ? t("role.admin") : user.class?.name ?? t("profile.noClass")} · <span className="font-semibold uppercase text-nova-accent">{getLevel(bestWpm)}</span></p>
        </div>
        <div className="flex flex-col gap-2 sm:items-end">
          <Link href="/games/shop#avatar" className="nova-button">Оформить профиль</Link>
          <Link href="/history" className="nova-button-secondary">{t("profile.fullHistory")}</Link>
        </div>
      </div>
    </section>
    <div className="mt-5 flex w-fit gap-1 rounded-xl border border-white/[0.07] bg-white/[0.025] p-1.5">{(["easy", "medium", "hard"] as DifficultyFilter[]).map((item) => <Link key={item} href={`/profile?difficulty=${item}`} className={item === difficulty ? "test-option test-option-active" : "test-option"}>{t(`difficulty.${item}`)}</Link>)}</div>
    <section className="my-8 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6"><Stat value={bestWpm} label={t("profile.bestWpm")} accent /><Stat value={avgWpm} label={t("profile.avgWpm")} /><Stat value={`${avgAccuracy.toFixed(0)}%`} label={t("typing.accuracy")} /><Stat value={selectedTests.length} label={t("profile.tests")} /><Stat value={`${Math.floor(typingSeconds / 60)}m`} label={t("profile.typingTime")} /><Stat value={streak} label={t("profile.streak")} /></section>
    {user.class && <SpeedStandardCard grade={user.class.grade} bestWpm={bestWpm} className="mb-8 !max-w-none" />}
    {progressData && <section className="data-card relative mb-8 overflow-hidden p-6 sm:p-7">
      <div className="absolute -right-16 -top-20 h-52 w-52 rounded-full bg-cyan-400/[0.07] blur-3xl" />
      <div className="relative grid gap-6 xl:grid-cols-[1fr_1.25fr] xl:items-center">
        <div><p className="page-eyebrow flex items-center gap-2"><Trophy size={13} /> Опыт NOVA</p><h2 className="mt-2 text-2xl font-semibold">{progressData.snapshot.practice.title}</h2><p className="mt-2 max-w-xl text-xs leading-5 text-nova-muted">Засчитываются только честные тесты от 15 секунд, с точностью не ниже 70% и без аннулирования. Время одного теста учитывается максимум за 5 минут.</p></div>
        <div>
          <div className="grid grid-cols-3 gap-2"><PracticeMetric icon={<Keyboard size={15} />} value={progressData.snapshot.practice.validTests.toLocaleString("ru-RU")} label="честных тестов" /><PracticeMetric icon={<Clock3 size={15} />} value={`${progressData.snapshot.practice.practiceHours.toLocaleString("ru-RU")} ч`} label="практики" /><PracticeMetric icon={<Flame size={15} />} value={progressData.snapshot.practice.currentStreak} label={`дней подряд · рекорд ${progressData.snapshot.practice.longestStreak}`} /></div>
          <div className="mt-4 rounded-2xl border border-white/[0.06] bg-black/20 p-4">{progressData.snapshot.practice.nextTestMilestone ? <><div className="flex items-center justify-between gap-3 text-xs"><span className="font-semibold">Следующее звание: {progressData.snapshot.practice.nextTestMilestone.title}</span><span className="shrink-0 text-nova-accent">{progressData.snapshot.practice.validTests} / {progressData.snapshot.practice.nextTestMilestone.threshold}</span></div><div className="mt-3 h-2 overflow-hidden rounded-full bg-white/[0.06]"><div className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-nova-accent" style={{ width: `${progressData.snapshot.practice.testMilestoneProgress}%` }} /></div><p className="mt-2 text-[9px] text-nova-muted">Награда: +{progressData.snapshot.practice.nextTestMilestone.credits.toLocaleString("ru-RU")} NOVA Credits</p></> : <div className="flex items-center gap-2 text-sm font-semibold text-nova-accent"><Trophy size={16} /> Максимальное звание получено</div>}</div>
        </div>
      </div>
    </section>}
    {progressData && <section className="mb-8 grid gap-4 xl:grid-cols-[1.35fr_0.9fr]">
      <div className="data-card relative overflow-hidden p-6 sm:p-7"><div className="absolute -right-12 -top-16 h-44 w-44 rounded-full bg-nova-accent/[0.08] blur-3xl" /><div className="relative"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="page-eyebrow flex items-center gap-2"><TrendingUp size={13} /> Личный прогресс</p><h2 className="mt-2 text-2xl font-semibold">{progressData.snapshot.initialWpm} → {progressData.snapshot.stableWpm} WPM</h2><p className="mt-2 text-xs text-nova-muted">{progressData.snapshot.initialWpmSource === "admin" ? "Начальная скорость задана администратором" : progressData.snapshot.initialWpmSource === "first_test" ? "Начальная скорость взята из первого засчитанного Easy-теста" : "Начальная скорость появится после первого засчитанного Easy-теста"}; текущая — среднее последних 10.</p></div><span className="rounded-xl border border-emerald-300/15 bg-emerald-300/[0.07] px-3 py-2 text-sm font-semibold text-emerald-200">{progressData.snapshot.growthMultiplier.toFixed(2)}× · {progressData.snapshot.growthPercent >= 0 ? "+" : ""}{progressData.snapshot.growthPercent}%</span></div>
      <div className="mt-7 rounded-2xl border border-white/[0.06] bg-black/20 p-4"><div className="flex items-center justify-between text-xs"><span className="inline-flex items-center gap-2 font-semibold"><Target size={14} className="text-nova-accent" />Следующая цель</span><span className="text-nova-accent">{progressData.snapshot.stableWpm} / {progressData.snapshot.nextGoal} WPM</span></div><div className="mt-3 h-2 overflow-hidden rounded-full bg-white/[0.06]"><div className="h-full rounded-full bg-gradient-to-r from-amber-500 to-nova-accent shadow-[0_0_14px_rgba(227,182,75,0.35)]" style={{ width: `${progressData.snapshot.goalProgress}%` }} /></div><p className="mt-3 text-[10px] leading-5 text-nova-muted">{progressData.snapshot.recommendation}</p></div>
      <div className="mt-5 flex flex-wrap gap-3"><Link href="/records" className="nova-button-secondary"><Award size={14} /> Рекорды школы</Link>{progressData.snapshot.diplomaEligible && <a href="/api/progress/diploma" className="nova-button"><Download size={14} /> Диплом за прорыв</a>}</div></div></div>
      <div className="data-card p-6"><div className="flex items-center justify-between"><div><p className="page-eyebrow">Кошелёк NOVA</p><h2 className="mt-2 text-2xl font-semibold text-nova-accent">{creditSummary.balance.toLocaleString("ru-RU")} Credits</h2></div><span className="grid h-11 w-11 place-items-center rounded-xl border border-nova-accent/20 bg-nova-accent/10 text-nova-accent"><Coins size={20} /></span></div>
      <div className="mt-5 grid grid-cols-3 gap-2"><WalletMini value={`+${creditSummary.missionCredits.toLocaleString("ru-RU")}`} label="игры" /><WalletMini value={`+${creditSummary.progressCredits.toLocaleString("ru-RU")}`} label="развитие" /><WalletMini value={`−${creditSummary.spentCredits.toLocaleString("ru-RU")}`} label="покупки" negative /></div>
      {progressData.snapshot.verifiedRecord && <div className="mt-5 flex items-center gap-3 rounded-xl border border-emerald-300/15 bg-emerald-300/[0.06] p-3"><BadgeCheck size={18} className="text-emerald-300" /><div><div className="text-xs font-semibold text-emerald-200">{progressData.snapshot.verifiedWpm} WPM подтверждено</div><div className="mt-1 text-[9px] text-nova-muted">{progressData.snapshot.verifiedRecord.language.toUpperCase()} · {progressData.snapshot.verifiedRecord.duration} сек. · {format(progressData.snapshot.verifiedRecord.createdAt, "dd.MM.yyyy")}</div></div></div>}
      <div className="mt-4 space-y-2">{creditSummary.recent.slice(0, 5).map((transaction) => <div key={transaction.id} className="flex items-center justify-between gap-3 rounded-xl bg-white/[0.025] px-3 py-2.5"><span className="min-w-0 truncate text-[10px] text-nova-muted">{transaction.title}</span><span className={transaction.amount >= 0 ? "shrink-0 text-xs font-semibold text-emerald-300" : "shrink-0 text-xs font-semibold text-rose-300"}>{transaction.amount >= 0 ? "+" : "−"}{Math.abs(transaction.amount).toLocaleString("ru-RU")}</span></div>)}{creditSummary.recent.length === 0 && <div className="py-8 text-center text-xs text-nova-muted">Первая операция появится после игровой награды или достижения.</div>}</div><Link href="/profile/credits" className="nova-button-secondary mt-4 w-full"><ReceiptText size={14} /> За что дают кредиты · вся история</Link></div>
    </section>}
    <section className="data-card mb-8 p-6"><div className="flex flex-wrap items-end justify-between gap-3"><div><p className="page-eyebrow">Как заработать NOVA Credits</p><h2 className="mt-2 text-xl font-semibold">Четыре источника наград</h2></div><Link href="/profile/credits" className="text-xs font-semibold text-nova-accent">Все суммы и условия →</Link></div><div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><EarningPreview icon={<Gamepad2 size={17} />} title="Typing Defense" text="12–53 кредита за честную миссию и до 300 из NOVA Box." /><EarningPreview icon={<TrendingUp size={17} />} title="Скорость" text="Награды за 20, 30, 40 и подтверждённые 50 WPM, а также рост в 2–3 раза." /><EarningPreview icon={<Keyboard size={17} />} title="Практика" text="Ступени за 50, 100, 250, 500, 1 000 и 2 000 честных тестов." /><EarningPreview icon={<Flame size={17} />} title="Время и серии" text="Награды за 5–100 часов практики и серии от 3 до 100 дней." /></div><div className="mt-4 flex flex-wrap gap-2"><Link href="/games" className="nova-button"><Gamepad2 size={14} /> Заработать в игре</Link><Link href="/games/shop" className="nova-button-secondary"><ShoppingBag size={14} /> Потратить в магазине</Link></div></section>
    <section className="mb-8"><div className="mb-4"><h2 className="text-xl font-semibold">{t("profile.byLanguage")}</h2><p className="mt-1 text-xs text-nova-muted">{t(adminMode ? "profile.adminSeparate" : "profile.rankedOnly")}</p></div><div className="grid gap-3 sm:grid-cols-2">{languageStats.map((item) => <div key={item.language} className="data-card p-5"><div className="flex items-center justify-between"><span className="text-xs font-semibold uppercase tracking-[0.18em] text-nova-accent">{item.language}</span><span className="text-[10px] text-nova-muted">{item.tests} {t("profile.tests").toLowerCase()}</span></div><div className="mt-5 text-3xl font-semibold">{item.averageWpm}</div><div className="text-[9px] uppercase tracking-wider text-nova-muted">{t("profile.avgWpm")}</div><div className="mt-4 flex gap-5 text-xs text-nova-muted"><span>{t("profile.best")} <b className="text-nova-text">{item.bestWpm}</b></span><span>{t("typing.accuracy")} <b className="text-nova-text">{item.accuracy.toFixed(0)}%</b></span></div></div>)}</div></section>
    <section className="data-card h-80 p-5"><div className="mb-4 flex items-center justify-between"><h2 className="font-semibold">{t("profile.progress")}</h2><span className="text-xs text-nova-muted">{t("profile.last30")}</span></div><div className="h-[calc(100%-2rem)]"><ProgressChart data={chart} /></div></section>
    <section className="mt-8"><div className="mb-4 flex items-center justify-between"><h2 className="text-xl font-semibold">{t("profile.recent")}</h2><Link href="/history" className="text-xs text-nova-accent">{t("profile.allTests")}</Link></div><div className="data-card divide-y divide-white/5">{recent.map((test) => <Link key={test.id} href={`/results/${test.id}`} className="grid grid-cols-[1fr_auto_auto] items-center gap-6 px-5 py-4 hover:bg-white/[0.025]"><div><div className="text-sm font-medium">{format(test.createdAt, "dd.MM · HH:mm")}</div><div className="text-xs text-nova-muted">{t(`typing.${test.mode}`)} · {test.language.toUpperCase()} · {test.duration}s</div></div><div className="text-right"><div className="font-semibold text-nova-accent">{test.wpm}</div><div className="text-[9px] text-nova-muted">WPM</div></div><div className="w-16 text-right text-xs text-nova-muted">{test.accuracy.toFixed(0)}%</div></Link>)}{recent.length === 0 && <div className="p-14 text-center text-nova-muted">{t("history.empty")}</div>}</div></section>
  </main></div>;
}

function Stat({ value, label, accent = false }: { value: string | number; label: string; accent?: boolean }) { return <div className="data-card p-4"><div className={`text-2xl font-semibold tracking-[-0.03em] ${accent ? "text-nova-accent" : "text-nova-text"}`}>{value}</div><div className="mt-1.5 text-[9px] uppercase tracking-wider text-nova-muted">{label}</div></div>; }

function PracticeMetric({ icon, value, label }: { icon: React.ReactNode; value: string | number; label: string }) { return <div className="rounded-xl border border-white/[0.06] bg-white/[0.025] p-3"><span className="text-cyan-200">{icon}</span><div className="mt-3 text-lg font-semibold">{value}</div><div className="mt-1 text-[8px] uppercase leading-4 tracking-wider text-nova-muted">{label}</div></div>; }

function WalletMini({ value, label, negative = false }: { value: string; label: string; negative?: boolean }) { return <div className="rounded-xl border border-white/[0.05] bg-black/10 p-2.5 text-center"><div className={negative ? "text-xs font-semibold text-rose-200" : "text-xs font-semibold text-emerald-300"}>{value}</div><div className="mt-1 text-[8px] uppercase tracking-wider text-nova-muted">{label}</div></div>; }

function EarningPreview({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) { return <div className="rounded-2xl border border-white/[0.06] bg-white/[0.02] p-4"><span className="grid h-9 w-9 place-items-center rounded-xl bg-nova-accent/[0.08] text-nova-accent">{icon}</span><h3 className="mt-4 text-sm font-semibold">{title}</h3><p className="mt-2 text-[10px] leading-5 text-nova-muted">{text}</p></div>; }

function profileFrameClass(frame: ProfileFrameTheme) {
  const base = "grid h-24 w-24 shrink-0 place-items-center overflow-hidden rounded-[1.3rem] bg-[#101416] text-2xl font-semibold text-nova-accent";
  if (frame === "solar") return `${base} border-2 border-amber-300 shadow-[0_0_28px_rgba(251,191,36,0.4),inset_0_0_16px_rgba(251,191,36,0.2)]`;
  if (frame === "plasma") return `${base} border-2 border-fuchsia-400 shadow-[0_0_30px_rgba(217,70,239,0.42),0_0_12px_rgba(34,211,238,0.52)]`;
  if (frame === "legend") return `${base} border-2 border-white shadow-[0_0_18px_rgba(255,255,255,0.45),0_0_34px_rgba(251,191,36,0.5),0_0_52px_rgba(96,165,250,0.24)]`;
  if (frame === "aurora") return `${base} border-2 border-emerald-300 shadow-[0_0_24px_rgba(52,211,153,0.46),0_0_38px_rgba(34,211,238,0.28)]`;
  if (frame === "inferno") return `${base} border-2 border-orange-300 shadow-[0_0_26px_rgba(249,115,22,0.58),0_0_44px_rgba(239,68,68,0.28)]`;
  if (frame === "abyss") return `${base} border-2 border-cyan-100 shadow-[0_0_18px_rgba(255,255,255,0.42),0_0_34px_rgba(14,165,233,0.52),0_0_54px_rgba(139,92,246,0.22)]`;
  return `${base} border border-nova-accent/25 shadow-inner`;
}
