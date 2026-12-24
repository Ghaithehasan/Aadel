-- Additive: optional AI texts for completed assessments. Reports stay in aadel.assessments and are never changed.
CREATE TABLE IF NOT EXISTS aadel.ai_insights (
 assessment_id uuid NOT NULL REFERENCES aadel.assessments(id) ON DELETE CASCADE,
 model text NOT NULL, prompt_version text NOT NULL,
 insights jsonb NOT NULL CHECK(jsonb_typeof(insights)='object'),
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(assessment_id,model,prompt_version)
);
