import type { Request, RequestHandler } from "express";
import { AppError } from "../errors.js";
import { safeFilename } from "../middleware/upload.js";
import { analyzeSchema, assessmentId, manualSchema } from "../schemas/assessment.schemas.js";
import type { AssessmentService } from "../services/assessment.service.js";
import type { InsightsService } from "../services/insights.service.js";

function idFrom(req: Request): string {
  const result = assessmentId.safeParse(req.params.id);
  if (!result.success) throw new AppError(404, "ASSESSMENT_NOT_FOUND", "Assessment not found");
  return result.data;
}

export function createAssessmentController(assessments: AssessmentService, insights: InsightsService) {
  const upload: RequestHandler = async (req, res) => {
    const { originalname, buffer } = req.file!;
    const assessment = await assessments.createFromPdf(req.session.studentId!, safeFilename(originalname), new Uint8Array(buffer));
    res.status(201).json({ assessment });
  };

  const manual: RequestHandler = async (req, res) => {
    const assessment = await assessments.createFromRows(req.session.studentId!, manualSchema.parse(req.body));
    res.status(201).json({ assessment });
  };

  const analyze: RequestHandler = async (req, res) => {
    const id = idFrom(req);
    res.json({ assessment: await assessments.analyze(req.session.studentId!, id, analyzeSchema.parse(req.body)) });
  };

  const list: RequestHandler = async (req, res) => {
    res.json({ assessments: await assessments.list(req.session.studentId!) });
  };

  const get: RequestHandler = async (req, res) => {
    res.json({ assessment: await assessments.get(req.session.studentId!, idFrom(req)) });
  };

  const aiInsights: RequestHandler = async (req, res) => {
    res.json({ insights: await insights.get(req.session.studentId!, idFrom(req)) });
  };

  return { upload, manual, analyze, list, get, aiInsights };
}

export type AssessmentController = ReturnType<typeof createAssessmentController>;
