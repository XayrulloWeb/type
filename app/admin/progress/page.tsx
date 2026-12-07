import Link from "next/link";
import { Award, BellRing, CheckCircle2, CircleAlert, Clock3, Flame, Medal, ShieldCheck, Sparkles, TrendingUp, Trophy } from "lucide-react";
import { requireSuperAdminPage } from "@/lib/admin";
import { buildProgressInsights, getSchoolProgressRecords } from "@/lib/student-progress";
import { verifyTypingRecord } from "@/app/admin/progress/actions";

export default async function AdminProgressPage() {
  await requireSuperAdminPage();
  const records = await getSchoolProgressRecords();
  const insights = buildProgressInsights(records);
  const active = records.filter((record) => !record.user.archivedAt && record.tests > 0);
  const breakthroughs = [...records].filter((record) => record.tests >= 10).sort((a, b) => b.growthMultiplier - a.growthMultiplier || b.growthWpm - a.growthWpm).slice(0, 12);
  const candidates = [...active].sort((a, b) => b.bestWpm - a.bestWpm).slice(0, 24);
  const verified = records.filter((record) => record.verifiedWpm > 0).sort((a, b) => b.verifiedWpm - a.verifiedWpm);
  const mostPersistent = [...records].filter((record) => record.practice.validTests > 0).sort((a, b) => b.practice.validTests - a.practice.validTests || b.practice.practiceSeconds - a.practice.practiceSeconds).slice(0, 15);

  return <div>
    <p className="page-eyebrow">Progress intelligence</p>
    <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
      <div><h1 className="page-title">Развитие и таланты</h1><p className="page-subtitle">Прорывы, контрольные проверки, персональные цели и сигналы, требующие внимания.</p></div>
      <Link href="/records" className="nova-button-secondary"><Medal size={15} /> Открыть рекорды школы</Link>
    </div>

    <section className="mt-8 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <Summary icon={<TrendingUp size={18} />} value={breakthroughs.filter((item) => item.growthMultiplier >= 2).length} label="рост в 2 раза и выше" />
      <Summary icon={<ShieldCheck size={18} />} value={verified.length} label="подтверждённых учеников" />
      <Summary icon={<BellRing size={18} />} value={insights.length} label="умных уведомлений" />
      <Summary icon={<Award size={18} />} value={records.filter((item) => item.diplomaEligible).length} label="доступных дипломов" />
    </section>

    <section className="mt-10">
      <div className="mb-4 flex items-center gap-3"><Trophy className="text-nova-accent" size={20} /><div><h2 className="text-xl font-semibold">Самые упорные ученики</h2><p className="mt-1 text-xs text-nova-muted">Только тесты от 15 секунд, с точностью от 70% и без аннулирования. Награды за 50–2 000 тестов начисляются один раз.</p></div></div>
      <div className="data-card overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead className="border-b border-white/[0.06] text-[9px] uppercase tracking-wider text-nova-muted"><tr><th className="p-4">Ученик</th><th className="p-4">Звание опыта</th><th className="p-4 text-right">Честные тесты</th><th className="p-4 text-right">Часы</th><th className="p-4 text-right">Лучшая серия</th><th className="p-4 text-right">Следующая цель</th></tr></thead><tbody className="divide-y divide-white/[0.05]">{mostPersistent.map((item) => <tr key={item.user.id}><td className="p-4"><Link href={`/admin/students/${item.user.id}`} className="font-semibold hover:text-nova-accent">{item.user.firstName} {item.user.lastName}</Link><div className="mt-1 text-[10px] text-nova-muted">{item.user.class?.name ?? "—"}{item.user.archivedAt ? " · архив" : ""}</div></td><td className="p-4 text-cyan-200">{item.practice.title}</td><td className="p-4 text-right font-semibold text-nova-accent">{item.practice.validTests.toLocaleString("ru-RU")}</td><td className="p-4 text-right">{item.practice.practiceHours.toLocaleString("ru-RU")}</td><td className="p-4 text-right"><span className="inline-flex items-center gap-1"><Flame size={13} className="text-orange-300" />{item.practice.longestStreak}</span></td><td className="p-4 text-right text-nova-muted">{item.practice.nextTestMilestone?.threshold.toLocaleString("ru-RU") ?? "получено всё"}</td></tr>)}</tbody></table></div>
    </section>

    <section className="mt-8">
      <div className="mb-4 flex items-center gap-3"><BellRing className="text-nova-accent" size={20} /><div><h2 className="text-xl font-semibold">Умные уведомления</h2><p className="mt-1 text-xs text-nova-muted">Сигналы рассчитываются по актуальным данным, а не создают лишние записи в базе.</p></div></div>
      <div className="grid gap-3 lg:grid-cols-2">{insights.slice(0, 20).map((item) => <Link key={item.id} href={`/admin/students/${item.studentId}`} className="data-card group flex gap-4 p-4 transition hover:border-nova-accent/20 hover:bg-nova-accent/[0.025]">
        <span className={item.kind === "warning" ? "grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-amber-400/10 text-amber-300" : item.kind === "success" ? "grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-400/10 text-emerald-300" : "grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-cyan-400/10 text-cyan-200"}>{item.kind === "warning" ? <CircleAlert size={18} /> : item.kind === "success" ? <Sparkles size={18} /> : <Clock3 size={18} />}</span>
        <span><span className="block text-sm font-semibold">{item.title}</span><span className="mt-1 block text-xs leading-5 text-nova-muted">{item.message}</span></span>
      </Link>)}</div>
    </section>

    <section className="mt-10">
      <div className="mb-4"><h2 className="text-xl font-semibold">Главные прорывы</h2><p className="mt-1 text-xs text-nova-muted">Первый реальный засчитанный Easy-тест против последних десяти. Ручное значение используется только до первого теста.</p></div>
      <div className="data-card overflow-x-auto"><table className="w-full min-w-[800px] text-left text-sm"><thead className="border-b border-white/[0.06] text-[9px] uppercase tracking-wider text-nova-muted"><tr><th className="p-4">Ученик</th><th className="p-4">Звание</th><th className="p-4 text-right">Начало</th><th className="p-4 text-right">Стабильная</th><th className="p-4 text-right">Рост</th><th className="p-4 text-right">Рекорд</th><th className="p-4 text-right">Проверено</th></tr></thead><tbody className="divide-y divide-white/[0.05]">{breakthroughs.map((item) => <tr key={item.user.id}><td className="p-4"><Link href={`/admin/students/${item.user.id}`} className="font-semibold hover:text-nova-accent">{item.user.firstName} {item.user.lastName}</Link><div className="mt-1 text-[10px] text-nova-muted">{item.user.class?.name ?? "—"} · {item.tests} тестов</div></td><td className="p-4 text-nova-accent">{item.title}</td><td className="p-4 text-right"><div>{item.initialWpm}</div><div className="mt-1 text-[8px] uppercase tracking-wider text-nova-muted">{item.initialWpmSource === "admin" ? "вручную" : "1-й тест"}</div></td><td className="p-4 text-right font-semibold">{item.stableWpm}</td><td className="p-4 text-right text-emerald-300">{item.growthMultiplier.toFixed(2)}×</td><td className="p-4 text-right">{item.bestWpm}</td><td className="p-4 text-right">{item.verifiedWpm || "—"}</td></tr>)}</tbody></table></div>
    </section>

    <section className="mt-10">
      <div className="mb-4"><h2 className="text-xl font-semibold">Подтвердить контрольный тест</h2><p className="mt-1 text-xs text-nova-muted">После очной проверки результат получит официальный знак. 50+ WPM выдаёт звание «Легенда школы» и 1 000 кредитов один раз.</p></div>
      <div className="grid gap-3 xl:grid-cols-2">{candidates.map((item) => <form action={verifyTypingRecord} key={item.user.id} className="data-card p-5">
        <input type="hidden" name="userId" value={item.user.id} />
        <div className="flex items-start justify-between gap-4"><div><div className="font-semibold">{item.user.firstName} {item.user.lastName}</div><div className="mt-1 text-[10px] text-nova-muted">{item.user.class?.name ?? "—"} · рекорд {item.bestWpm} · стабильная {item.stableWpm}</div></div>{item.verifiedWpm > 0 && <span className="nova-badge inline-flex items-center gap-1"><CheckCircle2 size={11} /> {item.verifiedWpm} WPM</span>}</div>
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4"><label className="text-[9px] uppercase tracking-wider text-nova-muted">WPM<input name="wpm" type="number" min="1" max="250" required defaultValue={Math.round(item.stableWpm || item.bestWpm)} className="nova-input mt-1 !min-h-10" /></label><label className="text-[9px] uppercase tracking-wider text-nova-muted">Секунды<input name="duration" type="number" min="15" max="900" required defaultValue="60" className="nova-input mt-1 !min-h-10" /></label><label className="text-[9px] uppercase tracking-wider text-nova-muted">Язык<select name="language" className="nova-input mt-1 !min-h-10"><option value="en">EN</option><option value="ru">RU</option></select></label><label className="text-[9px] uppercase tracking-wider text-nova-muted">Сложность<select name="difficulty" className="nova-input mt-1 !min-h-10"><option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option></select></label></div>
        <div className="mt-3 flex gap-2"><input name="notes" placeholder="Комментарий к проверке" className="nova-input !min-h-10 flex-1" /><button className="nova-button !min-h-10"><ShieldCheck size={14} /> Подтвердить</button></div>
      </form>)}</div>
    </section>
  </div>;
}

function Summary({ icon, value, label }: { icon: React.ReactNode; value: string | number; label: string }) {
  return <div className="data-card p-5"><span className="grid h-10 w-10 place-items-center rounded-xl border border-nova-accent/15 bg-nova-accent/[0.07] text-nova-accent">{icon}</span><div className="mt-5 text-3xl font-semibold">{value}</div><div className="mt-1 text-[9px] uppercase tracking-wider text-nova-muted">{label}</div></div>;
}
