import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, ChevronLeft, ChevronRight, Clock3, Coins, Flame, Gamepad2, PackageOpen, ReceiptText, ShoppingBag, TrendingUp, Trophy } from "lucide-react";
import { authOptions } from "@/lib/auth";
import { Header } from "@/components/Header";
import { getCreditLedger, type CreditTransaction, type CreditTransactionCategory } from "@/lib/credit-ledger";
import { PRACTICE_HOUR_MILESTONES, PRACTICE_STREAK_MILESTONES, PRACTICE_TEST_MILESTONES } from "@/lib/practice-achievements";

export default async function CreditsPage({ searchParams }: { searchParams: Promise<{ page?: string | string[] }> }) {
  const session = await getServerSession(authOptions);
  if (!session?.user) redirect("/login");
  const query = await searchParams;
  const ledger = await getCreditLedger(session.user.id, positivePage(query.page));

  return <div className="min-h-screen"><Header user={session.user} /><main className="page-shell">
    <div className="flex flex-wrap items-center justify-between gap-3"><Link href="/profile" className="nova-button-secondary"><ArrowLeft size={15} /> В профиль</Link><Link href="/games/shop" className="nova-button"><ShoppingBag size={15} /> Открыть магазин</Link></div>

    <section className="data-card relative mt-6 overflow-hidden p-6 sm:p-8">
      <div className="absolute -right-20 -top-24 h-64 w-64 rounded-full bg-nova-accent/[0.1] blur-3xl" />
      <div className="relative grid gap-6 lg:grid-cols-[1fr_auto] lg:items-center"><div><p className="page-eyebrow flex items-center gap-2"><Coins size={13} /> Кошелёк ученика</p><h1 className="mt-2 text-3xl font-semibold tracking-[-0.04em] sm:text-4xl">NOVA Credits</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-nova-muted">Здесь видно каждое начисление и списание: игровые миссии, NOVA Box, развитие скорости, практика, серии дней, подарки администратора и покупки.</p></div><div className="rounded-2xl border border-nova-accent/20 bg-nova-accent/[0.07] px-7 py-5 text-right"><div className="text-4xl font-semibold text-nova-accent">{ledger.balance.toLocaleString("ru-RU")}</div><div className="mt-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-nova-muted">доступно сейчас</div></div></div>
    </section>

    <section className="mt-4 grid gap-3 sm:grid-cols-3"><WalletStat value={`+${ledger.missionCredits.toLocaleString("ru-RU")}`} label="за игровые миссии" accent /><WalletStat value={`+${ledger.progressCredits.toLocaleString("ru-RU")}`} label="за развитие и достижения" accent /><WalletStat value={`−${ledger.spentCredits.toLocaleString("ru-RU")}`} label="потрачено в магазине" /></section>

    <section className="mt-10"><div className="mb-4"><p className="page-eyebrow">Все способы заработка</p><h2 className="mt-2 text-2xl font-semibold">За что дают кредиты</h2><p className="mt-2 text-xs text-nova-muted">Каждая награда за достижение выдаётся один раз. Игровые миссии можно проходить многократно.</p></div>
      <div className="grid gap-4 xl:grid-cols-2">
        <RuleCard icon={<Gamepad2 size={20} />} title="Typing Defense · за каждую честную миссию" subtitle="Минимум 45 секунд, 10 уничтоженных целей и 80% точности.">
          <RuleRows rows={[{ label: "Easy", value: "от 12" }, { label: "Medium", value: "от 18" }, { label: "Hard", value: "от 26" }, { label: "Бонусы", value: "звёзды, точность, время и боссы" }]} />
          <div className="mt-3 rounded-xl border border-fuchsia-300/10 bg-fuchsia-300/[0.04] p-3 text-[10px] leading-5 text-nova-muted"><PackageOpen className="mr-2 inline text-fuchsia-200" size={14} />NOVA Box: обычный +20, редкий +45, эпический +120, легендарный +300. Для шанса нужны 60 секунд, 12 целей и 85% точности.</div>
        </RuleCard>
        <RuleCard icon={<TrendingUp size={20} />} title="Скорость и прогресс" subtitle="Только засчитанные Easy-тесты; награда выдаётся один раз."><RuleRows rows={[{ label: "20 WPM", value: "+100" }, { label: "30 WPM", value: "+250" }, { label: "40 WPM", value: "+500" }, { label: "Рост скорости в 2 раза", value: "+300" }, { label: "Рост скорости в 3 раза", value: "+700" }, { label: "Подтверждённые 50 WPM", value: "+1 000" }]} /></RuleCard>
        <RuleCard icon={<Trophy size={20} />} title="Количество честных тестов" subtitle="От 15 секунд, точность от 70%, без аннулирования."><RuleRows rows={PRACTICE_TEST_MILESTONES.map((item) => ({ label: `${item.threshold.toLocaleString("ru-RU")} тестов · ${item.title}`, value: `+${item.credits.toLocaleString("ru-RU")}` }))} /></RuleCard>
        <RuleCard icon={<Clock3 size={20} />} title="Время практики и серии" subtitle="Время одного теста учитывается максимум за 5 минут."><RuleRows rows={[...PRACTICE_HOUR_MILESTONES.map((item) => ({ label: `${item.threshold} часов`, value: `+${item.credits.toLocaleString("ru-RU")}` })), ...PRACTICE_STREAK_MILESTONES.map((item) => ({ label: <span className="inline-flex items-center gap-1"><Flame size={11} className="text-orange-300" /> Серия {item.threshold} дней</span>, value: `+${item.credits.toLocaleString("ru-RU")}` }))]} /></RuleCard>
      </div>
    </section>

    <section className="mt-10" id="history"><div className="mb-4 flex flex-wrap items-end justify-between gap-3"><div><p className="page-eyebrow flex items-center gap-2"><ReceiptText size={13} /> История кошелька</p><h2 className="mt-2 text-2xl font-semibold">Все операции</h2><p className="mt-2 text-xs text-nova-muted">Всего операций: {ledger.totalTransactions.toLocaleString("ru-RU")}</p></div><div className="text-xs text-nova-muted">Страница {ledger.page} из {ledger.totalPages}</div></div>
      <div className="data-card overflow-hidden"><div className="divide-y divide-white/[0.05]">{ledger.transactions.map((transaction) => <TransactionRow key={transaction.id} transaction={transaction} />)}{ledger.transactions.length === 0 && <div className="p-16 text-center"><Coins className="mx-auto text-nova-muted" size={24} /><div className="mt-3 text-sm text-nova-muted">Операций пока нет. Первые кредиты можно получить в Typing Defense или за 20 WPM.</div></div>}</div></div>
      {ledger.totalPages > 1 && <nav className="mt-4 flex items-center justify-end gap-2">{ledger.page > 1 ? <Link href={`?page=${ledger.page - 1}#history`} className="nova-button-secondary"><ChevronLeft size={15} /> Назад</Link> : <span className="nova-button-secondary cursor-not-allowed opacity-40"><ChevronLeft size={15} /> Назад</span>}<span className="px-2 text-xs text-nova-muted">{ledger.page} / {ledger.totalPages}</span>{ledger.page < ledger.totalPages ? <Link href={`?page=${ledger.page + 1}#history`} className="nova-button-secondary">Дальше <ChevronRight size={15} /></Link> : <span className="nova-button-secondary cursor-not-allowed opacity-40">Дальше <ChevronRight size={15} /></span>}</nav>}
    </section>
  </main></div>;
}

function TransactionRow({ transaction }: { transaction: CreditTransaction }) {
  const positive = transaction.amount >= 0;
  return <div className="grid gap-3 px-4 py-4 sm:grid-cols-[auto_1fr_auto] sm:items-center sm:px-5"><span className={categoryIconClass(transaction.category)}>{categoryIcon(transaction.category)}</span><div><div className="text-sm font-semibold">{transaction.title}</div><div className="mt-1 text-[10px] leading-5 text-nova-muted">{transaction.details}</div><div className="mt-1 text-[9px] text-nova-muted">{formatDate(transaction.createdAt)}</div></div><div className={positive ? "text-right text-base font-semibold text-emerald-300" : "text-right text-base font-semibold text-rose-300"}>{positive ? "+" : "−"}{Math.abs(transaction.amount).toLocaleString("ru-RU")}</div></div>;
}

function categoryIcon(category: CreditTransactionCategory) {
  if (category === "purchase") return <ShoppingBag size={16} />;
  if (category === "mission") return <Gamepad2 size={16} />;
  return <Trophy size={16} />;
}

function categoryIconClass(category: CreditTransactionCategory) {
  if (category === "purchase") return "grid h-9 w-9 place-items-center rounded-xl bg-rose-300/[0.08] text-rose-200";
  if (category === "mission") return "grid h-9 w-9 place-items-center rounded-xl bg-cyan-300/[0.08] text-cyan-200";
  return "grid h-9 w-9 place-items-center rounded-xl bg-nova-accent/[0.08] text-nova-accent";
}

function WalletStat({ value, label, accent = false }: { value: string; label: string; accent?: boolean }) { return <div className="data-card p-5"><div className={accent ? "text-2xl font-semibold text-emerald-300" : "text-2xl font-semibold text-rose-200"}>{value}</div><div className="mt-2 text-[9px] uppercase tracking-wider text-nova-muted">{label}</div></div>; }

function RuleCard({ icon, title, subtitle, children }: { icon: React.ReactNode; title: string; subtitle: string; children: React.ReactNode }) { return <div className="data-card p-5 sm:p-6"><div className="flex gap-3"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-nova-accent/15 bg-nova-accent/[0.07] text-nova-accent">{icon}</span><div><h3 className="font-semibold">{title}</h3><p className="mt-1 text-[10px] leading-5 text-nova-muted">{subtitle}</p></div></div><div className="mt-5">{children}</div></div>; }

function RuleRows({ rows }: { rows: Array<{ label: React.ReactNode; value: string }> }) { return <div className="divide-y divide-white/[0.05]">{rows.map((row, index) => <div key={index} className="flex items-center justify-between gap-4 py-2 text-xs"><span className="text-nova-muted">{row.label}</span><span className="shrink-0 font-semibold text-nova-accent">{row.value}</span></div>)}</div>; }

function positivePage(value: string | string[] | undefined) { const parsed = Number(Array.isArray(value) ? value[0] : value); return Number.isSafeInteger(parsed) && parsed > 0 ? Math.min(parsed, 10_000) : 1; }

function formatDate(value: Date) { return new Intl.DateTimeFormat("ru-RU", { timeZone: "Asia/Tashkent", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(value); }
