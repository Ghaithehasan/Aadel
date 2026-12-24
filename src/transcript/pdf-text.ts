import { Worker } from "node:worker_threads";
import { AppError } from "../errors.js";

const TIMEOUT_MS = 10_000;
const MAX_MEMORY_BYTES = 256 * 1024 * 1024;
const MAX_PARALLEL = 4;
const limits = { maxPages: 20, maxCharacters: 500_000 };
const workerFile = new URL(import.meta.url.endsWith(".ts") ? "./pdf.worker.ts" : "./pdf.worker.js", import.meta.url);

export const extractionError = (code: string, message: string) =>
  new AppError(422, code, message, { manualEntry: "POST /api/assessments/manual" });

const failures: Record<string, [string, string]> = {
  TOO_MANY_PAGES: ["PDF_TOO_MANY_PAGES", `The PDF has more than ${limits.maxPages} pages`],
  ENCRYPTED: ["PDF_ENCRYPTED", "The PDF is password protected"],
  UNREADABLE: ["PDF_UNREADABLE", "The PDF is damaged or could not be read"],
};

let running = 0;
const waiting: (() => void)[] = [];

/** Parses in a separate thread, so a hostile or huge PDF can be stopped without blocking the server. */
export async function readPdfText(data: Uint8Array): Promise<string> {
  if (running >= MAX_PARALLEL) await new Promise<void>((resolve) => waiting.push(resolve));
  else running++;
  try {
    return await parse(data);
  } finally {
    // Hand the slot to the next upload, or free it.
    const next = waiting.shift();
    if (next) next();
    else running--;
  }
}

async function parse(data: Uint8Array): Promise<string> {
  const worker = new Worker(workerFile, {
    workerData: { data, ...limits },
    resourceLimits: { maxOldGenerationSizeMb: 256 },
  });
  let timer: NodeJS.Timeout | undefined;
  let memoryCheck: NodeJS.Timeout | undefined;
  const result = await new Promise<{ text?: string; error?: string }>((resolve) => {
    timer = setTimeout(() => resolve({ error: "UNREADABLE" }), TIMEOUT_MS);
    // resourceLimits does not cover the buffers that hold decompressed PDF data.
    memoryCheck = setInterval(() => {
      worker.getHeapStatistics().then(
        (heap) => {
          if (heap.used_heap_size + heap.external_memory > MAX_MEMORY_BYTES) resolve({ error: "UNREADABLE" });
        },
        () => {}, // The worker has already finished.
      );
    }, 50);
    worker.once("message", resolve);
    worker.once("error", () => resolve({ error: "UNREADABLE" }));
    worker.once("exit", () => resolve({ error: "UNREADABLE" }));
  });
  clearTimeout(timer);
  clearInterval(memoryCheck);
  await worker.terminate();

  if (result.error || result.text === undefined) {
    throw extractionError(...failures[result.error ?? "UNREADABLE"]!);
  }
  if (!result.text.trim()) {
    throw extractionError("PDF_NO_TEXT", "The PDF has no readable text; it may be a scanned image");
  }
  return result.text;
}
