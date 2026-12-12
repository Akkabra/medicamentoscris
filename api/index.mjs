var __defProp = Object.defineProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// src/server/app.ts
import express from "express";
import { and as and3, eq as eq4 } from "drizzle-orm";

// src/db/index.ts
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

// src/db/schema.ts
var schema_exports = {};
__export(schema_exports, {
  auditLogs: () => auditLogs,
  careActivities: () => careActivities,
  careLogs: () => careLogs,
  children: () => children,
  doseLogs: () => doseLogs,
  familyGroups: () => familyGroups,
  familyGroupsRelations: () => familyGroupsRelations,
  familyMembers: () => familyMembers,
  familyMembersRelations: () => familyMembersRelations,
  medicationSchedules: () => medicationSchedules,
  medicationSchedulesRelations: () => medicationSchedulesRelations,
  medications: () => medications,
  medicationsRelations: () => medicationsRelations,
  notificationLogs: () => notificationLogs,
  notificationSubscriptions: () => notificationSubscriptions,
  profiles: () => profiles,
  systemKeys: () => systemKeys,
  woundPhotos: () => woundPhotos
});
import { relations } from "drizzle-orm";
import {
  boolean,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex
} from "drizzle-orm/pg-core";
var profiles = pgTable("profiles", {
  id: serial("id").primaryKey(),
  uid: text("uid").notNull().unique(),
  fullName: text("full_name").notNull(),
  email: text("email").notNull(),
  notifyEnabled: boolean("notify_enabled").notNull().default(true),
  followupMinutes: integer("followup_minutes").notNull().default(20),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull()
});
var familyGroups = pgTable("family_groups", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  inviteCode: text("invite_code").notNull().unique(),
  timezone: text("timezone").notNull().default("America/Bogota"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull()
});
var familyMembers = pgTable(
  "family_members",
  {
    id: serial("id").primaryKey(),
    familyGroupId: integer("family_group_id").references(() => familyGroups.id, { onDelete: "cascade" }).notNull(),
    profileId: integer("profile_id").references(() => profiles.id, { onDelete: "cascade" }).notNull(),
    role: text("role").notNull(),
    // 'papa' | 'mama' | 'cuidador'
    displayName: text("display_name").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull()
  },
  (table) => [
    uniqueIndex("family_members_group_profile_uidx").on(table.familyGroupId, table.profileId)
  ]
);
var children = pgTable("children", {
  id: serial("id").primaryKey(),
  familyGroupId: integer("family_group_id").references(() => familyGroups.id, { onDelete: "cascade" }).notNull(),
  name: text("name").notNull().default("Cristopher"),
  birthDate: text("birth_date"),
  treatmentStartDate: text("treatment_start_date").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull()
});
var medications = pgTable("medications", {
  id: serial("id").primaryKey(),
  childId: integer("child_id").references(() => children.id, { onDelete: "cascade" }).notNull(),
  name: text("name").notNull(),
  presentation: text("presentation").notNull(),
  dose: text("dose").notNull(),
  unit: text("unit").notNull(),
  frequency: integer("frequency").notNull(),
  durationDays: integer("duration_days").notNull(),
  startDate: text("start_date").notNull(),
  endDate: text("end_date").notNull(),
  instructions: text("instructions").default("").notNull(),
  confirmedByParent: boolean("confirmed_by_parent").notNull().default(false),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull()
});
var medicationSchedules = pgTable("medication_schedules", {
  id: serial("id").primaryKey(),
  medicationId: integer("medication_id").references(() => medications.id, { onDelete: "cascade" }).notNull(),
  scheduledTime: text("scheduled_time").notNull(),
  // 'HH:mm' in family timezone
  active: boolean("active").notNull().default(true)
});
var doseLogs = pgTable(
  "dose_logs",
  {
    id: serial("id").primaryKey(),
    medicationId: integer("medication_id").references(() => medications.id, { onDelete: "cascade" }).notNull(),
    scheduleId: integer("schedule_id").references(() => medicationSchedules.id, {
      onDelete: "set null"
    }),
    scheduledAt: timestamp("scheduled_at", { withTimezone: true }).notNull(),
    administeredAt: timestamp("administered_at", { withTimezone: true }),
    administeredByProfileId: integer("administered_by_profile_id").references(() => profiles.id, { onDelete: "restrict" }).notNull(),
    administeredByLabel: text("administered_by_label").notNull(),
    status: text("status").notNull(),
    // 'administered' | 'late' | 'omitted'
    notes: text("notes").default("").notNull(),
    clientMutationId: text("client_mutation_id").unique(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull()
  },
  (table) => [
    uniqueIndex("dose_logs_med_scheduled_uidx").on(table.medicationId, table.scheduledAt)
  ]
);
var careActivities = pgTable("care_activities", {
  id: serial("id").primaryKey(),
  childId: integer("child_id").references(() => children.id, { onDelete: "cascade" }).notNull(),
  activityType: text("activity_type").notNull(),
  frequencyDays: integer("frequency_days").notNull().default(4),
  startDate: text("start_date").notNull(),
  nextDueDate: text("next_due_date").notNull(),
  lastCompletedAt: timestamp("last_completed_at", { withTimezone: true }),
  reminderTime: text("reminder_time").notNull().default("09:00"),
  active: boolean("active").notNull().default(true)
});
var careLogs = pgTable("care_logs", {
  id: serial("id").primaryKey(),
  careActivityId: integer("care_activity_id").references(() => careActivities.id, { onDelete: "cascade" }).notNull(),
  cleaningNumber: integer("cleaning_number").notNull(),
  completedAt: timestamp("completed_at", { withTimezone: true }).notNull(),
  completedByProfileId: integer("completed_by_profile_id").references(() => profiles.id, { onDelete: "restrict" }).notNull(),
  completedByLabel: text("completed_by_label").notNull(),
  observations: text("observations").default("").notNull(),
  clientMutationId: text("client_mutation_id").unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull()
});
var woundPhotos = pgTable("wound_photos", {
  id: serial("id").primaryKey(),
  childId: integer("child_id").references(() => children.id, { onDelete: "cascade" }).notNull(),
  careLogId: integer("care_log_id").references(() => careLogs.id, {
    onDelete: "set null"
  }),
  storagePath: text("storage_path").notNull(),
  mimeType: text("mime_type").notNull(),
  imageDataBase64: text("image_data_base64").notNull(),
  capturedAt: timestamp("captured_at", { withTimezone: true }).notNull(),
  uploadedAt: timestamp("uploaded_at", { withTimezone: true }).defaultNow().notNull(),
  uploadedByProfileId: integer("uploaded_by_profile_id").references(() => profiles.id, { onDelete: "restrict" }).notNull(),
  uploadedByLabel: text("uploaded_by_label").notNull(),
  notes: text("notes").default("").notNull()
});
var notificationSubscriptions = pgTable("notification_subscriptions", {
  id: serial("id").primaryKey(),
  profileId: integer("profile_id").references(() => profiles.id, { onDelete: "cascade" }).notNull(),
  endpoint: text("endpoint").notNull().unique(),
  subscriptionData: jsonb("subscription_data").notNull(),
  userAgent: text("user_agent").default("").notNull(),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull()
});
var notificationLogs = pgTable("notification_logs", {
  id: serial("id").primaryKey(),
  profileId: integer("profile_id").references(() => profiles.id, { onDelete: "cascade" }).notNull(),
  medicationId: integer("medication_id").references(() => medications.id, {
    onDelete: "set null"
  }),
  careActivityId: integer("care_activity_id").references(() => careActivities.id, {
    onDelete: "set null"
  }),
  doseLogId: integer("dose_log_id").references(() => doseLogs.id, {
    onDelete: "set null"
  }),
  dedupeKey: text("dedupe_key").notNull().unique(),
  scheduledAt: timestamp("scheduled_at", { withTimezone: true }).notNull(),
  sentAt: timestamp("sent_at", { withTimezone: true }),
  status: text("status").notNull(),
  // 'sent' | 'failed' | 'cancelled'
  payload: jsonb("payload")
});
var auditLogs = pgTable("audit_logs", {
  id: serial("id").primaryKey(),
  familyGroupId: integer("family_group_id").references(() => familyGroups.id, { onDelete: "cascade" }).notNull(),
  profileId: integer("profile_id").references(() => profiles.id, { onDelete: "restrict" }).notNull(),
  actorLabel: text("actor_label").notNull(),
  action: text("action").notNull(),
  entityType: text("entity_type").notNull(),
  entityId: integer("entity_id"),
  description: text("description").notNull(),
  metadata: jsonb("metadata"),
  parentAuditId: integer("parent_audit_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull()
});
var systemKeys = pgTable("system_keys", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull()
});
var familyGroupsRelations = relations(familyGroups, ({ many }) => ({
  members: many(familyMembers),
  children: many(children),
  auditLogs: many(auditLogs)
}));
var familyMembersRelations = relations(familyMembers, ({ one }) => ({
  familyGroup: one(familyGroups, {
    fields: [familyMembers.familyGroupId],
    references: [familyGroups.id]
  }),
  profile: one(profiles, {
    fields: [familyMembers.profileId],
    references: [profiles.id]
  })
}));
var medicationsRelations = relations(medications, ({ many }) => ({
  schedules: many(medicationSchedules),
  doseLogs: many(doseLogs)
}));
var medicationSchedulesRelations = relations(medicationSchedules, ({ one }) => ({
  medication: one(medications, {
    fields: [medicationSchedules.medicationId],
    references: [medications.id]
  })
}));

// src/db/index.ts
var createPool = () => {
  if (!global._postgresPool) {
    const isCloudSql = Boolean(process.env["SQL_HOST"]);
    if (isCloudSql) {
      global._postgresPool = new Pool({
        host: process.env["SQL_HOST"],
        user: process.env["SQL_USER"],
        password: process.env["SQL_PASSWORD"],
        database: process.env["SQL_DB_NAME"],
        max: 10,
        connectionTimeoutMillis: 15e3
      });
    } else {
      const host = process.env["POSTGRES_HOST"] || process.env["PGHOST"];
      const connectionString = process.env["POSTGRES_URL"] || process.env["POSTGRES_PRISMA_URL"] || process.env["DATABASE_URL"];
      global._postgresPool = new Pool(
        host ? {
          host,
          user: process.env["POSTGRES_USER"] || process.env["PGUSER"],
          password: process.env["POSTGRES_PASSWORD"] || process.env["PGPASSWORD"],
          database: process.env["POSTGRES_DATABASE"] || process.env["PGDATABASE"],
          ssl: { rejectUnauthorized: false },
          max: 5,
          connectionTimeoutMillis: 15e3
        } : {
          connectionString,
          ssl: { rejectUnauthorized: false },
          max: 5,
          connectionTimeoutMillis: 15e3
        }
      );
    }
    global._postgresPool.on("error", (err) => {
      console.error("Unexpected error on idle SQL pool client:", err);
    });
  }
  return global._postgresPool;
};
var pool = createPool();
var db = drizzle(pool, { schema: schema_exports });

// src/db/ensure-schema.ts
var schemaReadyPromise = null;
var EXTERNAL_POSTGRES_DDL = `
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
async function ensureExternalSchemaReady() {
  if (process.env["SQL_HOST"]) {
    return;
  }
  if (!schemaReadyPromise) {
    schemaReadyPromise = (async () => {
      const pool2 = createPool();
      await pool2.query(EXTERNAL_POSTGRES_DDL);
    })().catch((err) => {
      schemaReadyPromise = null;
      throw err;
    });
  }
  return schemaReadyPromise;
}

// src/lib/firebase-admin.ts
import crypto from "node:crypto";

// firebase-applet-config.json
var firebase_applet_config_default = {
  projectId: "model-river-pg33w",
  appId: "1:241023505085:web:e41a34390b0a7dc548ddd4",
  apiKey: "AIzaSyArVXTJFZN2-JIjhq_x23ZKY56rwZk76ZA",
  authDomain: "model-river-pg33w.firebaseapp.com",
  storageBucket: "model-river-pg33w.firebasestorage.app",
  messagingSenderId: "241023505085",
  measurementId: "",
  oAuthClientId: "241023505085-hmbstl6ei7actjqps8265ric9qulacnp.apps.googleusercontent.com",
  recaptchaSiteKey: ""
};

// src/lib/firebase-admin.ts
var FIREBASE_CERTS_URL = "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com";
var cachedCerts = null;
var cachedCertsExpiresAt = 0;
async function fetchGoogleCerts(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && cachedCerts && now < cachedCertsExpiresAt) {
    return cachedCerts;
  }
  const res = await fetch(FIREBASE_CERTS_URL);
  if (!res.ok) {
    throw new Error(`No se pudieron obtener los certificados de Firebase (${res.status}).`);
  }
  const certs = await res.json();
  const cacheControl = res.headers.get("cache-control") || "";
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;
  cachedCerts = certs;
  cachedCertsExpiresAt = now + Math.max(60, maxAgeSec) * 1e3;
  return certs;
}
function decodeBase64UrlJson(segment) {
  const raw = Buffer.from(segment, "base64url").toString("utf8");
  return JSON.parse(raw);
}
async function verifyFirebaseIdToken(token) {
  const parts = token.split(".");
  if (parts.length !== 3) {
    throw new Error("Token JWT mal formado.");
  }
  const [headerB64, payloadB64, signatureB64] = parts;
  if (!headerB64 || !payloadB64 || !signatureB64) {
    throw new Error("Token JWT incompleto.");
  }
  const header = decodeBase64UrlJson(headerB64);
  if (header.alg !== "RS256" || typeof header.kid !== "string" || !header.kid) {
    throw new Error("Algoritmo o identificador de clave JWT inv\xE1lido.");
  }
  let certs = await fetchGoogleCerts(false);
  let certPem = certs[header.kid];
  if (!certPem) {
    certs = await fetchGoogleCerts(true);
    certPem = certs[header.kid];
  }
  if (!certPem) {
    throw new Error("Certificado p\xFAblico de Firebase no encontrado para este token.");
  }
  const verifier = crypto.createVerify("RSA-SHA256");
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const signature = Buffer.from(signatureB64, "base64url");
  const validSignature = verifier.verify(certPem, signature);
  if (!validSignature) {
    throw new Error("Firma del token de Firebase inv\xE1lida.");
  }
  const payload = decodeBase64UrlJson(payloadB64);
  const nowSec = Math.floor(Date.now() / 1e3);
  const projectId = firebase_applet_config_default.projectId;
  const expectedIssuer = `https://securetoken.google.com/${projectId}`;
  const exp = Number(payload["exp"]);
  const iat = Number(payload["iat"]);
  const authTime = payload["auth_time"] !== void 0 ? Number(payload["auth_time"]) : void 0;
  const aud = payload["aud"];
  const iss = payload["iss"];
  const sub = payload["sub"];
  if (!Number.isFinite(exp) || exp <= nowSec) {
    throw new Error("El token de sesi\xF3n ha expirado.");
  }
  if (!Number.isFinite(iat) || iat > nowSec + 300) {
    throw new Error("Fecha de emisi\xF3n del token inv\xE1lida.");
  }
  if (authTime !== void 0 && (!Number.isFinite(authTime) || authTime > nowSec + 300)) {
    throw new Error("Fecha de autenticaci\xF3n del token inv\xE1lida.");
  }
  if (aud !== projectId) {
    throw new Error("El token no corresponde a este proyecto.");
  }
  if (iss !== expectedIssuer) {
    throw new Error("Emisor del token inv\xE1lido.");
  }
  if (typeof sub !== "string" || !sub || sub.length > 128) {
    throw new Error("Identificador de usuario inv\xE1lido en el token.");
  }
  return {
    ...payload,
    uid: sub,
    sub,
    aud,
    iss,
    exp,
    iat
  };
}
var adminAuth = {
  verifyIdToken: verifyFirebaseIdToken
};

// src/middleware/auth.ts
var requireAuth = async (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    res.status(401).json({ error: "No autorizado: falta el token de sesi\xF3n." });
    return;
  }
  const token = authHeader.slice("Bearer ".length).trim();
  if (!token) {
    res.status(401).json({ error: "No autorizado: token vac\xEDo." });
    return;
  }
  try {
    req.user = await adminAuth.verifyIdToken(token);
    next();
  } catch (error) {
    console.error("Error verifying Firebase ID token:", error);
    res.status(401).json({ error: "Sesi\xF3n inv\xE1lida o expirada. Inicia sesi\xF3n nuevamente." });
  }
};

// src/server/crypto.ts
import crypto2 from "crypto";
import { eq } from "drizzle-orm";
var cachedSigningSecret = null;
var cachedVapid = null;
async function getSigningSecret() {
  const envSecret = process.env["PHOTO_SIGNING_SECRET"]?.trim();
  if (envSecret) {
    return envSecret;
  }
  if (cachedSigningSecret) {
    return cachedSigningSecret;
  }
  const existing = await db.select().from(systemKeys).where(eq(systemKeys.key, "photo_signing_secret")).limit(1);
  if (existing.length > 0) {
    cachedSigningSecret = existing[0].value;
    return cachedSigningSecret;
  }
  const generated = crypto2.randomBytes(32).toString("hex");
  await db.insert(systemKeys).values({ key: "photo_signing_secret", value: generated }).onConflictDoNothing();
  const reloaded = await db.select().from(systemKeys).where(eq(systemKeys.key, "photo_signing_secret")).limit(1);
  cachedSigningSecret = reloaded[0]?.value ?? generated;
  return cachedSigningSecret;
}
async function createSignedPhotoUrl(photoId, familyGroupId, ttlSeconds = 900) {
  const secret = await getSigningSecret();
  const exp = Math.floor(Date.now() / 1e3) + ttlSeconds;
  const payload = `${photoId}:${familyGroupId}:${exp}`;
  const sig = crypto2.createHmac("sha256", secret).update(payload).digest("hex");
  return `/api/photos/${photoId}/view?fg=${familyGroupId}&exp=${exp}&sig=${sig}`;
}
async function verifySignedPhotoToken(photoId, familyGroupId, exp, sig) {
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1e3)) {
    return false;
  }
  if (!sig || !/^[a-f0-9]+$/i.test(sig)) {
    return false;
  }
  const secret = await getSigningSecret();
  const expected = crypto2.createHmac("sha256", secret).update(`${photoId}:${familyGroupId}:${exp}`).digest("hex");
  const sigBuf = Buffer.from(sig, "hex");
  const expBuf = Buffer.from(expected, "hex");
  if (sigBuf.length !== expBuf.length) {
    return false;
  }
  return crypto2.timingSafeEqual(sigBuf, expBuf);
}
async function getVapidKeys() {
  const envPub = process.env["VAPID_PUBLIC_KEY"]?.trim();
  const envPriv = process.env["VAPID_PRIVATE_KEY"]?.trim();
  const envSub = process.env["VAPID_SUBJECT"]?.trim() || "mailto:cuidadores@criscontrol.app";
  if (envPub && envPriv) {
    return { publicKey: envPub, privateKey: envPriv, subject: envSub };
  }
  if (cachedVapid) {
    return cachedVapid;
  }
  const existing = await db.select().from(systemKeys).where(eq(systemKeys.key, "vapid_keys")).limit(1);
  if (existing.length > 0) {
    const parsed = JSON.parse(existing[0].value);
    cachedVapid = parsed;
    return parsed;
  }
  const webPush = await import("web-push");
  const generated = webPush.generateVAPIDKeys();
  const bundle = {
    publicKey: generated.publicKey,
    privateKey: generated.privateKey,
    subject: envSub
  };
  await db.insert(systemKeys).values({ key: "vapid_keys", value: JSON.stringify(bundle) }).onConflictDoNothing();
  const reloaded = await db.select().from(systemKeys).where(eq(systemKeys.key, "vapid_keys")).limit(1);
  cachedVapid = reloaded[0] ? JSON.parse(reloaded[0].value) : bundle;
  return cachedVapid;
}

// src/server/family-service.ts
import crypto3 from "crypto";
import { and, desc, eq as eq2 } from "drizzle-orm";

// src/server/time.ts
function getDatePartsInTimeZone(date, timeZone) {
  const safeTz = isValidTimeZone(timeZone) ? timeZone : "America/Bogota";
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: safeTz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false
  });
  const parts = formatter.formatToParts(date);
  const map = {};
  for (const p of parts) {
    if (p.type !== "literal") {
      map[p.type] = p.value;
    }
  }
  const year = Number(map["year"]);
  const month = Number(map["month"]);
  const day = Number(map["day"]);
  let hour = Number(map["hour"]);
  if (hour === 24) hour = 0;
  const minute = Number(map["minute"]);
  const second = Number(map["second"]);
  const pad = (n) => String(n).padStart(2, "0");
  return {
    year,
    month,
    day,
    hour,
    minute,
    second,
    dateStr: `${year}-${pad(month)}-${pad(day)}`,
    timeStr: `${pad(hour)}:${pad(minute)}`
  };
}
function isValidTimeZone(tz) {
  try {
    Intl.DateTimeFormat(void 0, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}
function addDaysToDateStr(dateStr, days) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + days));
  const pad = (n) => String(n).padStart(2, "0");
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}
function zonedWallTimeToUtc(dateStr, timeStr, timeZone) {
  const safeTz = isValidTimeZone(timeZone) ? timeZone : "America/Bogota";
  const [y, m, d] = dateStr.split("-").map(Number);
  const [hh, mm] = timeStr.split(":").map(Number);
  let guess = new Date(Date.UTC(y, (m || 1) - 1, d || 1, hh || 0, mm || 0, 0, 0));
  for (let i = 0; i < 2; i++) {
    const parts = getDatePartsInTimeZone(guess, safeTz);
    const localAsUtc = Date.UTC(
      parts.year,
      parts.month - 1,
      parts.day,
      parts.hour,
      parts.minute,
      parts.second
    );
    const targetAsUtc = Date.UTC(y, (m || 1) - 1, d || 1, hh || 0, mm || 0, 0);
    const diffMs = targetAsUtc - localAsUtc;
    if (diffMs === 0) break;
    guess = new Date(guess.getTime() + diffMs);
  }
  return guess;
}

// src/server/family-service.ts
async function upsertProfile(uid, email, fullName) {
  const safeName = fullName && fullName.trim() || email.split("@")[0] || "Cuidador";
  const rows = await db.insert(profiles).values({ uid, email, fullName: safeName }).onConflictDoUpdate({
    target: profiles.uid,
    set: {
      email,
      ...fullName && fullName.trim() ? { fullName: fullName.trim() } : {}
    }
  }).returning();
  return rows[0];
}
async function getFamilyContextByUid(uid) {
  const profileRows = await db.select().from(profiles).where(eq2(profiles.uid, uid)).limit(1);
  if (profileRows.length === 0) return null;
  const profile = profileRows[0];
  const memberRows = await db.select().from(familyMembers).where(eq2(familyMembers.profileId, profile.id)).limit(1);
  if (memberRows.length === 0) {
    return { profile, member: null, familyGroup: null, child: null };
  }
  const member = memberRows[0];
  const groupRows = await db.select().from(familyGroups).where(eq2(familyGroups.id, member.familyGroupId)).limit(1);
  if (groupRows.length === 0) {
    return { profile, member: null, familyGroup: null, child: null };
  }
  const familyGroup = groupRows[0];
  const childRows = await db.select().from(children).where(eq2(children.familyGroupId, familyGroup.id)).limit(1);
  return {
    profile,
    member,
    familyGroup,
    child: childRows[0] ?? null
  };
}
async function createFamilySpace(params) {
  const tz = params.timezone || "America/Bogota";
  const todayStr = params.treatmentStartDate || getDatePartsInTimeZone(/* @__PURE__ */ new Date(), tz).dateStr;
  const inviteCode = crypto3.randomBytes(4).toString("hex").toUpperCase();
  return await db.transaction(async (tx) => {
    const [group] = await tx.insert(familyGroups).values({
      name: `Cuidado de ${params.childName.trim() || "Cristopher"}`,
      inviteCode,
      timezone: tz
    }).returning();
    const [member] = await tx.insert(familyMembers).values({
      familyGroupId: group.id,
      profileId: params.profileId,
      role: params.role,
      displayName: params.displayName.trim()
    }).returning();
    const [child] = await tx.insert(children).values({
      familyGroupId: group.id,
      name: params.childName.trim() || "Cristopher",
      treatmentStartDate: todayStr
    }).returning();
    const [cefalexina] = await tx.insert(medications).values({
      childId: child.id,
      name: "Cefalexina",
      presentation: "Jarabe",
      dose: "2.5",
      unit: "ml",
      frequency: 2,
      durationDays: 7,
      startDate: todayStr,
      endDate: addDaysToDateStr(todayStr, 6),
      instructions: "Confirmar con la f\xF3rmula m\xE9dica las horas exactas antes de activar recordatorios.",
      confirmedByParent: false,
      active: true
    }).returning();
    await tx.insert(medicationSchedules).values([
      { medicationId: cefalexina.id, scheduledTime: "08:00", active: true },
      { medicationId: cefalexina.id, scheduledTime: "20:00", active: true }
    ]);
    const [advil] = await tx.insert(medications).values({
      childId: child.id,
      name: "Advil Children",
      presentation: "Suspensi\xF3n oral",
      dose: "3",
      unit: "ml",
      frequency: 3,
      durationDays: 3,
      startDate: todayStr,
      endDate: addDaysToDateStr(todayStr, 2),
      instructions: "Confirmar con la f\xF3rmula m\xE9dica las horas exactas antes de activar recordatorios.",
      confirmedByParent: false,
      active: true
    }).returning();
    await tx.insert(medicationSchedules).values([
      { medicationId: advil.id, scheduledTime: "06:00", active: true },
      { medicationId: advil.id, scheduledTime: "14:00", active: true },
      { medicationId: advil.id, scheduledTime: "22:00", active: true }
    ]);
    await tx.insert(careActivities).values({
      childId: child.id,
      activityType: "Limpieza de herida y cambio de vendaje",
      frequencyDays: 4,
      startDate: todayStr,
      nextDueDate: todayStr,
      reminderTime: "09:00",
      active: true
    });
    await tx.insert(auditLogs).values({
      familyGroupId: group.id,
      profileId: params.profileId,
      actorLabel: params.displayName.trim(),
      action: "family_created",
      entityType: "family_group",
      entityId: group.id,
      description: `${params.displayName.trim()} cre\xF3 el espacio familiar para ${child.name}.`
    });
    return { group, member, child };
  });
}
async function joinFamilySpace(params) {
  const normalizedCode = params.inviteCode.trim().toUpperCase();
  const groupRows = await db.select().from(familyGroups).where(eq2(familyGroups.inviteCode, normalizedCode)).limit(1);
  if (groupRows.length === 0) {
    throw new Error("C\xF3digo de invitaci\xF3n no encontrado. Verifica con el otro cuidador.");
  }
  const group = groupRows[0];
  const existingMember = await db.select().from(familyMembers).where(
    and(
      eq2(familyMembers.familyGroupId, group.id),
      eq2(familyMembers.profileId, params.profileId)
    )
  ).limit(1);
  if (existingMember.length > 0) {
    return { group, member: existingMember[0] };
  }
  const [member] = await db.insert(familyMembers).values({
    familyGroupId: group.id,
    profileId: params.profileId,
    role: params.role,
    displayName: params.displayName.trim()
  }).returning();
  await db.insert(auditLogs).values({
    familyGroupId: group.id,
    profileId: params.profileId,
    actorLabel: params.displayName.trim(),
    action: "caregiver_joined",
    entityType: "family_member",
    entityId: member.id,
    description: `${params.displayName.trim()} se uni\xF3 al cuidado compartido.`
  });
  return { group, member };
}
async function getFullFamilySnapshot(familyGroupId, currentProfileId) {
  const [group] = await db.select().from(familyGroups).where(eq2(familyGroups.id, familyGroupId)).limit(1);
  const [child] = await db.select().from(children).where(eq2(children.familyGroupId, familyGroupId)).limit(1);
  const members = await db.select({
    id: familyMembers.id,
    profileId: familyMembers.profileId,
    role: familyMembers.role,
    displayName: familyMembers.displayName,
    email: profiles.email,
    notifyEnabled: profiles.notifyEnabled,
    followupMinutes: profiles.followupMinutes,
    createdAt: familyMembers.createdAt
  }).from(familyMembers).innerJoin(profiles, eq2(familyMembers.profileId, profiles.id)).where(eq2(familyMembers.familyGroupId, familyGroupId));
  const meds = child ? await db.select().from(medications).where(eq2(medications.childId, child.id)).orderBy(medications.id) : [];
  const schedulesByMed = /* @__PURE__ */ new Map();
  const logsByMed = /* @__PURE__ */ new Map();
  for (const med of meds) {
    const scheds = await db.select().from(medicationSchedules).where(eq2(medicationSchedules.medicationId, med.id)).orderBy(medicationSchedules.scheduledTime);
    schedulesByMed.set(med.id, scheds);
    const logs = await db.select().from(doseLogs).where(eq2(doseLogs.medicationId, med.id)).orderBy(desc(doseLogs.scheduledAt));
    logsByMed.set(med.id, logs);
  }
  const careActivityRows = child ? await db.select().from(careActivities).where(eq2(careActivities.childId, child.id)) : [];
  const careLogsList = careActivityRows.length > 0 ? await db.select().from(careLogs).where(eq2(careLogs.careActivityId, careActivityRows[0].id)).orderBy(desc(careLogs.completedAt)) : [];
  const photoRows = child ? await db.select({
    id: woundPhotos.id,
    childId: woundPhotos.childId,
    careLogId: woundPhotos.careLogId,
    storagePath: woundPhotos.storagePath,
    mimeType: woundPhotos.mimeType,
    capturedAt: woundPhotos.capturedAt,
    uploadedAt: woundPhotos.uploadedAt,
    uploadedByProfileId: woundPhotos.uploadedByProfileId,
    uploadedByLabel: woundPhotos.uploadedByLabel,
    notes: woundPhotos.notes
  }).from(woundPhotos).where(eq2(woundPhotos.childId, child.id)).orderBy(desc(woundPhotos.capturedAt)) : [];
  const photosWithSignedUrls = await Promise.all(
    photoRows.map(async (p) => ({
      ...p,
      signedUrl: await createSignedPhotoUrl(p.id, familyGroupId, 900)
    }))
  );
  const historyRows = await db.select().from(auditLogs).where(eq2(auditLogs.familyGroupId, familyGroupId)).orderBy(desc(auditLogs.createdAt)).limit(250);
  const subCountRows = await db.select({ id: notificationSubscriptions.id }).from(notificationSubscriptions).where(
    and(
      eq2(notificationSubscriptions.profileId, currentProfileId),
      eq2(notificationSubscriptions.active, true)
    )
  );
  const recentNotifications = await db.select().from(notificationLogs).where(eq2(notificationLogs.profileId, currentProfileId)).orderBy(desc(notificationLogs.scheduledAt)).limit(20);
  return {
    serverTime: (/* @__PURE__ */ new Date()).toISOString(),
    familyGroup: group,
    child,
    members,
    medications: meds.map((m) => ({
      ...m,
      schedules: schedulesByMed.get(m.id) ?? [],
      doseLogs: logsByMed.get(m.id) ?? []
    })),
    careActivities: careActivityRows,
    careLogs: careLogsList,
    photos: photosWithSignedUrls,
    history: historyRows,
    pushStatus: {
      hasActiveSubscription: subCountRows.length > 0,
      recentLogs: recentNotifications
    }
  };
}

// src/server/push.ts
import { and as and2, eq as eq3 } from "drizzle-orm";
function buildMedicationNotificationCopy(medName, dose, unit, isFollowup) {
  const lower = medName.toLowerCase();
  if (lower.includes("cefalexina")) {
    return {
      title: isFollowup ? "\u{1F499} Recordatorio pendiente: Cefalexina" : "\u{1F499} \xA1Hora de cuidar a Cris!",
      body: `Medicamento: ${medName}.
Dosis: ${dose} ${unit}.
${isFollowup ? "Esta dosis a\xFAn figura pendiente. Recuerda registrarla al administrarla." : "Es momento de administrar el medicamento seg\xFAn el horario establecido."}`,
      tag: `med-${lower}`,
      url: "/?tab=inicio"
    };
  }
  if (lower.includes("advil")) {
    return {
      title: isFollowup ? "\u{1F499} Recordatorio pendiente: Advil Children" : "\u{1F499} Recordatorio para Cristopher.",
      body: `Medicamento: ${medName}.
Dosis: ${dose} ${unit}.
Recuerda registrar la administraci\xF3n.`,
      tag: `med-${lower}`,
      url: "/?tab=inicio"
    };
  }
  return {
    title: isFollowup ? `\u{1F499} Dosis pendiente: ${medName}` : `\u{1F499} \xA1Hora de cuidar a Cris!`,
    body: `Medicamento: ${medName}.
Dosis: ${dose} ${unit}.
${isFollowup ? "A\xFAn no se registra esta toma. Por favor confirma con el otro cuidador." : "Es momento de administrar el medicamento seg\xFAn el horario establecido."}`,
    tag: `med-${lower}`,
    url: "/?tab=inicio"
  };
}
async function sendWebPushToProfile(profileId, payload, meta) {
  const existing = await db.select().from(notificationLogs).where(eq3(notificationLogs.dedupeKey, meta.dedupeKey)).limit(1);
  if (existing.length > 0) {
    return { sentCount: 0, status: "deduped" };
  }
  const subs = await db.select().from(notificationSubscriptions).where(
    and2(
      eq3(notificationSubscriptions.profileId, profileId),
      eq3(notificationSubscriptions.active, true)
    )
  );
  const webPush = await import("web-push");
  const vapid = await getVapidKeys();
  webPush.setVapidDetails(vapid.subject, vapid.publicKey, vapid.privateKey);
  let sentCount = 0;
  let finalStatus = subs.length === 0 ? "no_subscription" : "failed";
  for (const sub of subs) {
    try {
      await webPush.sendNotification(
        sub.subscriptionData,
        JSON.stringify(payload)
      );
      sentCount += 1;
      finalStatus = "sent";
    } catch (err) {
      const statusCode = typeof err === "object" && err !== null && "statusCode" in err ? Number(err.statusCode) : 0;
      if (statusCode === 404 || statusCode === 410) {
        await db.update(notificationSubscriptions).set({ active: false }).where(eq3(notificationSubscriptions.id, sub.id));
      } else {
        console.error("Web Push delivery error:", err);
      }
    }
  }
  await db.insert(notificationLogs).values({
    profileId,
    medicationId: meta.medicationId ?? null,
    careActivityId: meta.careActivityId ?? null,
    doseLogId: meta.doseLogId ?? null,
    dedupeKey: meta.dedupeKey,
    scheduledAt: meta.scheduledAt,
    sentAt: sentCount > 0 ? /* @__PURE__ */ new Date() : null,
    status: finalStatus,
    payload
  }).onConflictDoNothing();
  return { sentCount, status: finalStatus };
}
async function cancelPendingRemindersForDose(medicationId, scheduledAt, doseLogId) {
  const iso = scheduledAt.toISOString();
  const meds = await db.select({ childId: medications.childId }).from(medications).where(eq3(medications.id, medicationId)).limit(1);
  if (meds.length === 0) return;
  const childRows = await db.select({ familyGroupId: children.familyGroupId }).from(children).where(eq3(children.id, meds[0].childId)).limit(1);
  if (childRows.length === 0) return;
  const members = await db.select({ profileId: familyMembers.profileId }).from(familyMembers).where(eq3(familyMembers.familyGroupId, childRows[0].familyGroupId));
  for (const m of members) {
    const followupKey = `med:${medicationId}:${iso}:followup:${m.profileId}`;
    await db.insert(notificationLogs).values({
      profileId: m.profileId,
      medicationId,
      doseLogId,
      dedupeKey: followupKey,
      scheduledAt,
      sentAt: null,
      status: "cancelled",
      payload: { reason: "dose_registered" }
    }).onConflictDoNothing();
  }
}
async function runReminderTick() {
  try {
    const now = /* @__PURE__ */ new Date();
    const groups = await db.select().from(familyGroups);
    for (const group of groups) {
      const tzParts = getDatePartsInTimeZone(now, group.timezone);
      const todayStr = tzParts.dateStr;
      const members = await db.select({
        profileId: profiles.id,
        notifyEnabled: profiles.notifyEnabled,
        followupMinutes: profiles.followupMinutes
      }).from(familyMembers).innerJoin(profiles, eq3(familyMembers.profileId, profiles.id)).where(eq3(familyMembers.familyGroupId, group.id));
      const activeCaregivers = members.filter((m) => m.notifyEnabled);
      if (activeCaregivers.length === 0) continue;
      const childRows = await db.select().from(children).where(eq3(children.familyGroupId, group.id));
      for (const child of childRows) {
        const meds = await db.select().from(medications).where(
          and2(
            eq3(medications.childId, child.id),
            eq3(medications.active, true),
            eq3(medications.confirmedByParent, true)
          )
        );
        for (const med of meds) {
          if (todayStr < med.startDate || todayStr > med.endDate) continue;
          const schedules = await db.select().from(medicationSchedules).where(
            and2(
              eq3(medicationSchedules.medicationId, med.id),
              eq3(medicationSchedules.active, true)
            )
          );
          for (const sched of schedules) {
            const slotUtc = zonedWallTimeToUtc(todayStr, sched.scheduledTime, group.timezone);
            const diffMin = (now.getTime() - slotUtc.getTime()) / 6e4;
            if (diffMin < 0 || diffMin > 90) continue;
            const existingLog = await db.select({ id: doseLogs.id }).from(doseLogs).where(
              and2(
                eq3(doseLogs.medicationId, med.id),
                eq3(doseLogs.scheduledAt, slotUtc)
              )
            ).limit(1);
            if (existingLog.length > 0) continue;
            const slotIso = slotUtc.toISOString();
            for (const cg of activeCaregivers) {
              if (diffMin >= 0 && diffMin <= 10) {
                const payload = buildMedicationNotificationCopy(med.name, med.dose, med.unit, false);
                await sendWebPushToProfile(cg.profileId, payload, {
                  dedupeKey: `med:${med.id}:${slotIso}:initial:${cg.profileId}`,
                  medicationId: med.id,
                  scheduledAt: slotUtc
                });
              }
              const followupMin = Math.max(5, cg.followupMinutes || 20);
              if (diffMin >= followupMin && diffMin <= 90) {
                const payload = buildMedicationNotificationCopy(med.name, med.dose, med.unit, true);
                await sendWebPushToProfile(cg.profileId, payload, {
                  dedupeKey: `med:${med.id}:${slotIso}:followup:${cg.profileId}`,
                  medicationId: med.id,
                  scheduledAt: slotUtc
                });
              }
            }
          }
        }
        const cares = await db.select().from(careActivities).where(and2(eq3(careActivities.childId, child.id), eq3(careActivities.active, true)));
        for (const care of cares) {
          if (todayStr >= care.nextDueDate) {
            const dueUtc = zonedWallTimeToUtc(todayStr, care.reminderTime || "09:00", group.timezone);
            const diffMin = (now.getTime() - dueUtc.getTime()) / 6e4;
            if (diffMin >= 0 && diffMin <= 180) {
              for (const cg of activeCaregivers) {
                await sendWebPushToProfile(
                  cg.profileId,
                  {
                    title: "\u{1F499} Hoy toca cuidar la herida de Cris.",
                    body: "Recuerda realizar la limpieza y el cambio de vendaje seg\xFAn las indicaciones m\xE9dicas.",
                    tag: `care-${care.id}-${todayStr}`,
                    url: "/?tab=curaciones"
                  },
                  {
                    dedupeKey: `care:${care.id}:${todayStr}:${cg.profileId}`,
                    careActivityId: care.id,
                    scheduledAt: dueUtc
                  }
                );
              }
            }
          }
        }
      }
    }
  } catch (err) {
    console.error("Reminder scheduler tick error:", err);
  }
}

// src/server/realtime-hub.ts
var WS_OPEN_STATE = 1;
var familyRooms = /* @__PURE__ */ new Map();
function getOnlineCaregivers(familyGroupId) {
  const room = familyRooms.get(familyGroupId);
  if (!room) return [];
  const seen = /* @__PURE__ */ new Map();
  for (const client of room) {
    if (client.ws.readyState === WS_OPEN_STATE) {
      seen.set(client.profileId, {
        profileId: client.profileId,
        displayName: client.displayName,
        role: client.role
      });
    }
  }
  return Array.from(seen.values());
}
function broadcastToFamily(familyGroupId, eventType, payload = {}) {
  const room = familyRooms.get(familyGroupId);
  if (!room) return;
  const serialized = JSON.stringify({
    type: eventType,
    payload,
    timestamp: (/* @__PURE__ */ new Date()).toISOString()
  });
  for (const client of room) {
    if (client.ws.readyState === WS_OPEN_STATE) {
      client.ws.send(serialized);
    }
  }
}

// src/server/app.ts
function createApp() {
  const app2 = express();
  app2.set("trust proxy", 1);
  app2.use(express.json({ limit: "12mb" }));
  app2.get("/api/health", (_req, res) => {
    res.json({ ok: true, service: "cris-control-medicamentos" });
  });
  app2.use("/api", async (_req, res, next) => {
    try {
      await ensureExternalSchemaReady();
      next();
    } catch (error) {
      console.error("Error initializing external PostgreSQL schema:", error);
      res.status(500).json({ error: "No se pudo inicializar la base de datos." });
    }
  });
  app2.get("/api/cron/reminders", async (req, res) => {
    const cronSecret = process.env["CRON_SECRET"]?.trim();
    if (cronSecret) {
      const authHeader = req.headers.authorization;
      if (authHeader !== `Bearer ${cronSecret}`) {
        res.status(401).json({ error: "Unauthorized" });
        return;
      }
    }
    await runReminderTick();
    res.json({ ok: true, checkedAt: (/* @__PURE__ */ new Date()).toISOString() });
  });
  app2.get("/api/me", requireAuth, async (req, res) => {
    try {
      const uid = req.user.uid;
      const email = req.user.email || "";
      const name = req.user.name;
      const profile = await upsertProfile(uid, email, name);
      const ctx = await getFamilyContextByUid(uid);
      const vapid = await getVapidKeys();
      res.json({
        profile,
        member: ctx?.member ?? null,
        familyGroup: ctx?.familyGroup ?? null,
        child: ctx?.child ?? null,
        vapidPublicKey: vapid.publicKey
      });
    } catch (error) {
      console.error("Error in GET /api/me:", error);
      res.status(500).json({ error: "No se pudo cargar tu perfil. Intenta de nuevo." });
    }
  });
  app2.post("/api/family/create", requireAuth, async (req, res) => {
    try {
      const uid = req.user.uid;
      const email = req.user.email || "";
      const { role, displayName, childName, treatmentStartDate, timezone } = req.body;
      const profile = await upsertProfile(uid, email, displayName);
      const existing = await getFamilyContextByUid(uid);
      if (existing?.familyGroup) {
        const snapshot2 = await getFullFamilySnapshot(existing.familyGroup.id, profile.id);
        res.json(snapshot2);
        return;
      }
      const safeRole = role === "mama" || role === "papa" ? role : "cuidador";
      const safeDisplayName = (displayName || profile.fullName || "Cuidador").trim();
      const safeChildName = (childName || "Cristopher").trim();
      const safeTz = timezone && isValidTimeZone(timezone) ? timezone : "America/Bogota";
      const created = await createFamilySpace({
        profileId: profile.id,
        role: safeRole,
        displayName: safeDisplayName,
        childName: safeChildName,
        treatmentStartDate,
        timezone: safeTz
      });
      const snapshot = await getFullFamilySnapshot(created.group.id, profile.id);
      res.status(201).json(snapshot);
    } catch (error) {
      console.error("Error in POST /api/family/create:", error);
      res.status(500).json({ error: "No se pudo crear el espacio familiar." });
    }
  });
  app2.post("/api/family/join", requireAuth, async (req, res) => {
    try {
      const uid = req.user.uid;
      const email = req.user.email || "";
      const { inviteCode, role, displayName } = req.body;
      if (!inviteCode || !inviteCode.trim()) {
        res.status(400).json({ error: "Debes ingresar el c\xF3digo de invitaci\xF3n." });
        return;
      }
      const profile = await upsertProfile(uid, email, displayName);
      const existing = await getFamilyContextByUid(uid);
      if (existing?.familyGroup) {
        const snapshot2 = await getFullFamilySnapshot(existing.familyGroup.id, profile.id);
        res.json(snapshot2);
        return;
      }
      const safeRole = role === "mama" || role === "papa" ? role : "cuidador";
      const safeDisplayName = (displayName || profile.fullName || "Cuidador").trim();
      const joined = await joinFamilySpace({
        profileId: profile.id,
        inviteCode,
        role: safeRole,
        displayName: safeDisplayName
      });
      broadcastToFamily(joined.group.id, "family:sync", { reason: "caregiver_joined" });
      const snapshot = await getFullFamilySnapshot(joined.group.id, profile.id);
      res.json(snapshot);
    } catch (error) {
      console.error("Error in POST /api/family/join:", error);
      const msg = error instanceof Error ? error.message : "No se pudo unir al espacio familiar.";
      res.status(400).json({ error: msg });
    }
  });
  app2.get("/api/family/snapshot", requireAuth, async (req, res) => {
    try {
      const ctx = await getFamilyContextByUid(req.user.uid);
      if (!ctx?.familyGroup || !ctx.profile) {
        res.status(404).json({ error: "A\xFAn no perteneces a un espacio familiar." });
        return;
      }
      const snapshot = await getFullFamilySnapshot(ctx.familyGroup.id, ctx.profile.id);
      res.json({
        ...snapshot,
        onlineCaregivers: getOnlineCaregivers(ctx.familyGroup.id)
      });
    } catch (error) {
      console.error("Error in GET /api/family/snapshot:", error);
      res.status(500).json({ error: "No se pudo sincronizar la informaci\xF3n familiar." });
    }
  });
  app2.post("/api/medications", requireAuth, async (req, res) => {
    try {
      const ctx = await getFamilyContextByUid(req.user.uid);
      if (!ctx?.familyGroup || !ctx.child || !ctx.member) {
        res.status(403).json({ error: "Acceso denegado." });
        return;
      }
      const {
        name,
        presentation,
        dose,
        unit,
        frequency,
        durationDays,
        startDate,
        instructions,
        times,
        confirmedByParent
      } = req.body;
      if (!name?.trim() || !dose?.trim() || !unit?.trim() || !Array.isArray(times) || times.length === 0) {
        res.status(400).json({ error: "Completa nombre, dosis, unidad y al menos un horario." });
        return;
      }
      const validTimes = times.filter((t) => /^\d{2}:\d{2}$/.test(t));
      if (validTimes.length === 0) {
        res.status(400).json({ error: "Los horarios deben tener formato HH:mm." });
        return;
      }
      const safeStart = startDate && /^\d{4}-\d{2}-\d{2}$/.test(startDate) ? startDate : getDatePartsInTimeZone(/* @__PURE__ */ new Date(), ctx.familyGroup.timezone).dateStr;
      const safeDuration = Math.max(1, Math.min(90, Number(durationDays) || 7));
      const safeEnd = addDaysToDateStr(safeStart, safeDuration - 1);
      const createdMed = await db.transaction(async (tx) => {
        const [med] = await tx.insert(medications).values({
          childId: ctx.child.id,
          name: name.trim(),
          presentation: (presentation || "Jarabe").trim(),
          dose: dose.trim(),
          unit: unit.trim(),
          frequency: Math.max(1, Number(frequency) || validTimes.length),
          durationDays: safeDuration,
          startDate: safeStart,
          endDate: safeEnd,
          instructions: (instructions || "").trim(),
          confirmedByParent: Boolean(confirmedByParent),
          active: true
        }).returning();
        await tx.insert(medicationSchedules).values(
          validTimes.map((t) => ({
            medicationId: med.id,
            scheduledTime: t,
            active: true
          }))
        );
        await tx.insert(auditLogs).values({
          familyGroupId: ctx.familyGroup.id,
          profileId: ctx.profile.id,
          actorLabel: ctx.member.displayName,
          action: "medication_created",
          entityType: "medication",
          entityId: med.id,
          description: `${ctx.member.displayName} agreg\xF3 ${med.name} (${med.dose} ${med.unit}, ${validTimes.join(", ")}).`,
          metadata: { times: validTimes, durationDays: safeDuration }
        });
        return med;
      });
      broadcastToFamily(ctx.familyGroup.id, "family:sync", {
        reason: "medication_created",
        medicationId: createdMed.id
      });
      const snapshot = await getFullFamilySnapshot(ctx.familyGroup.id, ctx.profile.id);
      res.status(201).json(snapshot);
    } catch (error) {
      console.error("Error in POST /api/medications:", error);
      res.status(500).json({ error: "No se pudo guardar el medicamento." });
    }
  });
  app2.patch("/api/medications/:id", requireAuth, async (req, res) => {
    try {
      const ctx = await getFamilyContextByUid(req.user.uid);
      if (!ctx?.familyGroup || !ctx.child || !ctx.member) {
        res.status(403).json({ error: "Acceso denegado." });
        return;
      }
      const medId = Number(req.params["id"]);
      if (!Number.isInteger(medId)) {
        res.status(400).json({ error: "Identificador de medicamento inv\xE1lido." });
        return;
      }
      const existingMedRows = await db.select().from(medications).where(and3(eq4(medications.id, medId), eq4(medications.childId, ctx.child.id))).limit(1);
      if (existingMedRows.length === 0) {
        res.status(404).json({ error: "Medicamento no encontrado en este espacio familiar." });
        return;
      }
      const currentMed = existingMedRows[0];
      const {
        name,
        presentation,
        dose,
        unit,
        durationDays,
        startDate,
        instructions,
        times,
        confirmedByParent,
        active
      } = req.body;
      const nextStart = startDate && /^\d{4}-\d{2}-\d{2}$/.test(startDate) ? startDate : currentMed.startDate;
      const nextDuration = durationDays !== void 0 ? Math.max(1, Math.min(90, Number(durationDays) || currentMed.durationDays)) : currentMed.durationDays;
      const nextEnd = addDaysToDateStr(nextStart, nextDuration - 1);
      const validTimes = Array.isArray(times) ? times.filter((t) => /^\d{2}:\d{2}$/.test(t)) : null;
      await db.transaction(async (tx) => {
        await tx.update(medications).set({
          name: name?.trim() || currentMed.name,
          presentation: presentation?.trim() || currentMed.presentation,
          dose: dose?.trim() || currentMed.dose,
          unit: unit?.trim() || currentMed.unit,
          durationDays: nextDuration,
          startDate: nextStart,
          endDate: nextEnd,
          frequency: validTimes && validTimes.length > 0 ? validTimes.length : currentMed.frequency,
          instructions: instructions !== void 0 ? instructions.trim() : currentMed.instructions,
          confirmedByParent: confirmedByParent !== void 0 ? Boolean(confirmedByParent) : currentMed.confirmedByParent,
          active: active !== void 0 ? Boolean(active) : currentMed.active
        }).where(eq4(medications.id, medId));
        if (validTimes && validTimes.length > 0) {
          await tx.delete(medicationSchedules).where(eq4(medicationSchedules.medicationId, medId));
          await tx.insert(medicationSchedules).values(
            validTimes.map((t) => ({
              medicationId: medId,
              scheduledTime: t,
              active: true
            }))
          );
        }
        const actionLabel = confirmedByParent && !currentMed.confirmedByParent ? `${ctx.member.displayName} confirm\xF3 los horarios de ${name?.trim() || currentMed.name}.` : `${ctx.member.displayName} actualiz\xF3 la configuraci\xF3n de ${name?.trim() || currentMed.name}.`;
        await tx.insert(auditLogs).values({
          familyGroupId: ctx.familyGroup.id,
          profileId: ctx.profile.id,
          actorLabel: ctx.member.displayName,
          action: "medication_updated",
          entityType: "medication",
          entityId: medId,
          description: actionLabel,
          metadata: {
            times: validTimes,
            durationDays: nextDuration,
            active: active ?? currentMed.active
          }
        });
      });
      broadcastToFamily(ctx.familyGroup.id, "family:sync", {
        reason: "medication_updated",
        medicationId: medId
      });
      const snapshot = await getFullFamilySnapshot(ctx.familyGroup.id, ctx.profile.id);
      res.json(snapshot);
    } catch (error) {
      console.error("Error in PATCH /api/medications/:id:", error);
      res.status(500).json({ error: "No se pudo actualizar el medicamento." });
    }
  });
  app2.post("/api/doses", requireAuth, async (req, res) => {
    try {
      const ctx = await getFamilyContextByUid(req.user.uid);
      if (!ctx?.familyGroup || !ctx.child || !ctx.member) {
        res.status(403).json({ error: "Acceso denegado." });
        return;
      }
      const {
        medicationId,
        scheduleId,
        scheduledAt,
        administeredAt,
        status,
        notes,
        clientMutationId
      } = req.body;
      if (!medicationId || !scheduledAt) {
        res.status(400).json({ error: "Faltan datos de la dosis programada." });
        return;
      }
      const scheduledDate = new Date(scheduledAt);
      if (Number.isNaN(scheduledDate.getTime())) {
        res.status(400).json({ error: "Fecha programada inv\xE1lida." });
        return;
      }
      const medRows = await db.select().from(medications).where(and3(eq4(medications.id, medicationId), eq4(medications.childId, ctx.child.id))).limit(1);
      if (medRows.length === 0) {
        res.status(404).json({ error: "Medicamento no encontrado." });
        return;
      }
      const med = medRows[0];
      if (clientMutationId) {
        const byMutation = await db.select().from(doseLogs).where(eq4(doseLogs.clientMutationId, clientMutationId)).limit(1);
        if (byMutation.length > 0) {
          const snapshot2 = await getFullFamilySnapshot(ctx.familyGroup.id, ctx.profile.id);
          res.json({ alreadyProcessed: true, doseLog: byMutation[0], snapshot: snapshot2 });
          return;
        }
      }
      const existingSlot = await db.select().from(doseLogs).where(and3(eq4(doseLogs.medicationId, med.id), eq4(doseLogs.scheduledAt, scheduledDate))).limit(1);
      if (existingSlot.length > 0) {
        const winner = existingSlot[0];
        res.status(409).json({
          error: `Esta dosis ya fue registrada por ${winner.administeredByLabel}.`,
          existingDoseLog: winner
        });
        return;
      }
      const safeStatus = status === "omitted" ? "omitted" : status === "late" ? "late" : "administered";
      const realAdminDate = safeStatus === "omitted" ? null : administeredAt && !Number.isNaN(new Date(administeredAt).getTime()) ? new Date(administeredAt) : /* @__PURE__ */ new Date();
      const createdLog = await db.transaction(async (tx) => {
        const [inserted] = await tx.insert(doseLogs).values({
          medicationId: med.id,
          scheduleId: scheduleId ?? null,
          scheduledAt: scheduledDate,
          administeredAt: realAdminDate,
          administeredByProfileId: ctx.profile.id,
          administeredByLabel: ctx.member.displayName,
          status: safeStatus,
          notes: (notes || "").trim(),
          clientMutationId: clientMutationId || null
        }).returning();
        const statusText = safeStatus === "omitted" ? "marc\xF3 como omitida" : safeStatus === "late" ? "registr\xF3 fuera de horario" : "administr\xF3";
        await tx.insert(auditLogs).values({
          familyGroupId: ctx.familyGroup.id,
          profileId: ctx.profile.id,
          actorLabel: ctx.member.displayName,
          action: safeStatus === "omitted" ? "dose_omitted" : safeStatus === "late" ? "dose_late" : "dose_administered",
          entityType: "dose_log",
          entityId: inserted.id,
          description: `${ctx.member.displayName} ${statusText} ${med.name} (${med.dose} ${med.unit}).`,
          metadata: {
            medicationId: med.id,
            medicationName: med.name,
            dose: `${med.dose} ${med.unit}`,
            scheduledAt: scheduledDate.toISOString(),
            administeredAt: realAdminDate?.toISOString() ?? null,
            status: safeStatus,
            notes: (notes || "").trim()
          }
        });
        return inserted;
      });
      await cancelPendingRemindersForDose(med.id, scheduledDate, createdLog.id);
      broadcastToFamily(ctx.familyGroup.id, "family:sync", {
        reason: "dose_logged",
        doseLogId: createdLog.id
      });
      const snapshot = await getFullFamilySnapshot(ctx.familyGroup.id, ctx.profile.id);
      res.status(201).json({ doseLog: createdLog, snapshot });
    } catch (error) {
      const pgCode = typeof error === "object" && error !== null && "code" in error ? String(error.code) : "";
      if (pgCode === "23505") {
        res.status(409).json({
          error: "El otro cuidador acaba de registrar esta misma dosis hace un instante."
        });
        return;
      }
      console.error("Error in POST /api/doses:", error);
      res.status(500).json({ error: "No se pudo registrar la dosis." });
    }
  });
  app2.post("/api/care/complete", requireAuth, async (req, res) => {
    try {
      const ctx = await getFamilyContextByUid(req.user.uid);
      if (!ctx?.familyGroup || !ctx.child || !ctx.member) {
        res.status(403).json({ error: "Acceso denegado." });
        return;
      }
      const { careActivityId, completedAt, observations, photoBase64, photoMimeType, clientMutationId } = req.body;
      const activityRows = careActivityId ? await db.select().from(careActivities).where(and3(eq4(careActivities.id, careActivityId), eq4(careActivities.childId, ctx.child.id))).limit(1) : await db.select().from(careActivities).where(eq4(careActivities.childId, ctx.child.id)).limit(1);
      if (activityRows.length === 0) {
        res.status(404).json({ error: "Actividad de curaci\xF3n no encontrada." });
        return;
      }
      const activity = activityRows[0];
      if (clientMutationId) {
        const existing = await db.select().from(careLogs).where(eq4(careLogs.clientMutationId, clientMutationId)).limit(1);
        if (existing.length > 0) {
          const snapshot2 = await getFullFamilySnapshot(ctx.familyGroup.id, ctx.profile.id);
          res.json({ alreadyProcessed: true, snapshot: snapshot2 });
          return;
        }
      }
      const completedDate = completedAt && !Number.isNaN(new Date(completedAt).getTime()) ? new Date(completedAt) : /* @__PURE__ */ new Date();
      const completedDateStr = getDatePartsInTimeZone(
        completedDate,
        ctx.familyGroup.timezone
      ).dateStr;
      const nextDueDate = addDaysToDateStr(completedDateStr, activity.frequencyDays);
      const existingLogs = await db.select({ id: careLogs.id }).from(careLogs).where(eq4(careLogs.careActivityId, activity.id));
      const cleaningNumber = existingLogs.length + 1;
      await db.transaction(async (tx) => {
        const [careLog] = await tx.insert(careLogs).values({
          careActivityId: activity.id,
          cleaningNumber,
          completedAt: completedDate,
          completedByProfileId: ctx.profile.id,
          completedByLabel: ctx.member.displayName,
          observations: (observations || "").trim(),
          clientMutationId: clientMutationId || null
        }).returning();
        await tx.update(careActivities).set({
          lastCompletedAt: completedDate,
          nextDueDate
        }).where(eq4(careActivities.id, activity.id));
        await tx.insert(auditLogs).values({
          familyGroupId: ctx.familyGroup.id,
          profileId: ctx.profile.id,
          actorLabel: ctx.member.displayName,
          action: "care_completed",
          entityType: "care_log",
          entityId: careLog.id,
          description: `${ctx.member.displayName} realiz\xF3 la curaci\xF3n #${cleaningNumber} y cambio de vendaje.`,
          metadata: {
            cleaningNumber,
            nextDueDate,
            observations: (observations || "").trim()
          }
        });
        if (photoBase64 && photoMimeType && /^image\/(jpeg|jpg|png|webp)$/i.test(photoMimeType)) {
          const cleanBase64 = photoBase64.replace(/^data:image\/\w+;base64,/, "");
          const [photo] = await tx.insert(woundPhotos).values({
            childId: ctx.child.id,
            careLogId: careLog.id,
            storagePath: `private/family_${ctx.familyGroup.id}/care_${careLog.id}_${Date.now()}`,
            mimeType: photoMimeType,
            imageDataBase64: cleanBase64,
            capturedAt: completedDate,
            uploadedByProfileId: ctx.profile.id,
            uploadedByLabel: ctx.member.displayName,
            notes: (observations || "").trim()
          }).returning();
          await tx.insert(auditLogs).values({
            familyGroupId: ctx.familyGroup.id,
            profileId: ctx.profile.id,
            actorLabel: ctx.member.displayName,
            action: "photo_uploaded",
            entityType: "wound_photo",
            entityId: photo.id,
            description: `${ctx.member.displayName} registr\xF3 una fotograf\xEDa en la curaci\xF3n #${cleaningNumber}.`,
            metadata: { careLogId: careLog.id, cleaningNumber }
          });
        }
      });
      broadcastToFamily(ctx.familyGroup.id, "family:sync", { reason: "care_completed" });
      const snapshot = await getFullFamilySnapshot(ctx.familyGroup.id, ctx.profile.id);
      res.status(201).json(snapshot);
    } catch (error) {
      console.error("Error in POST /api/care/complete:", error);
      res.status(500).json({ error: "No se pudo registrar la curaci\xF3n." });
    }
  });
  app2.patch("/api/care/:id", requireAuth, async (req, res) => {
    try {
      const ctx = await getFamilyContextByUid(req.user.uid);
      if (!ctx?.familyGroup || !ctx.child || !ctx.member) {
        res.status(403).json({ error: "Acceso denegado." });
        return;
      }
      const careId = Number(req.params["id"]);
      const existingRows = await db.select().from(careActivities).where(and3(eq4(careActivities.id, careId), eq4(careActivities.childId, ctx.child.id))).limit(1);
      if (existingRows.length === 0) {
        res.status(404).json({ error: "Curaci\xF3n no encontrada." });
        return;
      }
      const existing = existingRows[0];
      const { frequencyDays, startDate, reminderTime } = req.body;
      const nextFreq = Math.max(1, Math.min(30, Number(frequencyDays) || existing.frequencyDays));
      const nextStart = startDate && /^\d{4}-\d{2}-\d{2}$/.test(startDate) ? startDate : existing.startDate;
      const baseDate = existing.lastCompletedAt ? getDatePartsInTimeZone(existing.lastCompletedAt, ctx.familyGroup.timezone).dateStr : nextStart;
      const nextDue = existing.lastCompletedAt ? addDaysToDateStr(baseDate, nextFreq) : nextStart;
      await db.update(careActivities).set({
        frequencyDays: nextFreq,
        startDate: nextStart,
        nextDueDate: nextDue,
        reminderTime: reminderTime && /^\d{2}:\d{2}$/.test(reminderTime) ? reminderTime : existing.reminderTime
      }).where(eq4(careActivities.id, careId));
      await db.insert(auditLogs).values({
        familyGroupId: ctx.familyGroup.id,
        profileId: ctx.profile.id,
        actorLabel: ctx.member.displayName,
        action: "care_config_updated",
        entityType: "care_activity",
        entityId: careId,
        description: `${ctx.member.displayName} configur\xF3 curaciones cada ${nextFreq} d\xEDas.`
      });
      broadcastToFamily(ctx.familyGroup.id, "family:sync", { reason: "care_updated" });
      const snapshot = await getFullFamilySnapshot(ctx.familyGroup.id, ctx.profile.id);
      res.json(snapshot);
    } catch (error) {
      console.error("Error in PATCH /api/care/:id:", error);
      res.status(500).json({ error: "No se pudo actualizar la configuraci\xF3n de curaciones." });
    }
  });
  app2.post("/api/photos", requireAuth, async (req, res) => {
    try {
      const ctx = await getFamilyContextByUid(req.user.uid);
      if (!ctx?.familyGroup || !ctx.child || !ctx.member) {
        res.status(403).json({ error: "Acceso denegado." });
        return;
      }
      const { careLogId, mimeType, imageBase64, capturedAt, notes } = req.body;
      if (!imageBase64 || !mimeType || !/^image\/(jpeg|jpg|png|webp)$/i.test(mimeType)) {
        res.status(400).json({ error: "Formato de imagen no v\xE1lido (usa JPG, PNG o WebP)." });
        return;
      }
      const cleanBase64 = imageBase64.replace(/^data:image\/\w+;base64,/, "");
      if (cleanBase64.length > 1e7) {
        res.status(413).json({ error: "La imagen es demasiado grande. Intenta comprimirla." });
        return;
      }
      let validCareLogId = null;
      if (careLogId) {
        const careRows = await db.select({ id: careLogs.id }).from(careLogs).innerJoin(careActivities, eq4(careLogs.careActivityId, careActivities.id)).where(and3(eq4(careLogs.id, careLogId), eq4(careActivities.childId, ctx.child.id))).limit(1);
        if (careRows.length > 0) {
          validCareLogId = careRows[0].id;
        }
      }
      const capturedDate = capturedAt && !Number.isNaN(new Date(capturedAt).getTime()) ? new Date(capturedAt) : /* @__PURE__ */ new Date();
      const [inserted] = await db.insert(woundPhotos).values({
        childId: ctx.child.id,
        careLogId: validCareLogId,
        storagePath: `private/family_${ctx.familyGroup.id}/photo_${Date.now()}`,
        mimeType,
        imageDataBase64: cleanBase64,
        capturedAt: capturedDate,
        uploadedByProfileId: ctx.profile.id,
        uploadedByLabel: ctx.member.displayName,
        notes: (notes || "").trim()
      }).returning();
      await db.insert(auditLogs).values({
        familyGroupId: ctx.familyGroup.id,
        profileId: ctx.profile.id,
        actorLabel: ctx.member.displayName,
        action: "photo_uploaded",
        entityType: "wound_photo",
        entityId: inserted.id,
        description: `${ctx.member.displayName} subi\xF3 una fotograf\xEDa de evoluci\xF3n.`,
        metadata: { careLogId: validCareLogId, notes: (notes || "").trim() }
      });
      broadcastToFamily(ctx.familyGroup.id, "family:sync", { reason: "photo_uploaded" });
      const snapshot = await getFullFamilySnapshot(ctx.familyGroup.id, ctx.profile.id);
      res.status(201).json(snapshot);
    } catch (error) {
      console.error("Error in POST /api/photos:", error);
      res.status(500).json({ error: "No se pudo guardar la fotograf\xEDa." });
    }
  });
  app2.get("/api/photos/:id/view", async (req, res) => {
    try {
      const photoId = Number(req.params["id"]);
      const fg = Number(req.query["fg"]);
      const exp = Number(req.query["exp"]);
      const sig = String(req.query["sig"] || "");
      if (!Number.isInteger(photoId) || !Number.isInteger(fg)) {
        res.status(400).send("Solicitud inv\xE1lida");
        return;
      }
      const valid = await verifySignedPhotoToken(photoId, fg, exp, sig);
      if (!valid) {
        res.status(403).send("Enlace expirado o sin autorizaci\xF3n");
        return;
      }
      const rows = await db.select({
        mimeType: woundPhotos.mimeType,
        imageDataBase64: woundPhotos.imageDataBase64,
        familyGroupId: children.familyGroupId
      }).from(woundPhotos).innerJoin(children, eq4(woundPhotos.childId, children.id)).where(and3(eq4(woundPhotos.id, photoId), eq4(children.familyGroupId, fg))).limit(1);
      if (rows.length === 0) {
        res.status(404).send("Fotograf\xEDa no encontrada");
        return;
      }
      const buf = Buffer.from(rows[0].imageDataBase64, "base64");
      res.setHeader("Content-Type", rows[0].mimeType);
      res.setHeader("Cache-Control", "private, max-age=600");
      res.send(buf);
    } catch (error) {
      console.error("Error serving signed photo:", error);
      res.status(500).send("Error al cargar fotograf\xEDa");
    }
  });
  app2.post("/api/history/annotate", requireAuth, async (req, res) => {
    try {
      const ctx = await getFamilyContextByUid(req.user.uid);
      if (!ctx?.familyGroup || !ctx.member) {
        res.status(403).json({ error: "Acceso denegado." });
        return;
      }
      const { parentAuditId, note } = req.body;
      if (!note || !note.trim()) {
        res.status(400).json({ error: "Escribe la aclaraci\xF3n o anotaci\xF3n m\xE9dica." });
        return;
      }
      let validParentId = null;
      if (parentAuditId) {
        const parentRows = await db.select({ id: auditLogs.id }).from(auditLogs).where(
          and3(
            eq4(auditLogs.id, parentAuditId),
            eq4(auditLogs.familyGroupId, ctx.familyGroup.id)
          )
        ).limit(1);
        if (parentRows.length > 0) {
          validParentId = parentRows[0].id;
        }
      }
      await db.insert(auditLogs).values({
        familyGroupId: ctx.familyGroup.id,
        profileId: ctx.profile.id,
        actorLabel: ctx.member.displayName,
        action: "annotation_added",
        entityType: "audit_log",
        entityId: validParentId,
        parentAuditId: validParentId,
        description: `${ctx.member.displayName} agreg\xF3 una anotaci\xF3n: "${note.trim()}"`,
        metadata: { note: note.trim(), parentAuditId: validParentId }
      });
      broadcastToFamily(ctx.familyGroup.id, "family:sync", { reason: "history_annotated" });
      const snapshot = await getFullFamilySnapshot(ctx.familyGroup.id, ctx.profile.id);
      res.status(201).json(snapshot);
    } catch (error) {
      console.error("Error in POST /api/history/annotate:", error);
      res.status(500).json({ error: "No se pudo guardar la anotaci\xF3n." });
    }
  });
  app2.patch("/api/settings", requireAuth, async (req, res) => {
    try {
      const ctx = await getFamilyContextByUid(req.user.uid);
      if (!ctx?.familyGroup || !ctx.child || !ctx.member) {
        res.status(403).json({ error: "Acceso denegado." });
        return;
      }
      const {
        childName,
        treatmentStartDate,
        timezone,
        displayName,
        role,
        notifyEnabled,
        followupMinutes
      } = req.body;
      await db.transaction(async (tx) => {
        if (timezone && isValidTimeZone(timezone)) {
          await tx.update(familyGroups).set({
            timezone,
            ...childName?.trim() ? { name: `Cuidado de ${childName.trim()}` } : {}
          }).where(eq4(familyGroups.id, ctx.familyGroup.id));
        } else if (childName?.trim()) {
          await tx.update(familyGroups).set({ name: `Cuidado de ${childName.trim()}` }).where(eq4(familyGroups.id, ctx.familyGroup.id));
        }
        if (childName?.trim() || treatmentStartDate && /^\d{4}-\d{2}-\d{2}$/.test(treatmentStartDate)) {
          await tx.update(children).set({
            ...childName?.trim() ? { name: childName.trim() } : {},
            ...treatmentStartDate && /^\d{4}-\d{2}-\d{2}$/.test(treatmentStartDate) ? { treatmentStartDate } : {}
          }).where(eq4(children.id, ctx.child.id));
        }
        if (displayName?.trim() || role) {
          const nextRole = role === "papa" || role === "mama" ? role : ctx.member.role;
          await tx.update(familyMembers).set({
            ...displayName?.trim() ? { displayName: displayName.trim() } : {},
            role: nextRole
          }).where(eq4(familyMembers.id, ctx.member.id));
        }
        if (notifyEnabled !== void 0 || followupMinutes !== void 0 || displayName?.trim()) {
          await tx.update(profiles).set({
            ...notifyEnabled !== void 0 ? { notifyEnabled: Boolean(notifyEnabled) } : {},
            ...followupMinutes !== void 0 ? { followupMinutes: Math.max(5, Math.min(60, Number(followupMinutes) || 20)) } : {},
            ...displayName?.trim() ? { fullName: displayName.trim() } : {}
          }).where(eq4(profiles.id, ctx.profile.id));
        }
        await tx.insert(auditLogs).values({
          familyGroupId: ctx.familyGroup.id,
          profileId: ctx.profile.id,
          actorLabel: displayName?.trim() || ctx.member.displayName,
          action: "settings_updated",
          entityType: "family_group",
          entityId: ctx.familyGroup.id,
          description: `${displayName?.trim() || ctx.member.displayName} actualiz\xF3 las preferencias de cuidado.`
        });
      });
      broadcastToFamily(ctx.familyGroup.id, "family:sync", { reason: "settings_updated" });
      const snapshot = await getFullFamilySnapshot(ctx.familyGroup.id, ctx.profile.id);
      res.json(snapshot);
    } catch (error) {
      console.error("Error in PATCH /api/settings:", error);
      res.status(500).json({ error: "No se pudieron guardar los ajustes." });
    }
  });
  app2.post("/api/push/subscribe", requireAuth, async (req, res) => {
    try {
      const ctx = await getFamilyContextByUid(req.user.uid);
      if (!ctx?.profile) {
        res.status(404).json({ error: "Perfil no encontrado." });
        return;
      }
      const { subscription } = req.body;
      if (!subscription?.endpoint) {
        res.status(400).json({ error: "Suscripci\xF3n Push inv\xE1lida." });
        return;
      }
      await db.insert(notificationSubscriptions).values({
        profileId: ctx.profile.id,
        endpoint: subscription.endpoint,
        subscriptionData: subscription,
        userAgent: String(req.headers["user-agent"] || ""),
        active: true
      }).onConflictDoUpdate({
        target: notificationSubscriptions.endpoint,
        set: {
          profileId: ctx.profile.id,
          subscriptionData: subscription,
          active: true
        }
      });
      await db.update(profiles).set({ notifyEnabled: true }).where(eq4(profiles.id, ctx.profile.id));
      res.json({ subscribed: true });
    } catch (error) {
      console.error("Error in POST /api/push/subscribe:", error);
      res.status(500).json({ error: "No se pudo activar la suscripci\xF3n de notificaciones." });
    }
  });
  app2.post("/api/push/unsubscribe", requireAuth, async (req, res) => {
    try {
      const ctx = await getFamilyContextByUid(req.user.uid);
      if (!ctx?.profile) {
        res.status(404).json({ error: "Perfil no encontrado." });
        return;
      }
      await db.update(notificationSubscriptions).set({ active: false }).where(eq4(notificationSubscriptions.profileId, ctx.profile.id));
      await db.update(profiles).set({ notifyEnabled: false }).where(eq4(profiles.id, ctx.profile.id));
      res.json({ subscribed: false });
    } catch (error) {
      console.error("Error in POST /api/push/unsubscribe:", error);
      res.status(500).json({ error: "No se pudo desactivar las notificaciones." });
    }
  });
  app2.post("/api/push/test", requireAuth, async (req, res) => {
    try {
      const ctx = await getFamilyContextByUid(req.user.uid);
      if (!ctx?.profile) {
        res.status(404).json({ error: "Perfil no encontrado." });
        return;
      }
      const result = await sendWebPushToProfile(
        ctx.profile.id,
        {
          title: "\u{1F499} \xA1Hora de cuidar a Cris!",
          body: "Prueba exitosa: recibir\xE1s aqu\xED los recordatorios de medicamentos y curaciones.",
          tag: `test-${Date.now()}`,
          url: "/"
        },
        {
          dedupeKey: `test:${ctx.profile.id}:${Date.now()}`,
          scheduledAt: /* @__PURE__ */ new Date()
        }
      );
      res.json(result);
    } catch (error) {
      console.error("Error in POST /api/push/test:", error);
      res.status(500).json({ error: "No se pudo enviar la notificaci\xF3n de prueba." });
    }
  });
  app2.use((err, _req, res, _next) => {
    console.error("Unhandled Express error:", err);
    if (res.headersSent) return;
    res.status(500).json({ error: "Error interno en el servidor." });
  });
  return app2;
}

// src/server/vercel-entry.ts
var app = null;
function handler(req, res) {
  try {
    if (!app) {
      app = createApp();
    }
    return app(req, res);
  } catch (err) {
    console.error("Vercel serverless handler error:", err);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.end(
        JSON.stringify({
          error: err instanceof Error ? `Error al iniciar el servidor: ${err.message}` : "Error al iniciar el servidor."
        })
      );
    }
  }
}
export {
  handler as default
};
