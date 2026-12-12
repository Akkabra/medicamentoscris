import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const profiles = pgTable('profiles', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  fullName: text('full_name').notNull(),
  email: text('email').notNull(),
  notifyEnabled: boolean('notify_enabled').notNull().default(true),
  followupMinutes: integer('followup_minutes').notNull().default(20),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const familyGroups = pgTable('family_groups', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  inviteCode: text('invite_code').notNull().unique(),
  timezone: text('timezone').notNull().default('America/Bogota'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const familyMembers = pgTable(
  'family_members',
  {
    id: serial('id').primaryKey(),
    familyGroupId: integer('family_group_id')
      .references(() => familyGroups.id, { onDelete: 'cascade' })
      .notNull(),
    profileId: integer('profile_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    role: text('role').notNull(), // 'papa' | 'mama' | 'cuidador'
    displayName: text('display_name').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('family_members_group_profile_uidx').on(table.familyGroupId, table.profileId),
  ],
);

export const children = pgTable('children', {
  id: serial('id').primaryKey(),
  familyGroupId: integer('family_group_id')
    .references(() => familyGroups.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull().default('Cristopher'),
  birthDate: text('birth_date'),
  treatmentStartDate: text('treatment_start_date').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const medications = pgTable('medications', {
  id: serial('id').primaryKey(),
  childId: integer('child_id')
    .references(() => children.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  presentation: text('presentation').notNull(),
  dose: text('dose').notNull(),
  unit: text('unit').notNull(),
  frequency: integer('frequency').notNull(),
  durationDays: integer('duration_days').notNull(),
  startDate: text('start_date').notNull(),
  endDate: text('end_date').notNull(),
  instructions: text('instructions').default('').notNull(),
  confirmedByParent: boolean('confirmed_by_parent').notNull().default(false),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const medicationSchedules = pgTable('medication_schedules', {
  id: serial('id').primaryKey(),
  medicationId: integer('medication_id')
    .references(() => medications.id, { onDelete: 'cascade' })
    .notNull(),
  scheduledTime: text('scheduled_time').notNull(), // 'HH:mm' in family timezone
  active: boolean('active').notNull().default(true),
});

export const doseLogs = pgTable(
  'dose_logs',
  {
    id: serial('id').primaryKey(),
    medicationId: integer('medication_id')
      .references(() => medications.id, { onDelete: 'cascade' })
      .notNull(),
    scheduleId: integer('schedule_id').references(() => medicationSchedules.id, {
      onDelete: 'set null',
    }),
    scheduledAt: timestamp('scheduled_at', { withTimezone: true }).notNull(),
    administeredAt: timestamp('administered_at', { withTimezone: true }),
    administeredByProfileId: integer('administered_by_profile_id')
      .references(() => profiles.id, { onDelete: 'restrict' })
      .notNull(),
    administeredByLabel: text('administered_by_label').notNull(),
    status: text('status').notNull(), // 'administered' | 'late' | 'omitted'
    notes: text('notes').default('').notNull(),
    clientMutationId: text('client_mutation_id').unique(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('dose_logs_med_scheduled_uidx').on(table.medicationId, table.scheduledAt),
  ],
);

export const careActivities = pgTable('care_activities', {
  id: serial('id').primaryKey(),
  childId: integer('child_id')
    .references(() => children.id, { onDelete: 'cascade' })
    .notNull(),
  activityType: text('activity_type').notNull(),
  frequencyDays: integer('frequency_days').notNull().default(4),
  startDate: text('start_date').notNull(),
  nextDueDate: text('next_due_date').notNull(),
  lastCompletedAt: timestamp('last_completed_at', { withTimezone: true }),
  reminderTime: text('reminder_time').notNull().default('09:00'),
  active: boolean('active').notNull().default(true),
});

export const careLogs = pgTable('care_logs', {
  id: serial('id').primaryKey(),
  careActivityId: integer('care_activity_id')
    .references(() => careActivities.id, { onDelete: 'cascade' })
    .notNull(),
  cleaningNumber: integer('cleaning_number').notNull(),
  completedAt: timestamp('completed_at', { withTimezone: true }).notNull(),
  completedByProfileId: integer('completed_by_profile_id')
    .references(() => profiles.id, { onDelete: 'restrict' })
    .notNull(),
  completedByLabel: text('completed_by_label').notNull(),
  observations: text('observations').default('').notNull(),
  clientMutationId: text('client_mutation_id').unique(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const woundPhotos = pgTable('wound_photos', {
  id: serial('id').primaryKey(),
  childId: integer('child_id')
    .references(() => children.id, { onDelete: 'cascade' })
    .notNull(),
  careLogId: integer('care_log_id').references(() => careLogs.id, {
    onDelete: 'set null',
  }),
  storagePath: text('storage_path').notNull(),
  mimeType: text('mime_type').notNull(),
  imageDataBase64: text('image_data_base64').notNull(),
  capturedAt: timestamp('captured_at', { withTimezone: true }).notNull(),
  uploadedAt: timestamp('uploaded_at', { withTimezone: true }).defaultNow().notNull(),
  uploadedByProfileId: integer('uploaded_by_profile_id')
    .references(() => profiles.id, { onDelete: 'restrict' })
    .notNull(),
  uploadedByLabel: text('uploaded_by_label').notNull(),
  notes: text('notes').default('').notNull(),
});

export const notificationSubscriptions = pgTable('notification_subscriptions', {
  id: serial('id').primaryKey(),
  profileId: integer('profile_id')
    .references(() => profiles.id, { onDelete: 'cascade' })
    .notNull(),
  endpoint: text('endpoint').notNull().unique(),
  subscriptionData: jsonb('subscription_data').notNull(),
  userAgent: text('user_agent').default('').notNull(),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const notificationLogs = pgTable('notification_logs', {
  id: serial('id').primaryKey(),
  profileId: integer('profile_id')
    .references(() => profiles.id, { onDelete: 'cascade' })
    .notNull(),
  medicationId: integer('medication_id').references(() => medications.id, {
    onDelete: 'set null',
  }),
  careActivityId: integer('care_activity_id').references(() => careActivities.id, {
    onDelete: 'set null',
  }),
  doseLogId: integer('dose_log_id').references(() => doseLogs.id, {
    onDelete: 'set null',
  }),
  dedupeKey: text('dedupe_key').notNull().unique(),
  scheduledAt: timestamp('scheduled_at', { withTimezone: true }).notNull(),
  sentAt: timestamp('sent_at', { withTimezone: true }),
  status: text('status').notNull(), // 'sent' | 'failed' | 'cancelled'
  payload: jsonb('payload'),
});

export const auditLogs = pgTable('audit_logs', {
  id: serial('id').primaryKey(),
  familyGroupId: integer('family_group_id')
    .references(() => familyGroups.id, { onDelete: 'cascade' })
    .notNull(),
  profileId: integer('profile_id')
    .references(() => profiles.id, { onDelete: 'restrict' })
    .notNull(),
  actorLabel: text('actor_label').notNull(),
  action: text('action').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: integer('entity_id'),
  description: text('description').notNull(),
  metadata: jsonb('metadata'),
  parentAuditId: integer('parent_audit_id'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const systemKeys = pgTable('system_keys', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const familyGroupsRelations = relations(familyGroups, ({ many }) => ({
  members: many(familyMembers),
  children: many(children),
  auditLogs: many(auditLogs),
}));

export const familyMembersRelations = relations(familyMembers, ({ one }) => ({
  familyGroup: one(familyGroups, {
    fields: [familyMembers.familyGroupId],
    references: [familyGroups.id],
  }),
  profile: one(profiles, {
    fields: [familyMembers.profileId],
    references: [profiles.id],
  }),
}));

export const medicationsRelations = relations(medications, ({ many }) => ({
  schedules: many(medicationSchedules),
  doseLogs: many(doseLogs),
}));

export const medicationSchedulesRelations = relations(medicationSchedules, ({ one }) => ({
  medication: one(medications, {
    fields: [medicationSchedules.medicationId],
    references: [medications.id],
  }),
}));
