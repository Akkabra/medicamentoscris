import express from 'express';
import { and, eq } from 'drizzle-orm';
import { ensureExternalSchemaReady } from '../db/ensure-schema.ts';
import { db } from '../db/index.ts';
import {
  auditLogs,
  careActivities,
  careLogs,
  children,
  doseLogs,
  familyGroups,
  familyMembers,
  medications,
  medicationSchedules,
  notificationSubscriptions,
  profiles,
  woundPhotos,
} from '../db/schema.ts';
import { requireAuth, type AuthRequest } from '../middleware/auth.ts';
import { getVapidKeys, verifySignedPhotoToken } from './crypto.ts';
import {
  createFamilySpace,
  getFamilyContextByUid,
  getFullFamilySnapshot,
  joinFamilySpace,
  upsertProfile,
} from './family-service.ts';
import {
  cancelPendingRemindersForDose,
  runReminderTick,
  sendWebPushToProfile,
} from './push.ts';
import { broadcastToFamily, getOnlineCaregivers } from './realtime-hub.ts';
import {
  addDaysToDateStr,
  getDatePartsInTimeZone,
  isValidTimeZone,
} from './time.ts';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '12mb' }));

  // Health check (no DB probe)
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'cris-control-medicamentos' });
  });

  // Auto-create tables on external PostgreSQL (e.g. Neon on Vercel) if not yet initialized
  app.use('/api', async (_req, res, next) => {
    try {
      await ensureExternalSchemaReady();
      next();
    } catch (error) {
      console.error('Error initializing external PostgreSQL schema:', error);
      res.status(500).json({ error: 'No se pudo inicializar la base de datos.' });
    }
  });

  // Cron endpoint for serverless platforms (Vercel Cron / external scheduler)
  app.get('/api/cron/reminders', async (req, res) => {
    const cronSecret = process.env['CRON_SECRET']?.trim();
    if (cronSecret) {
      const authHeader = req.headers.authorization;
      if (authHeader !== `Bearer ${cronSecret}`) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }
    }
    await runReminderTick();
    res.json({ ok: true, checkedAt: new Date().toISOString() });
  });

  // Get current authenticated profile & family status
  app.get('/api/me', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email || '';
      const name = req.user!.name as string | undefined;

      const profile = await upsertProfile(uid, email, name);
      const ctx = await getFamilyContextByUid(uid);
      const vapid = await getVapidKeys();

      res.json({
        profile,
        member: ctx?.member ?? null,
        familyGroup: ctx?.familyGroup ?? null,
        child: ctx?.child ?? null,
        vapidPublicKey: vapid.publicKey,
      });
    } catch (error) {
      console.error('Error in GET /api/me:', error);
      res.status(500).json({ error: 'No se pudo cargar tu perfil. Intenta de nuevo.' });
    }
  });

  // Create family space (Parent 1 onboarding)
  app.post('/api/family/create', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email || '';
      const { role, displayName, childName, treatmentStartDate, timezone } = req.body as {
        role?: 'papa' | 'mama' | 'cuidador';
        displayName?: string;
        childName?: string;
        treatmentStartDate?: string;
        timezone?: string;
      };

      const profile = await upsertProfile(uid, email, displayName);
      const existing = await getFamilyContextByUid(uid);
      if (existing?.familyGroup) {
        const snapshot = await getFullFamilySnapshot(existing.familyGroup.id, profile.id);
        res.json(snapshot);
        return;
      }

      const safeRole = role === 'mama' || role === 'papa' ? role : 'cuidador';
      const safeDisplayName = (displayName || profile.fullName || 'Cuidador').trim();
      const safeChildName = (childName || 'Cristopher').trim();
      const safeTz = timezone && isValidTimeZone(timezone) ? timezone : 'America/Bogota';

      const created = await createFamilySpace({
        profileId: profile.id,
        role: safeRole,
        displayName: safeDisplayName,
        childName: safeChildName,
        treatmentStartDate,
        timezone: safeTz,
      });

      const snapshot = await getFullFamilySnapshot(created.group.id, profile.id);
      res.status(201).json(snapshot);
    } catch (error) {
      console.error('Error in POST /api/family/create:', error);
      res.status(500).json({ error: 'No se pudo crear el espacio familiar.' });
    }
  });

  // Join existing family space via invite code (Parent 2 onboarding)
  app.post('/api/family/join', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email || '';
      const { inviteCode, role, displayName } = req.body as {
        inviteCode?: string;
        role?: 'papa' | 'mama' | 'cuidador';
        displayName?: string;
      };

      if (!inviteCode || !inviteCode.trim()) {
        res.status(400).json({ error: 'Debes ingresar el código de invitación.' });
        return;
      }

      const profile = await upsertProfile(uid, email, displayName);
      const existing = await getFamilyContextByUid(uid);
      if (existing?.familyGroup) {
        const snapshot = await getFullFamilySnapshot(existing.familyGroup.id, profile.id);
        res.json(snapshot);
        return;
      }

      const safeRole = role === 'mama' || role === 'papa' ? role : 'cuidador';
      const safeDisplayName = (displayName || profile.fullName || 'Cuidador').trim();

      const joined = await joinFamilySpace({
        profileId: profile.id,
        inviteCode,
        role: safeRole,
        displayName: safeDisplayName,
      });

      broadcastToFamily(joined.group.id, 'family:sync', { reason: 'caregiver_joined' });
      const snapshot = await getFullFamilySnapshot(joined.group.id, profile.id);
      res.json(snapshot);
    } catch (error) {
      console.error('Error in POST /api/family/join:', error);
      const msg = error instanceof Error ? error.message : 'No se pudo unir al espacio familiar.';
      res.status(400).json({ error: msg });
    }
  });

  // Full family synchronized snapshot
  app.get('/api/family/snapshot', requireAuth, async (req: AuthRequest, res) => {
    try {
      const ctx = await getFamilyContextByUid(req.user!.uid);
      if (!ctx?.familyGroup || !ctx.profile) {
        res.status(404).json({ error: 'Aún no perteneces a un espacio familiar.' });
        return;
      }

      const snapshot = await getFullFamilySnapshot(ctx.familyGroup.id, ctx.profile.id);
      res.json({
        ...snapshot,
        onlineCaregivers: getOnlineCaregivers(ctx.familyGroup.id),
      });
    } catch (error) {
      console.error('Error in GET /api/family/snapshot:', error);
      res.status(500).json({ error: 'No se pudo sincronizar la información familiar.' });
    }
  });

  // Create new medication
  app.post('/api/medications', requireAuth, async (req: AuthRequest, res) => {
    try {
      const ctx = await getFamilyContextByUid(req.user!.uid);
      if (!ctx?.familyGroup || !ctx.child || !ctx.member) {
        res.status(403).json({ error: 'Acceso denegado.' });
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
        confirmedByParent,
      } = req.body as {
        name?: string;
        presentation?: string;
        dose?: string;
        unit?: string;
        frequency?: number;
        durationDays?: number;
        startDate?: string;
        instructions?: string;
        times?: string[];
        confirmedByParent?: boolean;
      };

      if (!name?.trim() || !dose?.trim() || !unit?.trim() || !Array.isArray(times) || times.length === 0) {
        res.status(400).json({ error: 'Completa nombre, dosis, unidad y al menos un horario.' });
        return;
      }

      const validTimes = times.filter((t) => /^\d{2}:\d{2}$/.test(t));
      if (validTimes.length === 0) {
        res.status(400).json({ error: 'Los horarios deben tener formato HH:mm.' });
        return;
      }

      const safeStart =
        startDate && /^\d{4}-\d{2}-\d{2}$/.test(startDate)
          ? startDate
          : getDatePartsInTimeZone(new Date(), ctx.familyGroup.timezone).dateStr;
      const safeDuration = Math.max(1, Math.min(90, Number(durationDays) || 7));
      const safeEnd = addDaysToDateStr(safeStart, safeDuration - 1);

      const createdMed = await db.transaction(async (tx) => {
        const [med] = await tx
          .insert(medications)
          .values({
            childId: ctx.child!.id,
            name: name.trim(),
            presentation: (presentation || 'Jarabe').trim(),
            dose: dose.trim(),
            unit: unit.trim(),
            frequency: Math.max(1, Number(frequency) || validTimes.length),
            durationDays: safeDuration,
            startDate: safeStart,
            endDate: safeEnd,
            instructions: (instructions || '').trim(),
            confirmedByParent: Boolean(confirmedByParent),
            active: true,
          })
          .returning();

        await tx.insert(medicationSchedules).values(
          validTimes.map((t) => ({
            medicationId: med.id,
            scheduledTime: t,
            active: true,
          })),
        );

        await tx.insert(auditLogs).values({
          familyGroupId: ctx.familyGroup!.id,
          profileId: ctx.profile.id,
          actorLabel: ctx.member!.displayName,
          action: 'medication_created',
          entityType: 'medication',
          entityId: med.id,
          description: `${ctx.member!.displayName} agregó ${med.name} (${med.dose} ${med.unit}, ${validTimes.join(', ')}).`,
          metadata: { times: validTimes, durationDays: safeDuration },
        });

        return med;
      });

      broadcastToFamily(ctx.familyGroup.id, 'family:sync', {
        reason: 'medication_created',
        medicationId: createdMed.id,
      });

      const snapshot = await getFullFamilySnapshot(ctx.familyGroup.id, ctx.profile.id);
      res.status(201).json(snapshot);
    } catch (error) {
      console.error('Error in POST /api/medications:', error);
      res.status(500).json({ error: 'No se pudo guardar el medicamento.' });
    }
  });

  // Update / confirm medication configuration (never alters historical dose logs)
  app.patch('/api/medications/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const ctx = await getFamilyContextByUid(req.user!.uid);
      if (!ctx?.familyGroup || !ctx.child || !ctx.member) {
        res.status(403).json({ error: 'Acceso denegado.' });
        return;
      }

      const medId = Number(req.params['id']);
      if (!Number.isInteger(medId)) {
        res.status(400).json({ error: 'Identificador de medicamento inválido.' });
        return;
      }

      const existingMedRows = await db
        .select()
        .from(medications)
        .where(and(eq(medications.id, medId), eq(medications.childId, ctx.child.id)))
        .limit(1);

      if (existingMedRows.length === 0) {
        res.status(404).json({ error: 'Medicamento no encontrado en este espacio familiar.' });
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
        active,
      } = req.body as {
        name?: string;
        presentation?: string;
        dose?: string;
        unit?: string;
        durationDays?: number;
        startDate?: string;
        instructions?: string;
        times?: string[];
        confirmedByParent?: boolean;
        active?: boolean;
      };

      const nextStart =
        startDate && /^\d{4}-\d{2}-\d{2}$/.test(startDate) ? startDate : currentMed.startDate;
      const nextDuration =
        durationDays !== undefined
          ? Math.max(1, Math.min(90, Number(durationDays) || currentMed.durationDays))
          : currentMed.durationDays;
      const nextEnd = addDaysToDateStr(nextStart, nextDuration - 1);

      const validTimes = Array.isArray(times)
        ? times.filter((t) => /^\d{2}:\d{2}$/.test(t))
        : null;

      await db.transaction(async (tx) => {
        await tx
          .update(medications)
          .set({
            name: name?.trim() || currentMed.name,
            presentation: presentation?.trim() || currentMed.presentation,
            dose: dose?.trim() || currentMed.dose,
            unit: unit?.trim() || currentMed.unit,
            durationDays: nextDuration,
            startDate: nextStart,
            endDate: nextEnd,
            frequency: validTimes && validTimes.length > 0 ? validTimes.length : currentMed.frequency,
            instructions:
              instructions !== undefined ? instructions.trim() : currentMed.instructions,
            confirmedByParent:
              confirmedByParent !== undefined
                ? Boolean(confirmedByParent)
                : currentMed.confirmedByParent,
            active: active !== undefined ? Boolean(active) : currentMed.active,
          })
          .where(eq(medications.id, medId));

        if (validTimes && validTimes.length > 0) {
          await tx
            .delete(medicationSchedules)
            .where(eq(medicationSchedules.medicationId, medId));
          await tx.insert(medicationSchedules).values(
            validTimes.map((t) => ({
              medicationId: medId,
              scheduledTime: t,
              active: true,
            })),
          );
        }

        const actionLabel =
          confirmedByParent && !currentMed.confirmedByParent
            ? `${ctx.member!.displayName} confirmó los horarios de ${name?.trim() || currentMed.name}.`
            : `${ctx.member!.displayName} actualizó la configuración de ${name?.trim() || currentMed.name}.`;

        await tx.insert(auditLogs).values({
          familyGroupId: ctx.familyGroup!.id,
          profileId: ctx.profile.id,
          actorLabel: ctx.member!.displayName,
          action: 'medication_updated',
          entityType: 'medication',
          entityId: medId,
          description: actionLabel,
          metadata: {
            times: validTimes,
            durationDays: nextDuration,
            active: active ?? currentMed.active,
          },
        });
      });

      broadcastToFamily(ctx.familyGroup.id, 'family:sync', {
        reason: 'medication_updated',
        medicationId: medId,
      });

      const snapshot = await getFullFamilySnapshot(ctx.familyGroup.id, ctx.profile.id);
      res.json(snapshot);
    } catch (error) {
      console.error('Error in PATCH /api/medications/:id:', error);
      res.status(500).json({ error: 'No se pudo actualizar el medicamento.' });
    }
  });

  // Register dose administration (concurrency-safe & idempotent)
  app.post('/api/doses', requireAuth, async (req: AuthRequest, res) => {
    try {
      const ctx = await getFamilyContextByUid(req.user!.uid);
      if (!ctx?.familyGroup || !ctx.child || !ctx.member) {
        res.status(403).json({ error: 'Acceso denegado.' });
        return;
      }

      const {
        medicationId,
        scheduleId,
        scheduledAt,
        administeredAt,
        status,
        notes,
        clientMutationId,
      } = req.body as {
        medicationId?: number;
        scheduleId?: number | null;
        scheduledAt?: string;
        administeredAt?: string;
        status?: 'administered' | 'late' | 'omitted';
        notes?: string;
        clientMutationId?: string;
      };

      if (!medicationId || !scheduledAt) {
        res.status(400).json({ error: 'Faltan datos de la dosis programada.' });
        return;
      }

      const scheduledDate = new Date(scheduledAt);
      if (Number.isNaN(scheduledDate.getTime())) {
        res.status(400).json({ error: 'Fecha programada inválida.' });
        return;
      }

      const medRows = await db
        .select()
        .from(medications)
        .where(and(eq(medications.id, medicationId), eq(medications.childId, ctx.child.id)))
        .limit(1);

      if (medRows.length === 0) {
        res.status(404).json({ error: 'Medicamento no encontrado.' });
        return;
      }
      const med = medRows[0];

      if (clientMutationId) {
        const byMutation = await db
          .select()
          .from(doseLogs)
          .where(eq(doseLogs.clientMutationId, clientMutationId))
          .limit(1);
        if (byMutation.length > 0) {
          const snapshot = await getFullFamilySnapshot(ctx.familyGroup.id, ctx.profile.id);
          res.json({ alreadyProcessed: true, doseLog: byMutation[0], snapshot });
          return;
        }
      }

      const existingSlot = await db
        .select()
        .from(doseLogs)
        .where(and(eq(doseLogs.medicationId, med.id), eq(doseLogs.scheduledAt, scheduledDate)))
        .limit(1);

      if (existingSlot.length > 0) {
        const winner = existingSlot[0];
        res.status(409).json({
          error: `Esta dosis ya fue registrada por ${winner.administeredByLabel}.`,
          existingDoseLog: winner,
        });
        return;
      }

      const safeStatus =
        status === 'omitted' ? 'omitted' : status === 'late' ? 'late' : 'administered';
      const realAdminDate =
        safeStatus === 'omitted'
          ? null
          : administeredAt && !Number.isNaN(new Date(administeredAt).getTime())
            ? new Date(administeredAt)
            : new Date();

      const createdLog = await db.transaction(async (tx) => {
        const [inserted] = await tx
          .insert(doseLogs)
          .values({
            medicationId: med.id,
            scheduleId: scheduleId ?? null,
            scheduledAt: scheduledDate,
            administeredAt: realAdminDate,
            administeredByProfileId: ctx.profile.id,
            administeredByLabel: ctx.member!.displayName,
            status: safeStatus,
            notes: (notes || '').trim(),
            clientMutationId: clientMutationId || null,
          })
          .returning();

        const statusText =
          safeStatus === 'omitted'
            ? 'marcó como omitida'
            : safeStatus === 'late'
              ? 'registró fuera de horario'
              : 'administró';

        await tx.insert(auditLogs).values({
          familyGroupId: ctx.familyGroup!.id,
          profileId: ctx.profile.id,
          actorLabel: ctx.member!.displayName,
          action:
            safeStatus === 'omitted'
              ? 'dose_omitted'
              : safeStatus === 'late'
                ? 'dose_late'
                : 'dose_administered',
          entityType: 'dose_log',
          entityId: inserted.id,
          description: `${ctx.member!.displayName} ${statusText} ${med.name} (${med.dose} ${med.unit}).`,
          metadata: {
            medicationId: med.id,
            medicationName: med.name,
            dose: `${med.dose} ${med.unit}`,
            scheduledAt: scheduledDate.toISOString(),
            administeredAt: realAdminDate?.toISOString() ?? null,
            status: safeStatus,
            notes: (notes || '').trim(),
          },
        });

        return inserted;
      });

      await cancelPendingRemindersForDose(med.id, scheduledDate, createdLog.id);

      broadcastToFamily(ctx.familyGroup.id, 'family:sync', {
        reason: 'dose_logged',
        doseLogId: createdLog.id,
      });

      const snapshot = await getFullFamilySnapshot(ctx.familyGroup.id, ctx.profile.id);
      res.status(201).json({ doseLog: createdLog, snapshot });
    } catch (error: unknown) {
      const pgCode =
        typeof error === 'object' && error !== null && 'code' in error
          ? String((error as { code: string }).code)
          : '';
      if (pgCode === '23505') {
        res.status(409).json({
          error: 'El otro cuidador acaba de registrar esta misma dosis hace un instante.',
        });
        return;
      }
      console.error('Error in POST /api/doses:', error);
      res.status(500).json({ error: 'No se pudo registrar la dosis.' });
    }
  });

  // Register wound cleaning & dressing change (Curaciones de Cris)
  app.post('/api/care/complete', requireAuth, async (req: AuthRequest, res) => {
    try {
      const ctx = await getFamilyContextByUid(req.user!.uid);
      if (!ctx?.familyGroup || !ctx.child || !ctx.member) {
        res.status(403).json({ error: 'Acceso denegado.' });
        return;
      }

      const { careActivityId, completedAt, observations, photoBase64, photoMimeType, clientMutationId } =
        req.body as {
          careActivityId?: number;
          completedAt?: string;
          observations?: string;
          photoBase64?: string;
          photoMimeType?: string;
          clientMutationId?: string;
        };

      const activityRows = careActivityId
        ? await db
            .select()
            .from(careActivities)
            .where(and(eq(careActivities.id, careActivityId), eq(careActivities.childId, ctx.child.id)))
            .limit(1)
        : await db
            .select()
            .from(careActivities)
            .where(eq(careActivities.childId, ctx.child.id))
            .limit(1);

      if (activityRows.length === 0) {
        res.status(404).json({ error: 'Actividad de curación no encontrada.' });
        return;
      }

      const activity = activityRows[0];

      if (clientMutationId) {
        const existing = await db
          .select()
          .from(careLogs)
          .where(eq(careLogs.clientMutationId, clientMutationId))
          .limit(1);
        if (existing.length > 0) {
          const snapshot = await getFullFamilySnapshot(ctx.familyGroup.id, ctx.profile.id);
          res.json({ alreadyProcessed: true, snapshot });
          return;
        }
      }

      const completedDate =
        completedAt && !Number.isNaN(new Date(completedAt).getTime())
          ? new Date(completedAt)
          : new Date();
      const completedDateStr = getDatePartsInTimeZone(
        completedDate,
        ctx.familyGroup.timezone,
      ).dateStr;
      const nextDueDate = addDaysToDateStr(completedDateStr, activity.frequencyDays);

      const existingLogs = await db
        .select({ id: careLogs.id })
        .from(careLogs)
        .where(eq(careLogs.careActivityId, activity.id));
      const cleaningNumber = existingLogs.length + 1;

      await db.transaction(async (tx) => {
        const [careLog] = await tx
          .insert(careLogs)
          .values({
            careActivityId: activity.id,
            cleaningNumber,
            completedAt: completedDate,
            completedByProfileId: ctx.profile.id,
            completedByLabel: ctx.member!.displayName,
            observations: (observations || '').trim(),
            clientMutationId: clientMutationId || null,
          })
          .returning();

        await tx
          .update(careActivities)
          .set({
            lastCompletedAt: completedDate,
            nextDueDate,
          })
          .where(eq(careActivities.id, activity.id));

        await tx.insert(auditLogs).values({
          familyGroupId: ctx.familyGroup!.id,
          profileId: ctx.profile.id,
          actorLabel: ctx.member!.displayName,
          action: 'care_completed',
          entityType: 'care_log',
          entityId: careLog.id,
          description: `${ctx.member!.displayName} realizó la curación #${cleaningNumber} y cambio de vendaje.`,
          metadata: {
            cleaningNumber,
            nextDueDate,
            observations: (observations || '').trim(),
          },
        });

        if (photoBase64 && photoMimeType && /^image\/(jpeg|jpg|png|webp)$/i.test(photoMimeType)) {
          const cleanBase64 = photoBase64.replace(/^data:image\/\w+;base64,/, '');
          const [photo] = await tx
            .insert(woundPhotos)
            .values({
              childId: ctx.child!.id,
              careLogId: careLog.id,
              storagePath: `private/family_${ctx.familyGroup!.id}/care_${careLog.id}_${Date.now()}`,
              mimeType: photoMimeType,
              imageDataBase64: cleanBase64,
              capturedAt: completedDate,
              uploadedByProfileId: ctx.profile.id,
              uploadedByLabel: ctx.member!.displayName,
              notes: (observations || '').trim(),
            })
            .returning();

          await tx.insert(auditLogs).values({
            familyGroupId: ctx.familyGroup!.id,
            profileId: ctx.profile.id,
            actorLabel: ctx.member!.displayName,
            action: 'photo_uploaded',
            entityType: 'wound_photo',
            entityId: photo.id,
            description: `${ctx.member!.displayName} registró una fotografía en la curación #${cleaningNumber}.`,
            metadata: { careLogId: careLog.id, cleaningNumber },
          });
        }
      });

      broadcastToFamily(ctx.familyGroup.id, 'family:sync', { reason: 'care_completed' });
      const snapshot = await getFullFamilySnapshot(ctx.familyGroup.id, ctx.profile.id);
      res.status(201).json(snapshot);
    } catch (error) {
      console.error('Error in POST /api/care/complete:', error);
      res.status(500).json({ error: 'No se pudo registrar la curación.' });
    }
  });

  // Update care activity schedule settings
  app.patch('/api/care/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const ctx = await getFamilyContextByUid(req.user!.uid);
      if (!ctx?.familyGroup || !ctx.child || !ctx.member) {
        res.status(403).json({ error: 'Acceso denegado.' });
        return;
      }

      const careId = Number(req.params['id']);
      const existingRows = await db
        .select()
        .from(careActivities)
        .where(and(eq(careActivities.id, careId), eq(careActivities.childId, ctx.child.id)))
        .limit(1);

      if (existingRows.length === 0) {
        res.status(404).json({ error: 'Curación no encontrada.' });
        return;
      }
      const existing = existingRows[0];
      const { frequencyDays, startDate, reminderTime } = req.body as {
        frequencyDays?: number;
        startDate?: string;
        reminderTime?: string;
      };

      const nextFreq = Math.max(1, Math.min(30, Number(frequencyDays) || existing.frequencyDays));
      const nextStart =
        startDate && /^\d{4}-\d{2}-\d{2}$/.test(startDate) ? startDate : existing.startDate;
      const baseDate = existing.lastCompletedAt
        ? getDatePartsInTimeZone(existing.lastCompletedAt, ctx.familyGroup.timezone).dateStr
        : nextStart;
      const nextDue = existing.lastCompletedAt
        ? addDaysToDateStr(baseDate, nextFreq)
        : nextStart;

      await db
        .update(careActivities)
        .set({
          frequencyDays: nextFreq,
          startDate: nextStart,
          nextDueDate: nextDue,
          reminderTime:
            reminderTime && /^\d{2}:\d{2}$/.test(reminderTime)
              ? reminderTime
              : existing.reminderTime,
        })
        .where(eq(careActivities.id, careId));

      await db.insert(auditLogs).values({
        familyGroupId: ctx.familyGroup.id,
        profileId: ctx.profile.id,
        actorLabel: ctx.member.displayName,
        action: 'care_config_updated',
        entityType: 'care_activity',
        entityId: careId,
        description: `${ctx.member.displayName} configuró curaciones cada ${nextFreq} días.`,
      });

      broadcastToFamily(ctx.familyGroup.id, 'family:sync', { reason: 'care_updated' });
      const snapshot = await getFullFamilySnapshot(ctx.familyGroup.id, ctx.profile.id);
      res.json(snapshot);
    } catch (error) {
      console.error('Error in PATCH /api/care/:id:', error);
      res.status(500).json({ error: 'No se pudo actualizar la configuración de curaciones.' });
    }
  });

  // Upload wound photo (Evolución de Cris)
  app.post('/api/photos', requireAuth, async (req: AuthRequest, res) => {
    try {
      const ctx = await getFamilyContextByUid(req.user!.uid);
      if (!ctx?.familyGroup || !ctx.child || !ctx.member) {
        res.status(403).json({ error: 'Acceso denegado.' });
        return;
      }

      const { careLogId, mimeType, imageBase64, capturedAt, notes } = req.body as {
        careLogId?: number | null;
        mimeType?: string;
        imageBase64?: string;
        capturedAt?: string;
        notes?: string;
      };

      if (!imageBase64 || !mimeType || !/^image\/(jpeg|jpg|png|webp)$/i.test(mimeType)) {
        res.status(400).json({ error: 'Formato de imagen no válido (usa JPG, PNG o WebP).' });
        return;
      }

      const cleanBase64 = imageBase64.replace(/^data:image\/\w+;base64,/, '');
      if (cleanBase64.length > 10_000_000) {
        res.status(413).json({ error: 'La imagen es demasiado grande. Intenta comprimirla.' });
        return;
      }

      let validCareLogId: number | null = null;
      if (careLogId) {
        const careRows = await db
          .select({ id: careLogs.id })
          .from(careLogs)
          .innerJoin(careActivities, eq(careLogs.careActivityId, careActivities.id))
          .where(and(eq(careLogs.id, careLogId), eq(careActivities.childId, ctx.child.id)))
          .limit(1);
        if (careRows.length > 0) {
          validCareLogId = careRows[0].id;
        }
      }

      const capturedDate =
        capturedAt && !Number.isNaN(new Date(capturedAt).getTime())
          ? new Date(capturedAt)
          : new Date();

      const [inserted] = await db
        .insert(woundPhotos)
        .values({
          childId: ctx.child.id,
          careLogId: validCareLogId,
          storagePath: `private/family_${ctx.familyGroup.id}/photo_${Date.now()}`,
          mimeType,
          imageDataBase64: cleanBase64,
          capturedAt: capturedDate,
          uploadedByProfileId: ctx.profile.id,
          uploadedByLabel: ctx.member.displayName,
          notes: (notes || '').trim(),
        })
        .returning();

      await db.insert(auditLogs).values({
        familyGroupId: ctx.familyGroup.id,
        profileId: ctx.profile.id,
        actorLabel: ctx.member.displayName,
        action: 'photo_uploaded',
        entityType: 'wound_photo',
        entityId: inserted.id,
        description: `${ctx.member.displayName} subió una fotografía de evolución.`,
        metadata: { careLogId: validCareLogId, notes: (notes || '').trim() },
      });

      broadcastToFamily(ctx.familyGroup.id, 'family:sync', { reason: 'photo_uploaded' });
      const snapshot = await getFullFamilySnapshot(ctx.familyGroup.id, ctx.profile.id);
      res.status(201).json(snapshot);
    } catch (error) {
      console.error('Error in POST /api/photos:', error);
      res.status(500).json({ error: 'No se pudo guardar la fotografía.' });
    }
  });

  // Serve private wound photo via expiring HMAC-signed URL
  app.get('/api/photos/:id/view', async (req, res) => {
    try {
      const photoId = Number(req.params['id']);
      const fg = Number(req.query['fg']);
      const exp = Number(req.query['exp']);
      const sig = String(req.query['sig'] || '');

      if (!Number.isInteger(photoId) || !Number.isInteger(fg)) {
        res.status(400).send('Solicitud inválida');
        return;
      }

      const valid = await verifySignedPhotoToken(photoId, fg, exp, sig);
      if (!valid) {
        res.status(403).send('Enlace expirado o sin autorización');
        return;
      }

      const rows = await db
        .select({
          mimeType: woundPhotos.mimeType,
          imageDataBase64: woundPhotos.imageDataBase64,
          familyGroupId: children.familyGroupId,
        })
        .from(woundPhotos)
        .innerJoin(children, eq(woundPhotos.childId, children.id))
        .where(and(eq(woundPhotos.id, photoId), eq(children.familyGroupId, fg)))
        .limit(1);

      if (rows.length === 0) {
        res.status(404).send('Fotografía no encontrada');
        return;
      }

      const buf = Buffer.from(rows[0].imageDataBase64, 'base64');
      res.setHeader('Content-Type', rows[0].mimeType);
      res.setHeader('Cache-Control', 'private, max-age=600');
      res.send(buf);
    } catch (error) {
      console.error('Error serving signed photo:', error);
      res.status(500).send('Error al cargar fotografía');
    }
  });

  // Add non-destructive medical annotation / correction to History
  app.post('/api/history/annotate', requireAuth, async (req: AuthRequest, res) => {
    try {
      const ctx = await getFamilyContextByUid(req.user!.uid);
      if (!ctx?.familyGroup || !ctx.member) {
        res.status(403).json({ error: 'Acceso denegado.' });
        return;
      }

      const { parentAuditId, note } = req.body as {
        parentAuditId?: number;
        note?: string;
      };

      if (!note || !note.trim()) {
        res.status(400).json({ error: 'Escribe la aclaración o anotación médica.' });
        return;
      }

      let validParentId: number | null = null;
      if (parentAuditId) {
        const parentRows = await db
          .select({ id: auditLogs.id })
          .from(auditLogs)
          .where(
            and(
              eq(auditLogs.id, parentAuditId),
              eq(auditLogs.familyGroupId, ctx.familyGroup.id),
            ),
          )
          .limit(1);
        if (parentRows.length > 0) {
          validParentId = parentRows[0].id;
        }
      }

      await db.insert(auditLogs).values({
        familyGroupId: ctx.familyGroup.id,
        profileId: ctx.profile.id,
        actorLabel: ctx.member.displayName,
        action: 'annotation_added',
        entityType: 'audit_log',
        entityId: validParentId,
        parentAuditId: validParentId,
        description: `${ctx.member.displayName} agregó una anotación: "${note.trim()}"`,
        metadata: { note: note.trim(), parentAuditId: validParentId },
      });

      broadcastToFamily(ctx.familyGroup.id, 'family:sync', { reason: 'history_annotated' });
      const snapshot = await getFullFamilySnapshot(ctx.familyGroup.id, ctx.profile.id);
      res.status(201).json(snapshot);
    } catch (error) {
      console.error('Error in POST /api/history/annotate:', error);
      res.status(500).json({ error: 'No se pudo guardar la anotación.' });
    }
  });

  // Update family & caregiver settings
  app.patch('/api/settings', requireAuth, async (req: AuthRequest, res) => {
    try {
      const ctx = await getFamilyContextByUid(req.user!.uid);
      if (!ctx?.familyGroup || !ctx.child || !ctx.member) {
        res.status(403).json({ error: 'Acceso denegado.' });
        return;
      }

      const {
        childName,
        treatmentStartDate,
        timezone,
        displayName,
        role,
        notifyEnabled,
        followupMinutes,
      } = req.body as {
        childName?: string;
        treatmentStartDate?: string;
        timezone?: string;
        displayName?: string;
        role?: 'papa' | 'mama' | 'cuidador';
        notifyEnabled?: boolean;
        followupMinutes?: number;
      };

      await db.transaction(async (tx) => {
        if (timezone && isValidTimeZone(timezone)) {
          await tx
            .update(familyGroups)
            .set({
              timezone,
              ...(childName?.trim() ? { name: `Cuidado de ${childName.trim()}` } : {}),
            })
            .where(eq(familyGroups.id, ctx.familyGroup!.id));
        } else if (childName?.trim()) {
          await tx
            .update(familyGroups)
            .set({ name: `Cuidado de ${childName.trim()}` })
            .where(eq(familyGroups.id, ctx.familyGroup!.id));
        }

        if (childName?.trim() || (treatmentStartDate && /^\d{4}-\d{2}-\d{2}$/.test(treatmentStartDate))) {
          await tx
            .update(children)
            .set({
              ...(childName?.trim() ? { name: childName.trim() } : {}),
              ...(treatmentStartDate && /^\d{4}-\d{2}-\d{2}$/.test(treatmentStartDate)
                ? { treatmentStartDate }
                : {}),
            })
            .where(eq(children.id, ctx.child!.id));
        }

        if (displayName?.trim() || role) {
          const nextRole = role === 'papa' || role === 'mama' ? role : ctx.member!.role;
          await tx
            .update(familyMembers)
            .set({
              ...(displayName?.trim() ? { displayName: displayName.trim() } : {}),
              role: nextRole,
            })
            .where(eq(familyMembers.id, ctx.member!.id));
        }

        if (notifyEnabled !== undefined || followupMinutes !== undefined || displayName?.trim()) {
          await tx
            .update(profiles)
            .set({
              ...(notifyEnabled !== undefined ? { notifyEnabled: Boolean(notifyEnabled) } : {}),
              ...(followupMinutes !== undefined
                ? { followupMinutes: Math.max(5, Math.min(60, Number(followupMinutes) || 20)) }
                : {}),
              ...(displayName?.trim() ? { fullName: displayName.trim() } : {}),
            })
            .where(eq(profiles.id, ctx.profile.id));
        }

        await tx.insert(auditLogs).values({
          familyGroupId: ctx.familyGroup!.id,
          profileId: ctx.profile.id,
          actorLabel: displayName?.trim() || ctx.member!.displayName,
          action: 'settings_updated',
          entityType: 'family_group',
          entityId: ctx.familyGroup!.id,
          description: `${displayName?.trim() || ctx.member!.displayName} actualizó las preferencias de cuidado.`,
        });
      });

      broadcastToFamily(ctx.familyGroup.id, 'family:sync', { reason: 'settings_updated' });
      const snapshot = await getFullFamilySnapshot(ctx.familyGroup.id, ctx.profile.id);
      res.json(snapshot);
    } catch (error) {
      console.error('Error in PATCH /api/settings:', error);
      res.status(500).json({ error: 'No se pudieron guardar los ajustes.' });
    }
  });

  // Subscribe to Web Push notifications
  app.post('/api/push/subscribe', requireAuth, async (req: AuthRequest, res) => {
    try {
      const ctx = await getFamilyContextByUid(req.user!.uid);
      if (!ctx?.profile) {
        res.status(404).json({ error: 'Perfil no encontrado.' });
        return;
      }

      const { subscription } = req.body as {
        subscription?: { endpoint?: string; keys?: Record<string, string> };
      };

      if (!subscription?.endpoint) {
        res.status(400).json({ error: 'Suscripción Push inválida.' });
        return;
      }

      await db
        .insert(notificationSubscriptions)
        .values({
          profileId: ctx.profile.id,
          endpoint: subscription.endpoint,
          subscriptionData: subscription,
          userAgent: String(req.headers['user-agent'] || ''),
          active: true,
        })
        .onConflictDoUpdate({
          target: notificationSubscriptions.endpoint,
          set: {
            profileId: ctx.profile.id,
            subscriptionData: subscription,
            active: true,
          },
        });

      await db
        .update(profiles)
        .set({ notifyEnabled: true })
        .where(eq(profiles.id, ctx.profile.id));

      res.json({ subscribed: true });
    } catch (error) {
      console.error('Error in POST /api/push/subscribe:', error);
      res.status(500).json({ error: 'No se pudo activar la suscripción de notificaciones.' });
    }
  });

  // Unsubscribe Web Push
  app.post('/api/push/unsubscribe', requireAuth, async (req: AuthRequest, res) => {
    try {
      const ctx = await getFamilyContextByUid(req.user!.uid);
      if (!ctx?.profile) {
        res.status(404).json({ error: 'Perfil no encontrado.' });
        return;
      }

      await db
        .update(notificationSubscriptions)
        .set({ active: false })
        .where(eq(notificationSubscriptions.profileId, ctx.profile.id));

      await db
        .update(profiles)
        .set({ notifyEnabled: false })
        .where(eq(profiles.id, ctx.profile.id));

      res.json({ subscribed: false });
    } catch (error) {
      console.error('Error in POST /api/push/unsubscribe:', error);
      res.status(500).json({ error: 'No se pudo desactivar las notificaciones.' });
    }
  });

  // Send test push notification to current caregiver
  app.post('/api/push/test', requireAuth, async (req: AuthRequest, res) => {
    try {
      const ctx = await getFamilyContextByUid(req.user!.uid);
      if (!ctx?.profile) {
        res.status(404).json({ error: 'Perfil no encontrado.' });
        return;
      }

      const result = await sendWebPushToProfile(
        ctx.profile.id,
        {
          title: '💙 ¡Hora de cuidar a Cris!',
          body: 'Prueba exitosa: recibirás aquí los recordatorios de medicamentos y curaciones.',
          tag: `test-${Date.now()}`,
          url: '/',
        },
        {
          dedupeKey: `test:${ctx.profile.id}:${Date.now()}`,
          scheduledAt: new Date(),
        },
      );

      res.json(result);
    } catch (error) {
      console.error('Error in POST /api/push/test:', error);
      res.status(500).json({ error: 'No se pudo enviar la notificación de prueba.' });
    }
  });

  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error('Unhandled Express error:', err);
    if (res.headersSent) return;
    res.status(500).json({ error: 'Error interno en el servidor.' });
  });

  return app;
}
