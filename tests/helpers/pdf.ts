/** Builds a minimal one-page PDF whose text layer has the given lines. No lines means no text, like a scan. */
export function makePdf(lines: string[]): Buffer {
  const escape = (line: string) => line.replace(/[\\()]/g, "\\$&");
  // Tall enough for every line: text outside the page is not extracted.
  const height = Math.max(842, 80 + 12 * lines.length);
  const content = lines.length ? `BT /F1 9 Tf 12 TL 40 ${height - 40} Td ${lines.map((line) => `(${escape(line)}) Tj T*`).join(" ")} ET` : "0 0 100 100 re f";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 ${height}] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>`,
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let body = "%PDF-1.4\n";
  const offsets = objects.map((object, index) => {
    const offset = body.length;
    body += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return offset;
  });
  const xref = body.length;
  body += `xref\n0 6\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
  return Buffer.from(`${body}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`, "latin1");
}

export const HEADER = "code|title|grade|lecture_hours|lab_hours";
export const makeTranscript = (rows: string[]) => makePdf(["IMPORT DATA", HEADER, ...rows, "END OF DOCUMENT"]);
