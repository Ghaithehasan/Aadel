import { Worker } from "node:worker_threads";
import { AppError } from "../errors.js";

const TIMEOUT_MS = 10_000;
const limits = { maxPages: 20, maxCharacters: 500_000 };
const workerFile = new URL(import.meta.url.endsWith(".ts") ? "./pdf.worker.ts" : "./pdf.worker.js", import.meta.url);

export const extractionError = (code: string, message: string) =>
  new AppError(422, code, message, { manualEntry: "POST /api/assessments/manual" });

const failures: Record<string, [string, string]> = {
  TOO_MANY_PAGES: ["PDF_TOO_MANY_PAGES", `The PDF has more than ${limits.maxPages} pages`],
  ENCRYPTED: ["PDF_ENCRYPTED", "The PDF is password protected"],
  UNREADABLE: ["PDF_UNREADABLE", "The PDF is damaged or could not be read"],
};

/** Parses in a separate thread, so a hostile or huge PDF can be stopped without blocking the server. */
export async function readPdfText(data: Uint8Array): Promise<string> {
  const worker = new Worker(workerFile, {
    workerData: { data, ...limits },
    resourceLimits: { maxOldGenerationSizeMb: 256 },
  });
  let timer: NodeJS.Timeout | undefined;
  const result = await new Promise<{ text?: string; error?: string }>((resolve) => {
    timer = setTimeout(() => resolve({ error: "UNREADABLE" }), TIMEOUT_MS);
    worker.once("message", resolve);
    worker.once("error", () => resolve({ error: "UNREADABLE" }));
    worker.once("exit", () => resolve({ error: "UNREADABLE" }));
  });
  clearTimeout(timer);
  await worker.terminate();

  if (result.error || result.text === undefined) {
    throw extractionError(...failures[result.error ?? "UNREADABLE"]!);
  }
  if (!result.text.trim()) {
    throw extractionError("PDF_NO_TEXT", "The PDF has no readable text; it may be a scanned image");
  }
  return result.text;
}
