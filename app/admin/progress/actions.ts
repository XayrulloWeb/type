"use server";

import { revalidatePath } from "next/cache";
import { adminActivity } from "@/lib/activity";
import { requireSuperAdmin } from "@/lib/admin";
import { prisma } from "@/lib/db";
import { syncStudentProgress } from "@/lib/student-progress";

export async function verifyTypingRecord(formData: FormData) {
  const session = await requireSuperAdmin();
  if (!session) return;
  const userId = String(formData.get("userId") ?? "");
  const wpm = Math.round(Number(formData.get("wpm")));
  const duration = Math.round(Number(formData.get("duration")));
  const language = String(formData.get("language") ?? "");
  const difficulty = String(formData.get("difficulty") ?? "");
  const notes = String(formData.get("notes") ?? "").trim().slice(0, 500);
  if (!/^[0-9a-f-]{36}$/i.test(userId) || !Number.isFinite(wpm) || wpm < 1 || wpm > 250 || !Number.isFinite(duration) || duration < 15 || duration > 900) return;
  if (!["ru", "en"].includes(language) || !["easy", "medium", "hard"].includes(difficulty)) return;
  const student = await prisma.user.findFirst({ where: { id: userId, role: "STUDENT" }, select: { id: true, username: true, firstName: true, lastName: true } });
  if (!student) return;

  await prisma.$transaction(async (transaction) => {
    const record = await transaction.verifiedTypingRecord.create({
      data: { userId, wpm, duration, language, difficulty, notes: notes || null, verifiedById: session.user.id, verifiedByUsername: session.user.username },
    });
    await transaction.adminActivity.create({ data: adminActivity(session.user, {
      action: "progress.record_verified",
      entityType: "verifiedTypingRecord",
      entityId: record.id,
      description: `Подтвердил ${wpm} WPM ученику ${student.username} (${language.toUpperCase()} · ${difficulty} · ${duration} сек.).`,
      metadata: { studentId: userId, wpm, duration, language, difficulty },
    }) });
  });
  await syncStudentProgress(userId);
  revalidatePath("/admin/progress");
  revalidatePath(`/admin/students/${userId}`);
  revalidatePath("/records");
  revalidatePath("/profile");
  revalidatePath("/games");
  revalidatePath("/games/shop");
}
