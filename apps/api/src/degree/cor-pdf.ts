// Dependency-free A4 renderer for the Certificate of Registration.
import { deflateSync } from "node:zlib";
import { buildCorBarcodeValue } from "../applications/admissions-engine";
import { CODE128, HELVETICA_BOLD_WIDTHS, HELVETICA_WIDTHS, OCS_CREST, PMC_EMBLEM } from "./cor-assets";

export type CorSubject = { code: string; title: string; units: number };
export type CorPdfData = {
  certificateNo: string; verificationCode: string; verifyUrl: string; issuedAt: Date;
  cadetNumber: string; robloxUsername: string; age: number; rank: string; unit: string; position: string;
  program: string; course: string; phase: string; batch: string; enrolledAt: Date;
  subjects: CorSubject[];
};

const PAGE_W = 595.28, PAGE_H = 841.89, LEFT = 51, WIDTH = 493;
const MAROON = "#69121e", GOLD = "#b08a45", CREAM = "#f7f1e4", INK = "#2b0f14", GREY = "#6b6b6b", LINE = "#d9d2c3";

const CP1252: Record<string, number> = { "€": 0x80, "‘": 0x91, "’": 0x92, "“": 0x93, "”": 0x94, "•": 0x95, "–": 0x96, "—": 0x97 };
const encode = (text: string) => Array.from(text, (ch) => {
  const code = ch.charCodeAt(0);
  return CP1252[ch] ?? ((code >= 32 && code < 127) || (code >= 160 && code < 256) ? code : 63);
});
const measure = (text: string, size: number, bold: boolean) => {
  const widths = bold ? HELVETICA_BOLD_WIDTHS : HELVETICA_WIDTHS;
  return encode(text).reduce((sum, code) => sum + (widths[code - 32] ?? 556), 0) * size / 1000;
};
const rgb = (hex: string) => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(3)).join(" ");
const n = (value: number) => Number(value.toFixed(2));
export const formatCorDate = (date: Date) =>
  date.toLocaleDateString("en-GB", { day: "2-digit", month: "long", year: "numeric", timeZone: "Asia/Manila" });

// All coordinates are measured from the top-left corner.
class Page {
  ops: string[] = [];
  rect(x: number, y: number, w: number, h: number, fill?: string, stroke?: string) {
    if (fill) this.ops.push(`${rgb(fill)} rg ${n(x)} ${n(PAGE_H - y - h)} ${n(w)} ${n(h)} re f`);
    if (stroke) this.ops.push(`${rgb(stroke)} RG 0.7 w ${n(x)} ${n(PAGE_H - y - h)} ${n(w)} ${n(h)} re S`);
  }
  text(value: string, x: number, y: number, options: { size?: number; bold?: boolean; color?: string; width?: number; center?: boolean } = {}) {
    const { bold = false, color = INK, width, center } = options;
    let size = options.size ?? 8;
    if (width) while (size > 5 && measure(value, size, bold) > width) size -= 0.25;
    let shown = value;
    if (width) while (shown.length > 1 && measure(shown, size, bold) > width) shown = `${shown.slice(0, -2)}…`.replace("…", ".");
    const start = center && width ? x + (width - measure(shown, size, bold)) / 2 : x;
    const hex = encode(shown).map((code) => code.toString(16).padStart(2, "0")).join("");
    this.ops.push(`BT /${bold ? "F2" : "F1"} ${n(size)} Tf ${rgb(color)} rg ${n(start)} ${n(PAGE_H - y)} Td <${hex}> Tj ET`);
  }
  image(name: string, x: number, y: number, w: number, h: number) {
    this.ops.push(`q ${n(w)} 0 0 ${n(h)} ${n(x)} ${n(PAGE_H - y - h)} cm /${name} Do Q`);
  }
  // The crest file has a black background, so only its circular crest is shown.
  crest(x: number, y: number, diameter: number) {
    const size = diameter / 0.824, cx = x + diameter / 2, cy = PAGE_H - y - diameter / 2, r = diameter / 2, k = r * 0.5523;
    this.ops.push(`q ${n(cx + r)} ${n(cy)} m ${n(cx + r)} ${n(cy + k)} ${n(cx + k)} ${n(cy + r)} ${n(cx)} ${n(cy + r)} c ${n(cx - k)} ${n(cy + r)} ${n(cx - r)} ${n(cy + k)} ${n(cx - r)} ${n(cy)} c ${n(cx - r)} ${n(cy - k)} ${n(cx - k)} ${n(cy - r)} ${n(cx)} ${n(cy - r)} c ${n(cx + k)} ${n(cy - r)} ${n(cx + r)} ${n(cy - k)} ${n(cx + r)} ${n(cy)} c W n ${n(size)} 0 0 ${n(size)} ${n(cx - size * 0.504)} ${n(cy - size * 0.491)} cm /Crest Do Q`);
  }
  barcode(value: string, y: number, height: number) {
    const bars = encodeCode128B(value);
    const modules = Array.from(bars).reduce((sum, digit) => sum + Number(digit), 0);
    const unit = Math.min(1.1, (WIDTH - 40) / modules);
    let x = (PAGE_W - modules * unit) / 2;
    Array.from(bars).forEach((digit, i) => {
      if (i % 2 === 0) this.rect(x, y, Number(digit) * unit, height, "#000000");
      x += Number(digit) * unit;
    });
  }
}

export function encodeCode128B(value: string): string {
  const sanitized = Array.from(value, (ch) => {
    const code = ch.charCodeAt(0);
    return code >= 32 && code <= 126 ? code - 32 : 63 - 32;
  });
  const symbols = [104, ...sanitized];
  const check = symbols.reduce((sum, symbol, i) => sum + symbol * (i || 1), 0) % 103;
  return [...symbols, check, 106].map((symbol) => CODE128[symbol]!).join("");
}

export function renderCorPdf(data: CorPdfData): Buffer {
  const pages: Page[] = [];
  let page!: Page, y = 0;
  const newPage = () => {
    page = new Page(); pages.push(page);
    page.rect(25, 25, PAGE_W - 50, PAGE_H - 57, undefined, MAROON);
    page.rect(31, 31, PAGE_W - 62, PAGE_H - 69, undefined, GOLD);
    page.text("PMC | OFFICER CANDIDATE SCHOOL  •  ROBLOX ROLEPLAY  •  NOT AN OFFICIAL DOCUMENT", 25, PAGE_H - 17, { size: 6.5, bold: true, color: MAROON, width: PAGE_W - 50, center: true });
    y = 45;
  };
  const section = (title: string) => {
    page.rect(LEFT, y, WIDTH, 20, MAROON);
    page.text(title, LEFT + 9, y + 13, { size: 8, bold: true, color: "#ffffff" });
    y += 23;
  };
  const fields = (cells: [string, string][], widths: number[], height = 39) => {
    let x = LEFT;
    cells.forEach(([label, value], i) => {
      const w = widths[i]!;
      page.rect(x, y, w, height, undefined, LINE);
      page.text(label, x + 9, y + 17, { size: 6, bold: true, color: GREY, width: w - 18 });
      page.text(value || "—", x + 9, y + 27, { size: 8, bold: true, width: w - 18 });
      x += w;
    });
    y += height;
  };

  newPage();
  page.crest(58, 54, 62);
  page.image("Emblem", PAGE_W - 156, 45, 105, 105 * PMC_EMBLEM.height / PMC_EMBLEM.width);
  ["REPUBLIC OF THE PHILIPPINES", "PHILIPPINE MARINE CORPS", "OFFICER CANDIDATE SCHOOL"].forEach((line, i) =>
    page.text(line, 130, 59 + i * 10, { size: 8, bold: true, color: MAROON, width: 335, center: true }));
  page.text("CERTIFICATE OF REGISTRATION", 125, 104, { size: 16.5, bold: true, color: MAROON, width: 315, center: true });
  page.text("OFFICIAL CADET ENROLLMENT RECORD • FICTIONAL ROBLOX SIMULATION", 125, 115, { size: 8, color: GREY, width: 315, center: true });
  y = 132;
  page.rect(LEFT, y, WIDTH, 29, CREAM, GOLD);
  page.rect(LEFT + WIDTH / 2, y, 0.5, 29, GOLD);
  [["CERTIFICATE NO.", data.certificateNo], ["DATE ISSUED", formatCorDate(data.issuedAt).toUpperCase()]].forEach(([label, value], i) => {
    page.text(label!, LEFT + 9 + i * WIDTH / 2, y + 12, { size: 6, bold: true, color: GREY });
    page.text(value!, LEFT + 9 + i * WIDTH / 2, y + 22, { size: 8, bold: true });
  });
  y += 36;

  section("01 CADET INFORMATION");
  fields([["CADET ID", data.cadetNumber], ["ROBLOX USERNAME", data.robloxUsername], ["AGE", String(data.age)]], [164, 204, 125]);
  fields([["RANK", data.rank], ["UNIT / DIVISION", data.unit], ["POSITION", data.position]], [164, 204, 125]);
  y += 6;
  section("02 ACADEMIC REGISTRATION");
  const total = data.subjects.reduce((sum, subject) => sum + subject.units, 0);
  fields([["PROGRAM", data.program], ["COURSE", data.course], ["TRAINING PHASE", data.phase]], [164, 164, 165]);
  fields([["CADET BATCH", data.batch], ["DATE ENROLLED", formatCorDate(data.enrolledAt)], ["ACADEMIC LOAD", `${total} Total Units`]], [164, 164, 165]);
  y += 6;

  const columns = [37, 90, 306, 60];
  const row = (values: string[], options: { header?: boolean; total?: boolean } = {}) => {
    const height = options.header ? 23 : 24;
    let x = LEFT;
    values.forEach((value, i) => {
      page.rect(x, y, columns[i]!, height, options.header ? MAROON : options.total ? CREAM : undefined, LINE);
      page.text(value, x + 6, y + 15, { size: 7, bold: Boolean(options.header || options.total), color: options.header ? "#ffffff" : INK, width: columns[i]! - 12 });
      x += columns[i]!;
    });
    y += height;
  };
  const tableHead = () => { section("03 REGISTERED SUBJECTS"); row(["NO.", "SUBJECT CODE", "SUBJECT TITLE", "UNITS"], { header: true }); };
  tableHead();
  data.subjects.forEach((subject, i) => {
    if (y > 760) { newPage(); tableHead(); }
    row([String(i + 1), subject.code, subject.title, String(subject.units)]);
  });
  row(["", "", "TOTAL ACADEMIC UNITS", String(total)], { total: true });
  y += 7;

  if (y > 600) newPage();
  section("04 CERTIFICATE VALIDATION");
  page.rect(LEFT, y, WIDTH, 70, undefined, GOLD);
  page.rect(238, y, 0.5, 70, GOLD); page.rect(391, y, 0.5, 70, GOLD);
  page.text("CADET ID & VERIFICATION CODE", LEFT + 9, y + 17, { size: 6, bold: true, color: GREY });
  page.text(`${data.cadetNumber} • ${data.verificationCode}`, LEFT + 9, y + 31, { size: 7.5, bold: true, width: 172 });
  page.text("Verify this certificate at:", LEFT + 9, y + 45, { size: 6, color: GREY });
  page.text(data.verifyUrl, LEFT + 9, y + 55, { size: 6, color: MAROON, width: 172 });
  [["REGISTRAR", 247], ["COMMANDANT", 400]].forEach(([label, x]) => {
    page.text(String(label), Number(x), y + 18, { size: 6, bold: true, color: GREY });
    page.rect(Number(x), y + 47, 98, 0.5, GREY);
    page.text("Authorized signature", Number(x), y + 55, { size: 6, color: GREY });
  });
  y += 78;
  const barcodePayload = buildCorBarcodeValue(data.cadetNumber, data.verificationCode);
  page.barcode(barcodePayload, y, 30);
  page.text(`CADET ID: ${data.cadetNumber}  •  VERIFICATION: ${data.verificationCode}`, LEFT, y + 40, { size: 6.5, bold: true, color: INK, width: WIDTH, center: true });
  y += 54;
  ["NOTICE: This certificate belongs to the fictional PMC | Officer Candidate School Roblox simulation. It is not a real-world",
    "college credential, government-issued document, military credential, or proof of accreditation. It is valid only while online",
    "verification shows it as ISSUED."].forEach((line, i) => page.text(line, LEFT + 6, y + i * 8, { size: 6.2, color: GREY, width: WIDTH - 12 }));

  return assemble(pages);
}

function assemble(pages: Page[]): Buffer {
  const objects: Buffer[] = [];
  const add = (dict: string, stream?: Buffer) => {
    objects.push(stream
      ? Buffer.concat([Buffer.from(`<< ${dict} /Length ${stream.length} >>\nstream\n`), stream, Buffer.from("\nendstream")])
      : Buffer.from(dict));
    return objects.length;
  };
  add("<< /Type /Catalog /Pages 2 0 R >>");
  add(""); // page tree, filled in below
  const f1 = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  const f2 = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
  const jpeg = (image: typeof PMC_EMBLEM) => add(`/Type /XObject /Subtype /Image /Width ${image.width} /Height ${image.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode`, Buffer.from(image.jpeg, "base64"));
  const emblem = jpeg(PMC_EMBLEM), crest = jpeg(OCS_CREST);
  const kids = pages.map((page) => {
    const content = add("/Filter /FlateDecode", deflateSync(Buffer.from(page.ops.join("\n"), "latin1")));
    return add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R >> /XObject << /Emblem ${emblem} 0 R /Crest ${crest} 0 R >> >> /Contents ${content} 0 R >>`);
  });
  objects[1] = Buffer.from(`<< /Type /Pages /Kids [${kids.map((id) => `${id} 0 R`).join(" ")}] /Count ${kids.length} >>`);

  const chunks = [Buffer.from("%PDF-1.7\n%\xe2\xe3\xcf\xd3\n", "latin1")];
  let offset = chunks[0]!.length;
  const offsets = objects.map((body, i) => {
    const start = offset;
    const chunk = Buffer.concat([Buffer.from(`${i + 1} 0 obj\n`), body, Buffer.from("\nendobj\n")]);
    chunks.push(chunk); offset += chunk.length;
    return start;
  });
  chunks.push(Buffer.from(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${offset}\n%%EOF\n`));
  return Buffer.concat(chunks);
}
