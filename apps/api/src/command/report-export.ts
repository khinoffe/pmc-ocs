/**
 * Zero-dependency, safe institutional report exporters (PDF 1.4 & Excel SpreadsheetML XML).
 * Neutralizes Excel formula injection (=, +, -, @) and escapes PDF/XML control characters.
 */

export interface InstitutionalReportPayload {
  title: string;
  generatedAt: string;
  generatedBy: string;
  sections: {
    heading: string;
    rows: { label: string; value: string | number }[];
  }[];
}

function escapePdfText(text: string): string {
  return text
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

/**
 * Generates a valid, standards-compliant PDF 1.4 binary buffer from structured institutional counts.
 */
export function buildCommandPdfReport(payload: InstitutionalReportPayload): Buffer {
  const lines: string[] = [
    "PMC | OFFICER CANDIDATE SCHOOL",
    payload.title.toUpperCase(),
    `Generated: ${payload.generatedAt} | Prepared by: ${payload.generatedBy}`,
    "------------------------------------------------------------------------",
  ];

  for (const section of payload.sections) {
    lines.push("");
    lines.push(section.heading.toUpperCase());
    if (section.rows.length === 0) {
      lines.push("  No recorded entries.");
    } else {
      for (const row of section.rows) {
        lines.push(`  - ${row.label}: ${row.value}`);
      }
    }
  }

  // Paginate cleanly at 44 lines per page
  const pageSize = 44;
  const pages: string[][] = [];
  for (let i = 0; i < lines.length; i += pageSize) {
    pages.push(lines.slice(i, i + pageSize));
  }
  if (pages.length === 0) pages.push(["PMC | OFFICER CANDIDATE SCHOOL"]);

  const objects: string[] = [];
  // 1: Catalog, 2: Pages, 3: Font (Helvetica)
  const pageObjStart = 4;
  const kidsRefs: string[] = [];

  for (let p = 0; p < pages.length; p += 1) {
    const pageObjId = pageObjStart + p * 2;
    kidsRefs.push(`${pageObjId} 0 R`);
  }

  objects.push("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
  objects.push(`2 0 obj\n<< /Type /Pages /Kids [${kidsRefs.join(" ")}] /Count ${pages.length} >>\nendobj\n`);
  objects.push("3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n");

  for (let p = 0; p < pages.length; p += 1) {
    const pageObjId = pageObjStart + p * 2;
    const contentObjId = pageObjId + 1;
    const pageLines = pages[p] ?? [];

    const streamOps: string[] = ["BT", "/F1 10 Tf", "48 756 Td", "15 TL"];
    pageLines.forEach((line, idx) => {
      const safe = escapePdfText(line.slice(0, 96));
      if (idx === 0) {
        streamOps.push(`(${safe}) Tj`);
      } else {
        streamOps.push(`T* (${safe}) Tj`);
      }
    });
    streamOps.push("ET");
    const stream = streamOps.join("\n");

    objects.push(
      `${pageObjId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${contentObjId} 0 R >>\nendobj\n`,
    );
    objects.push(
      `${contentObjId} 0 obj\n<< /Length ${Buffer.byteLength(stream, "utf8")} >>\nstream\n${stream}\nendstream\nendobj\n`,
    );
  }

  const header = "%PDF-1.4\n";
  let body = "";
  const offsets: number[] = [0];
  let cursor = Buffer.byteLength(header, "utf8");

  for (const obj of objects) {
    offsets.push(cursor);
    body += obj;
    cursor += Buffer.byteLength(obj, "utf8");
  }

  const xrefOffset = cursor;
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i += 1) {
    xref += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }

  const trailer = `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(header + body + xref + trailer, "utf8");
}

function escapeXml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function sanitizeSpreadsheetCell(value: string): string {
  const trimmed = value.trimStart();
  if (/^[=+\-@]/.test(trimmed)) {
    return `'${value}`;
  }
  return value;
}

/**
 * Generates an Excel-compatible SpreadsheetML workbook (.xls) with safe XML escaping
 * and spreadsheet formula-injection protection.
 */
export function buildCommandExcelReport(payload: InstitutionalReportPayload): Buffer {
  const summaryRows = [
    `<Row><Cell><Data ss:Type="String">${escapeXml(sanitizeSpreadsheetCell("PMC | Officer Candidate School"))}</Data></Cell><Cell><Data ss:Type="String">${escapeXml(sanitizeSpreadsheetCell(payload.title))}</Data></Cell></Row>`,
    `<Row><Cell><Data ss:Type="String">Generated At</Data></Cell><Cell><Data ss:Type="String">${escapeXml(sanitizeSpreadsheetCell(payload.generatedAt))}</Data></Cell></Row>`,
    `<Row><Cell><Data ss:Type="String">Prepared By</Data></Cell><Cell><Data ss:Type="String">${escapeXml(sanitizeSpreadsheetCell(payload.generatedBy))}</Data></Cell></Row>`,
    `<Row><Cell><Data ss:Type="String">Section</Data></Cell><Cell><Data ss:Type="String">Metric</Data></Cell><Cell><Data ss:Type="String">Value</Data></Cell></Row>`,
  ];

  for (const section of payload.sections) {
    for (const row of section.rows) {
      const isNum = typeof row.value === "number" && Number.isFinite(row.value);
      summaryRows.push(
        `<Row>` +
          `<Cell><Data ss:Type="String">${escapeXml(sanitizeSpreadsheetCell(section.heading))}</Data></Cell>` +
          `<Cell><Data ss:Type="String">${escapeXml(sanitizeSpreadsheetCell(row.label))}</Data></Cell>` +
          `<Cell><Data ss:Type="${isNum ? "Number" : "String"}">${escapeXml(
            isNum ? String(row.value) : sanitizeSpreadsheetCell(String(row.value)),
          )}</Data></Cell>` +
          `</Row>`,
      );
    }
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:o="urn:schemas-microsoft-com:office:office"
 xmlns:x="urn:schemas-microsoft-com:office:excel"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
  <Worksheet ss:Name="Institutional Report">
    <Table>
      ${summaryRows.join("\n      ")}
    </Table>
  </Worksheet>
</Workbook>`;

  return Buffer.from(xml, "utf8");
}
