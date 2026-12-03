import { readFile } from "node:fs/promises";
import path from "node:path";
import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { createProgressDiploma } from "@/lib/progress-diploma";
import { getStudentProgress } from "@/lib/student-progress";

export async function GET(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const current = await prisma.user.findUnique({ where: { id: session.user.id }, select: { role: true, isActive: true, archivedAt: true } });
  if (!current?.isActive || current.archivedAt) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const requestedId = new URL(request.url).searchParams.get("studentId");
  const userId = current.role === "SUPER_ADMIN" && requestedId ? requestedId : session.user.id;
  const progress = await getStudentProgress(userId);
  if (!progress || progress.user.role !== "STUDENT") return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!progress.snapshot.diplomaEligible || !progress.snapshot.verifiedRecord) return NextResponse.json({ error: "Диплом станет доступен после двукратного роста и контрольного теста." }, { status: 409 });

  const fontDirectory = path.join(process.cwd(), "node_modules", "dejavu-fonts-ttf", "ttf");
  const [regularFontBytes, boldFontBytes] = await Promise.all([
    readFile(path.join(fontDirectory, "DejaVuSans.ttf")),
    readFile(path.join(fontDirectory, "DejaVuSans-Bold.ttf")),
  ]);
  const bytes = await createProgressDiploma({
    firstName: progress.user.firstName,
    lastName: progress.user.lastName,
    className: progress.user.class?.name ?? "NOVA TYPE",
    initialWpm: progress.snapshot.initialWpm,
    stableWpm: progress.snapshot.stableWpm,
    bestWpm: progress.snapshot.bestWpm,
    verifiedWpm: progress.snapshot.verifiedWpm,
    verifiedAt: progress.snapshot.verifiedRecord.createdAt,
    regularFontBytes,
    boldFontBytes,
  });
  const filename = encodeURIComponent(`Диплом-за-прорыв-${progress.user.firstName}-${progress.user.lastName}.pdf`);
  const body = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  return new NextResponse(body, { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename*=UTF-8''${filename}` } });
}
