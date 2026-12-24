/**
 * Builds a minimal PDF whose text layer has the given lines on every page. No lines means no text, like a scan.
 * rawContent and filter replace the page content, for hostile files.
 */
export function makePdf(lines: string[], options: { pages?: number; rawContent?: Buffer; filter?: string } = {}): Buffer {
  const { pages = 1, rawContent, filter = "" } = options;
  const escape = (line: string) => line.replace(/[\\()]/g, "\\$&");
  // Tall enough for every line: text outside the page is not extracted.
  const height = Math.max(842, 80 + 12 * lines.length);
  const text = lines.length ? `BT /F1 9 Tf 12 TL 40 ${height - 40} Td ${lines.map((line) => `(${escape(line)}) Tj T*`).join(" ")} ET` : "0 0 100 100 re f";
  const content = rawContent ?? Buffer.from(text, "latin1");
  const kids = Array.from({ length: pages }, (_, i) => i + 5);
  const objects: (string | Buffer)[] = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Kids [${kids.map((n) => `${n} 0 R`).join(" ")}] /Count ${pages} >>`,
    Buffer.concat([Buffer.from(`<< ${filter} /Length ${content.length} >>\nstream\n`), content, Buffer.from("\nendstream")]),
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ...kids.map(() => `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 ${height}] /Contents 3 0 R /Resources << /Font << /F1 4 0 R >> >> >>`),
  ];
  const parts: Buffer[] = [];
  let length = 0;
  const add = (value: string | Buffer) => {
    const part = typeof value === "string" ? Buffer.from(value, "latin1") : value;
    parts.push(part);
    length += part.length;
  };
  add("%PDF-1.4\n");
  const offsets = objects.map((object, index) => {
    const offset = length;
    add(`${index + 1} 0 obj\n`);
    add(object);
    add("\nendobj\n");
    return offset;
  });
  const xref = length;
  const size = objects.length + 1;
  add(`xref\n0 ${size}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`);
  add(`trailer\n<< /Size ${size} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return Buffer.concat(parts);
}

export const HEADER = "code|title|grade|lecture_hours|lab_hours";
export const makeTranscript = (rows: string[]) => makePdf(["IMPORT DATA", HEADER, ...rows, "END OF DOCUMENT"]);
