import { createPool } from './index.ts';

let schemaReadyPromise: Promise<void> | null = null;

const EXTERNAL_POSTGRES_DDL = `
CREATE TABLE IF NOT EXISTS "profiles" (
  "id" serial PRIMARY KEY NOT NULL,
  "uid" text NOT NULL UNIQUE,
  "full_name" text NOT NULL,
  "email" text NOT NULL,
  "notify_enabled" boolean DEFAULT true NOT NULL,
  "followup_minutes" integer DEFAULT 20 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "family_groups" (
  "id" serial PRIMARY KEY NOT NULL,
  "name" text NOT NULL,
  "invite_code" text NOT NULL UNIQUE,
  "timezone" text DEFAULT 'America/Bogota' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "family_members" (
  "id" serial PRIMARY KEY NOT NULL,
  "family_group_id" integer NOT NULL REFERENCES "public"."family_groups"("id") ON DELETE cascade,
  "profile_id" integer NOT NULL REFERENCES "public"."profiles"("id") ON DELETE cascade,
  "role" text NOT NULL,
  "display_name" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "family_members_group_profile_uidx"
  ON "family_members" USING btree ("family_group_id", "profile_id");

CREATE TABLE IF NOT EXISTS "children" (
  "id" serial PRIMARY KEY NOT NULL,
  "family_group_id" integer NOT NULL REFERENCES "public"."family_groups"("id") ON DELETE cascade,
  "name" text DEFAULT 'Cristopher' NOT NULL,
  "birth_date" text,
  "treatment_start_date" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "medications" (
  "id" serial PRIMARY KEY NOT NULL,
  "child_id" integer NOT NULL REFERENCES "public"."children"("id") ON DELETE cascade,
  "name" text NOT NULL,
  "presentation" text NOT NULL,
  "dose" text NOT NULL,
  "unit" text NOT NULL,
  "frequency" integer NOT NULL,
  "duration_days" integer NOT NULL,
  "start_date" text NOT NULL,
  "end_date" text NOT NULL,
  "instructions" text DEFAULT '' NOT NULL,
  "confirmed_by_parent" boolean DEFAULT false NOT NULL,
  "active" boolean DEFAULT true NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "medication_schedules" (
  "id" serial PRIMARY KEY NOT NULL,
  "medication_id" integer NOT NULL REFERENCES "public"."medications"("id") ON DELETE cascade,
  "scheduled_time" text NOT NULL,
  "active" boolean DEFAULT true NOT NULL
);

CREATE TABLE IF NOT EXISTS "dose_logs" (
  "id" serial PRIMARY KEY NOT NULL,
  "medication_id" integer NOT NULL REFERENCES "public"."medications"("id") ON DELETE cascade,
  "schedule_id" integer REFERENCES "public"."medication_schedules"("id") ON DELETE set null,
  "scheduled_at" timestamp with time zone NOT NULL,
  "administered_at" timestamp with time zone,
  "administered_by_profile_id" integer NOT NULL REFERENCES "public"."profiles"("id") ON DELETE restrict,
  "administered_by_label" text NOT NULL,
  "status" text NOT NULL,
  "notes" text DEFAULT '' NOT NULL,
  "client_mutation_id" text UNIQUE,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "dose_logs_med_scheduled_uidx"
  ON "dose_logs" USING btree ("medication_id", "scheduled_at");

CREATE TABLE IF NOT EXISTS "care_activities" (
  "id" serial PRIMARY KEY NOT NULL,
  "child_id" integer NOT NULL REFERENCES "public"."children"("id") ON DELETE cascade,
  "activity_type" text NOT NULL,
  "frequency_days" integer DEFAULT 4 NOT NULL,
  "start_date" text NOT NULL,
  "next_due_date" text NOT NULL,
  "last_completed_at" timestamp with time zone,
  "reminder_time" text DEFAULT '09:00' NOT NULL,
  "active" boolean DEFAULT true NOT NULL
);

CREATE TABLE IF NOT EXISTS "care_logs" (
  "id" serial PRIMARY KEY NOT NULL,
  "care_activity_id" integer NOT NULL REFERENCES "public"."care_activities"("id") ON DELETE cascade,
  "cleaning_number" integer NOT NULL,
  "completed_at" timestamp with time zone NOT NULL,
  "completed_by_profile_id" integer NOT NULL REFERENCES "public"."profiles"("id") ON DELETE restrict,
  "completed_by_label" text NOT NULL,
  "observations" text DEFAULT '' NOT NULL,
  "client_mutation_id" text UNIQUE,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "wound_photos" (
  "id" serial PRIMARY KEY NOT NULL,
  "child_id" integer NOT NULL REFERENCES "public"."children"("id") ON DELETE cascade,
  "care_log_id" integer REFERENCES "public"."care_logs"("id") ON DELETE set null,
  "storage_path" text NOT NULL,
  "mime_type" text NOT NULL,
  "image_data_base64" text NOT NULL,
  "captured_at" timestamp with time zone NOT NULL,
  "uploaded_at" timestamp with time zone DEFAULT now() NOT NULL,
  "uploaded_by_profile_id" integer NOT NULL REFERENCES "public"."profiles"("id") ON DELETE restrict,
  "uploaded_by_label" text NOT NULL,
  "notes" text DEFAULT '' NOT NULL
);

CREATE TABLE IF NOT EXISTS "notification_subscriptions" (
  "id" serial PRIMARY KEY NOT NULL,
  "profile_id" integer NOT NULL REFERENCES "public"."profiles"("id") ON DELETE cascade,
  "endpoint" text NOT NULL UNIQUE,
  "subscription_data" jsonb NOT NULL,
  "user_agent" text DEFAULT '' NOT NULL,
  "active" boolean DEFAULT true NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "notification_logs" (
  "id" serial PRIMARY KEY NOT NULL,
  "profile_id" integer NOT NULL REFERENCES "public"."profiles"("id") ON DELETE cascade,
  "medication_id" integer REFERENCES "public"."medications"("id") ON DELETE set null,
  "care_activity_id" integer REFERENCES "public"."care_activities"("id") ON DELETE set null,
  "dose_log_id" integer REFERENCES "public"."dose_logs"("id") ON DELETE set null,
  "dedupe_key" text NOT NULL UNIQUE,
  "scheduled_at" timestamp with time zone NOT NULL,
  "sent_at" timestamp with time zone,
  "status" text NOT NULL,
  "payload" jsonb
);

CREATE TABLE IF NOT EXISTS "audit_logs" (
  "id" serial PRIMARY KEY NOT NULL,
  "family_group_id" integer NOT NULL REFERENCES "public"."family_groups"("id") ON DELETE cascade,
  "profile_id" integer NOT NULL REFERENCES "public"."profiles"("id") ON DELETE restrict,
  "actor_label" text NOT NULL,
  "action" text NOT NULL,
  "entity_type" text NOT NULL,
  "entity_id" integer,
  "description" text NOT NULL,
  "metadata" jsonb,
  "parent_audit_id" integer,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "system_keys" (
  "key" text PRIMARY KEY NOT NULL,
  "value" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
`;

export async function ensureExternalSchemaReady(): Promise<void> {
  // Cloud SQL in AI Studio manages schema via Drizzle UpdateSchema.
  if (process.env['SQL_HOST']) {
    return;
  }
  if (!schemaReadyPromise) {
    schemaReadyPromise = (async () => {
      const pool = createPool();
      await pool.query(EXTERNAL_POSTGRES_DDL);
    })().catch((err) => {
      schemaReadyPromise = null;
      throw err;
    });
  }
  return schemaReadyPromise;
}
