import type { RequestHandler } from "express";
import multer from "multer";
import { AppError } from "../errors.js";

const MAX_FILE_BYTES = 5 * 1024 * 1024;
// Some systems label PDFs as octet-stream; the content is checked below either way.
const pdfTypes = new Set(["application/pdf", "application/x-pdf", "application/octet-stream"]);

// Held in memory only: the PDF is never written to disk or to the database.
const receive = multer({
  storage: multer.memoryStorage(),
  defParamCharset: "utf8",
  limits: { fileSize: MAX_FILE_BYTES, files: 1, fields: 5, fieldSize: 1024 },
}).single("file");

function uploadError(error: unknown): AppError {
  const code = (error as { code?: string }).code;
  if (code === "LIMIT_FILE_SIZE") return new AppError(413, "FILE_TOO_LARGE", "The file is larger than 5 MB");
  if (code === "LIMIT_UNEXPECTED_FILE" || code === "LIMIT_FILE_COUNT") {
    return new AppError(400, "INVALID_UPLOAD", "Send one file in the field \"file\"");
  }
  return new AppError(400, "INVALID_UPLOAD", "The multipart upload is malformed");
}

export const uploadPdf: RequestHandler = (req, res, next) => {
  receive(req, res, (error: unknown) => {
    if (error) return next(uploadError(error));
    if (!req.file) return next(new AppError(400, "FILE_REQUIRED", "Send a PDF as multipart/form-data in the field \"file\""));
    if (req.file.size === 0) return next(new AppError(400, "EMPTY_FILE", "The file is empty"));
    if (!pdfTypes.has(req.file.mimetype) || !req.file.buffer.subarray(0, 1024).includes("%PDF-")) {
      return next(new AppError(415, "UNSUPPORTED_FILE_TYPE", "The file is not a PDF"));
    }
    next();
  });
};

export function safeFilename(name: string): string {
  const base = name.toWellFormed().split(/[\\/]/).pop()!.replace(/\p{Cc}/gu, "").trim();
  return base.slice(0, 200).toWellFormed() || "transcript.pdf";
}
