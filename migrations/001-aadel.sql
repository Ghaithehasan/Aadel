-- PostgreSQL 14+. Applied inside seed.mjs transaction. Keep SQL as schema authority.
CREATE SCHEMA IF NOT EXISTS aadel;
CREATE TABLE IF NOT EXISTS aadel.datasets (
 id text PRIMARY KEY, payload jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK (payload ? 'dataset_id' AND payload->>'dataset_id'=id)
);
-- Immutable versioned documents keep evidence and course metadata intact.
CREATE OR REPLACE VIEW aadel.courses AS
 SELECT id AS dataset_id,payload->'institution'->>'id' AS institution_id,
 payload->'program'->>'id' AS program_id,c->>'course_id' AS course_id,
 c->>'code' AS code,(c->>'semester')::int AS semester,c AS detail
 FROM aadel.datasets CROSS JOIN LATERAL jsonb_array_elements(payload->'courses') AS f(c);
CREATE OR REPLACE VIEW aadel.course_topics AS
 SELECT dataset_id,course_id,t->>'topic_id' AS topic_id,t->>'matching_policy' AS policy,
 t->>'importance' AS importance,t->'evidence' AS evidence,t AS detail
 FROM aadel.courses CROSS JOIN LATERAL jsonb_array_elements(detail->'topics') AS f(t);
CREATE OR REPLACE VIEW aadel.sources AS
 SELECT id AS dataset_id,key AS source_id,value AS detail
 FROM aadel.datasets CROSS JOIN LATERAL jsonb_each(payload->'sources');
CREATE TABLE IF NOT EXISTS aadel.students (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), full_name text NOT NULL CHECK(length(trim(full_name))>0),
 email text NOT NULL CHECK(email=lower(trim(email)) AND email<>'' ) UNIQUE,
 password_hash text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
-- Compatible with connect-pg-simple, schemaName=aadel and tableName=sessions.
CREATE TABLE IF NOT EXISTS aadel.sessions (
 sid varchar PRIMARY KEY, sess json NOT NULL, expire timestamp(6) NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_expiry ON aadel.sessions(expire);
CREATE TABLE IF NOT EXISTS aadel.assessments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 student_id uuid NOT NULL REFERENCES aadel.students(id) ON DELETE CASCADE,
 source_id text NOT NULL REFERENCES aadel.datasets(id),
 target_id text NOT NULL REFERENCES aadel.datasets(id),
 topics_id text NOT NULL REFERENCES aadel.datasets(id),
 aliases_id text NOT NULL REFERENCES aadel.datasets(id),
 filename text, extracted_rows jsonb NOT NULL CHECK(jsonb_typeof(extracted_rows)='array'),
 confirmed_rows jsonb, report jsonb, rules_version text,
 created_at timestamptz NOT NULL DEFAULT now(), completed_at timestamptz,
 CHECK(source_id<>target_id),
 CHECK((completed_at IS NULL AND report IS NULL AND confirmed_rows IS NULL AND rules_version IS NULL)
 OR (completed_at IS NOT NULL AND report IS NOT NULL AND confirmed_rows IS NOT NULL
 AND rules_version IS NOT NULL AND jsonb_typeof(confirmed_rows)='array'
 AND jsonb_array_length(confirmed_rows)>0 AND jsonb_typeof(report)='object'
 AND report ? 'cards' AND jsonb_typeof(report->'cards')='array' AND jsonb_array_length(report->'cards')=12))
);
CREATE INDEX IF NOT EXISTS student_history ON aadel.assessments(student_id,completed_at DESC);
-- Complete a draft atomically with WHERE id=$1 AND student_id=$2 AND completed_at IS NULL.
-- Save original and confirmed rows separately. Never persist raw PDF bytes.
