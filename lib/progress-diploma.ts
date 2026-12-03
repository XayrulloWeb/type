import fontkit from "@pdf-lib/fontkit";
import { degrees, PDFDocument, type PDFFont, type PDFPage, rgb } from "pdf-lib";

interface ProgressDiplomaInput {
  firstName: string;
  lastName: string;
  className: string;
  initialWpm: number;
  stableWpm: number;
  bestWpm: number;
  verifiedWpm: number;
  verifiedAt: Date;
  regularFontBytes: Uint8Array;
  boldFontBytes: Uint8Array;
}

const WIDTH = 842;
const HEIGHT = 595;
const colors = {
  paper: rgb(0.984, 0.973, 0.935),
  paperWarm: rgb(0.953, 0.929, 0.852),
  ink: rgb(0.035, 0.062, 0.071),
  navy: rgb(0.025, 0.068, 0.083),
  navySoft: rgb(0.052, 0.118, 0.136),
  gold: rgb(0.84, 0.63, 0.16),
  goldLight: rgb(0.95, 0.79, 0.33),
  emerald: rgb(0.08, 0.48, 0.36),
  muted: rgb(0.36, 0.39, 0.39),
  white: rgb(1, 1, 1),
};

function centered(page: PDFPage, text: string, y: number, size: number, font: PDFFont, color = colors.ink, left = 0, width = WIDTH) {
  page.drawText(text, { x: left + (width - font.widthOfTextAtSize(text, size)) / 2, y, size, font, color });
}

function fit(font: PDFFont, text: string, maximumWidth: number, initial: number, minimum = 16) {
  let size = initial;
  while (size > minimum && font.widthOfTextAtSize(text, size) > maximumWidth) size -= 0.5;
  return size;
}

function tracked(page: PDFPage, text: string, centerX: number, y: number, size: number, spacing: number, font: PDFFont, color: ReturnType<typeof rgb>) {
  const characters = Array.from(text);
  const width = font.widthOfTextAtSize(text, size) + Math.max(0, characters.length - 1) * spacing;
  let x = centerX - width / 2;
  for (const character of characters) {
    page.drawText(character, { x, y, size, font, color });
    x += font.widthOfTextAtSize(character, size) + spacing;
  }
}

function metric(page: PDFPage, x: number, value: string, label: string, bold: PDFFont) {
  page.drawRectangle({ x, y: 114, width: 145, height: 62, color: colors.paper, borderColor: rgb(0.82, 0.76, 0.6), borderWidth: 0.8 });
  page.drawRectangle({ x, y: 114, width: 4, height: 62, color: colors.gold });
  page.drawText(value, { x: x + 17, y: 139, size: 20, font: bold, color: colors.ink });
  page.drawText(label, { x: x + 17, y: 124, size: 7, font: bold, color: colors.muted });
}

function corner(page: PDFPage, x: number, y: number, horizontal: number, vertical: number) {
  page.drawLine({ start: { x, y }, end: { x: x + horizontal * 44, y }, thickness: 2.3, color: colors.gold });
  page.drawLine({ start: { x, y }, end: { x, y: y + vertical * 44 }, thickness: 2.3, color: colors.gold });
  page.drawCircle({ x: x + horizontal * 9, y: y + vertical * 9, size: 2.2, color: colors.gold });
}

export async function createProgressDiploma(input: ProgressDiplomaInput) {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  pdf.setTitle(`Диплом за прорыв - ${input.firstName} ${input.lastName}`);
  pdf.setAuthor("NOVA TYPE");
  pdf.setSubject("Подтверждённый прогресс ученика");
  pdf.setCreator("NOVA TYPE School Platform");
  const regular = await pdf.embedFont(input.regularFontBytes);
  const bold = await pdf.embedFont(input.boldFontBytes);
  const page = pdf.addPage([WIDTH, HEIGHT]);

  page.drawRectangle({ x: 0, y: 0, width: WIDTH, height: HEIGHT, color: colors.paperWarm });
  page.drawRectangle({ x: 15, y: 15, width: WIDTH - 30, height: HEIGHT - 30, color: colors.paper, borderColor: colors.gold, borderWidth: 2.5 });
  page.drawRectangle({ x: 22, y: 22, width: WIDTH - 44, height: HEIGHT - 44, borderColor: colors.navy, borderWidth: 0.7 });
  corner(page, 29, 29, 1, 1); corner(page, WIDTH - 29, 29, -1, 1); corner(page, 29, HEIGHT - 29, 1, -1); corner(page, WIDTH - 29, HEIGHT - 29, -1, -1);

  page.drawRectangle({ x: 29, y: 452, width: WIDTH - 58, height: 114, color: colors.navy });
  page.drawRectangle({ x: 29, y: 448, width: WIDTH - 58, height: 4, color: colors.gold });
  page.drawCircle({ x: 77, y: 509, size: 28, color: colors.gold });
  page.drawCircle({ x: 77, y: 509, size: 22, color: colors.navy, borderColor: colors.goldLight, borderWidth: 1 });
  centered(page, "N", 498, 29, bold, colors.goldLight, 49, 56);
  page.drawText("NOVA TYPE", { x: 116, y: 518, size: 20, font: bold, color: colors.white });
  page.drawText("ШКОЛА СКОРОСТНОЙ ПЕЧАТИ", { x: 116, y: 496, size: 8, font: bold, color: colors.goldLight });
  page.drawText("ПОДТВЕРЖДЁННОЕ ДОСТИЖЕНИЕ", { x: 614, y: 511, size: 8, font: bold, color: colors.goldLight });
  page.drawText(`${input.className} · NOVA SCHOOL`, { x: 614, y: 490, size: 8, font: regular, color: colors.white });

  tracked(page, "ДИПЛОМ ЗА ПРОРЫВ", WIDTH / 2, 408, 27, 1.25, bold, colors.ink);
  tracked(page, "ИСКЛЮЧИТЕЛЬНЫЙ ПРОГРЕСС", WIDTH / 2, 383, 9, 1.45, bold, colors.gold);

  page.drawRectangle({ x: 93, y: 213, width: 27, height: 57, color: colors.gold, rotate: degrees(-8) });
  page.drawRectangle({ x: 135, y: 213, width: 27, height: 57, color: colors.goldLight, rotate: degrees(8) });
  page.drawCircle({ x: 127, y: 290, size: 61, color: colors.paperWarm, borderColor: colors.gold, borderWidth: 4 });
  page.drawCircle({ x: 127, y: 290, size: 49, color: colors.navy, borderColor: colors.goldLight, borderWidth: 1 });
  centered(page, `${input.initialWpm}`, 299, 18, bold, colors.white, 78, 98);
  centered(page, "→", 279, 15, bold, colors.goldLight, 78, 98);
  centered(page, `${input.stableWpm}`, 257, 20, bold, colors.white, 78, 98);

  const contentLeft = 235;
  const contentWidth = 550;
  tracked(page, "НАГРАЖДАЕТСЯ", contentLeft + contentWidth / 2, 345, 8.5, 1.6, bold, colors.muted);
  const fullName = `${input.firstName} ${input.lastName}`.trim();
  centered(page, fullName, 301, fit(bold, fullName, contentWidth - 20, 34, 19), bold, colors.ink, contentLeft, contentWidth);
  page.drawLine({ start: { x: contentLeft + 55, y: 287 }, end: { x: contentLeft + contentWidth - 55, y: 287 }, thickness: 1, color: colors.gold });
  centered(page, input.className, 268, 11, bold, colors.muted, contentLeft, contentWidth);
  centered(page, "за исключительный рост скорости печати, настойчивость", 230, 11, regular, colors.ink, contentLeft, contentWidth);
  centered(page, "и результат, подтверждённый на контрольном тесте", 210, 11, regular, colors.ink, contentLeft, contentWidth);

  metric(page, 263, `${input.initialWpm} WPM`, "НАЧАЛЬНАЯ СКОРОСТЬ", bold);
  metric(page, 424, `${input.stableWpm} WPM`, "СТАБИЛЬНАЯ СКОРОСТЬ", bold);
  metric(page, 585, `${input.verifiedWpm} WPM`, "ПОДТВЕРЖДЕНО", bold);

  const date = new Intl.DateTimeFormat("ru-RU", { day: "2-digit", month: "long", year: "numeric" }).format(input.verifiedAt);
  page.drawText("ДАТА ПОДТВЕРЖДЕНИЯ", { x: 55, y: 83, size: 7, font: bold, color: colors.muted });
  page.drawText(date, { x: 55, y: 63, size: 10, font: bold, color: colors.ink });
  page.drawLine({ start: { x: 453, y: 70 }, end: { x: 600, y: 70 }, thickness: 0.8, color: colors.muted });
  centered(page, "ПРЕПОДАВАТЕЛЬ", 52, 6.5, bold, colors.muted, 443, 167);
  page.drawLine({ start: { x: 635, y: 70 }, end: { x: 782, y: 70 }, thickness: 0.8, color: colors.muted });
  centered(page, "ДИРЕКТОР ШКОЛЫ", 52, 6.5, bold, colors.muted, 625, 167);
  page.drawCircle({ x: 617, y: 70, size: 15, color: colors.paper, borderColor: colors.gold, borderWidth: 1 });
  centered(page, "N", 65, 14, bold, colors.gold, 602, 30);
  centered(page, "NOVA TYPE · VERIFIED BREAKTHROUGH", 28, 6.5, bold, colors.muted);

  return pdf.save();
}
