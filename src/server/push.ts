import { and, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  careActivities,
  children,
  doseLogs,
  familyGroups,
  familyMembers,
  medications,
  medicationSchedules,
  notificationLogs,
  notificationSubscriptions,
  profiles,
} from '../db/schema.ts';
import { getVapidKeys } from './crypto.ts';
import { getDatePartsInTimeZone, zonedWallTimeToUtc } from './time.ts';

let schedulerStarted = false;

export interface PushPayload {
  title: string;
  body: string;
  tag: string;
  url?: string;
}

export function buildMedicationNotificationCopy(
  medName: string,
  dose: string,
  unit: string,
  isFollowup: boolean,
): PushPayload {
  const lower = medName.toLowerCase();
  if (lower.includes('cefalexina')) {
    return {
      title: isFollowup
        ? '💙 Recordatorio pendiente: Cefalexina'
        : '💙 ¡Hora de cuidar a Cris!',
      body: `Medicamento: ${medName}.\nDosis: ${dose} ${unit}.\n${
        isFollowup
          ? 'Esta dosis aún figura pendiente. Recuerda registrarla al administrarla.'
          : 'Es momento de administrar el medicamento según el horario establecido.'
      }`,
      tag: `med-${lower}`,
      url: '/?tab=inicio',
    };
  }
  if (lower.includes('advil')) {
    return {
      title: isFollowup
        ? '💙 Recordatorio pendiente: Advil Children'
        : '💙 Recordatorio para Cristopher.',
      body: `Medicamento: ${medName}.\nDosis: ${dose} ${unit}.\nRecuerda registrar la administración.`,
      tag: `med-${lower}`,
      url: '/?tab=inicio',
    };
  }
  return {
    title: isFollowup
      ? `💙 Dosis pendiente: ${medName}`
      : `💙 ¡Hora de cuidar a Cris!`,
    body: `Medicamento: ${medName}.\nDosis: ${dose} ${unit}.\n${
      isFollowup
        ? 'Aún no se registra esta toma. Por favor confirma con el otro cuidador.'
        : 'Es momento de administrar el medicamento según el horario establecido.'
    }`,
    tag: `med-${lower}`,
    url: '/?tab=inicio',
  };
}

export async function sendWebPushToProfile(
  profileId: number,
  payload: PushPayload,
  meta: {
    dedupeKey: string;
    medicationId?: number;
    careActivityId?: number;
    doseLogId?: number;
    scheduledAt: Date;
  },
): Promise<{ sentCount: number; status: string }> {
  // Check dedupe first
  const existing = await db
    .select()
    .from(notificationLogs)
    .where(eq(notificationLogs.dedupeKey, meta.dedupeKey))
    .limit(1);

  if (existing.length > 0) {
    return { sentCount: 0, status: 'deduped' };
  }

  const subs = await db
    .select()
    .from(notificationSubscriptions)
    .where(
      and(
        eq(notificationSubscriptions.profileId, profileId),
        eq(notificationSubscriptions.active, true),
      ),
    );

  const webPush = await import('web-push');
  const vapid = await getVapidKeys();
  webPush.setVapidDetails(vapid.subject, vapid.publicKey, vapid.privateKey);

  let sentCount = 0;
  let finalStatus = subs.length === 0 ? 'no_subscription' : 'failed';

  for (const sub of subs) {
    try {
      await webPush.sendNotification(
        sub.subscriptionData as { endpoint: string; keys: { p256dh: string; auth: string } },
        JSON.stringify(payload),
      );
      sentCount += 1;
      finalStatus = 'sent';
    } catch (err: unknown) {
      const statusCode =
        typeof err === 'object' && err !== null && 'statusCode' in err
          ? Number((err as { statusCode: number }).statusCode)
          : 0;
      if (statusCode === 404 || statusCode === 410) {
        await db
          .update(notificationSubscriptions)
          .set({ active: false })
          .where(eq(notificationSubscriptions.id, sub.id));
      } else {
        console.error('Web Push delivery error:', err);
      }
    }
  }

  await db
    .insert(notificationLogs)
    .values({
      profileId,
      medicationId: meta.medicationId ?? null,
      careActivityId: meta.careActivityId ?? null,
      doseLogId: meta.doseLogId ?? null,
      dedupeKey: meta.dedupeKey,
      scheduledAt: meta.scheduledAt,
      sentAt: sentCount > 0 ? new Date() : null,
      status: finalStatus,
      payload,
    })
    .onConflictDoNothing();

  return { sentCount, status: finalStatus };
}

export async function cancelPendingRemindersForDose(
  medicationId: number,
  scheduledAt: Date,
  doseLogId: number,
): Promise<void> {
  const iso = scheduledAt.toISOString();
  // Record cancelled markers for followups so scheduler won't dispatch them
  const meds = await db
    .select({ childId: medications.childId })
    .from(medications)
    .where(eq(medications.id, medicationId))
    .limit(1);
  if (meds.length === 0) return;

  const childRows = await db
    .select({ familyGroupId: children.familyGroupId })
    .from(children)
    .where(eq(children.id, meds[0].childId))
    .limit(1);
  if (childRows.length === 0) return;

  const members = await db
    .select({ profileId: familyMembers.profileId })
    .from(familyMembers)
    .where(eq(familyMembers.familyGroupId, childRows[0].familyGroupId));

  for (const m of members) {
    const followupKey = `med:${medicationId}:${iso}:followup:${m.profileId}`;
    await db
      .insert(notificationLogs)
      .values({
        profileId: m.profileId,
        medicationId,
        doseLogId,
        dedupeKey: followupKey,
        scheduledAt,
        sentAt: null,
        status: 'cancelled',
        payload: { reason: 'dose_registered' },
      })
      .onConflictDoNothing();
  }
}

export async function runReminderTick(): Promise<void> {
  try {
    const now = new Date();
    const groups = await db.select().from(familyGroups);

    for (const group of groups) {
      const tzParts = getDatePartsInTimeZone(now, group.timezone);
      const todayStr = tzParts.dateStr;

      const members = await db
        .select({
          profileId: profiles.id,
          notifyEnabled: profiles.notifyEnabled,
          followupMinutes: profiles.followupMinutes,
        })
        .from(familyMembers)
        .innerJoin(profiles, eq(familyMembers.profileId, profiles.id))
        .where(eq(familyMembers.familyGroupId, group.id));

      const activeCaregivers = members.filter((m) => m.notifyEnabled);
      if (activeCaregivers.length === 0) continue;

      const childRows = await db
        .select()
        .from(children)
        .where(eq(children.familyGroupId, group.id));

      for (const child of childRows) {
        const meds = await db
          .select()
          .from(medications)
          .where(
            and(
              eq(medications.childId, child.id),
              eq(medications.active, true),
              eq(medications.confirmedByParent, true),
            ),
          );

        for (const med of meds) {
          if (todayStr < med.startDate || todayStr > med.endDate) continue;

          const schedules = await db
            .select()
            .from(medicationSchedules)
            .where(
              and(
                eq(medicationSchedules.medicationId, med.id),
                eq(medicationSchedules.active, true),
              ),
            );

          for (const sched of schedules) {
            const slotUtc = zonedWallTimeToUtc(todayStr, sched.scheduledTime, group.timezone);
            const diffMin = (now.getTime() - slotUtc.getTime()) / 60000;

            if (diffMin < 0 || diffMin > 90) continue;

            // Check if dose is already registered
            const existingLog = await db
              .select({ id: doseLogs.id })
              .from(doseLogs)
              .where(
                and(
                  eq(doseLogs.medicationId, med.id),
                  eq(doseLogs.scheduledAt, slotUtc),
                ),
              )
              .limit(1);

            if (existingLog.length > 0) continue;

            const slotIso = slotUtc.toISOString();

            for (const cg of activeCaregivers) {
              if (diffMin >= 0 && diffMin <= 10) {
                const payload = buildMedicationNotificationCopy(med.name, med.dose, med.unit, false);
                await sendWebPushToProfile(cg.profileId, payload, {
                  dedupeKey: `med:${med.id}:${slotIso}:initial:${cg.profileId}`,
                  medicationId: med.id,
                  scheduledAt: slotUtc,
                });
              }

              const followupMin = Math.max(5, cg.followupMinutes || 20);
              if (diffMin >= followupMin && diffMin <= 90) {
                const payload = buildMedicationNotificationCopy(med.name, med.dose, med.unit, true);
                await sendWebPushToProfile(cg.profileId, payload, {
                  dedupeKey: `med:${med.id}:${slotIso}:followup:${cg.profileId}`,
                  medicationId: med.id,
                  scheduledAt: slotUtc,
                });
              }
            }
          }
        }

        // Wound care reminders
        const cares = await db
          .select()
          .from(careActivities)
          .where(and(eq(careActivities.childId, child.id), eq(careActivities.active, true)));

        for (const care of cares) {
          if (todayStr >= care.nextDueDate) {
            const dueUtc = zonedWallTimeToUtc(todayStr, care.reminderTime || '09:00', group.timezone);
            const diffMin = (now.getTime() - dueUtc.getTime()) / 60000;
            if (diffMin >= 0 && diffMin <= 180) {
              for (const cg of activeCaregivers) {
                await sendWebPushToProfile(
                  cg.profileId,
                  {
                    title: '💙 Hoy toca cuidar la herida de Cris.',
                    body: 'Recuerda realizar la limpieza y el cambio de vendaje según las indicaciones médicas.',
                    tag: `care-${care.id}-${todayStr}`,
                    url: '/?tab=curaciones',
                  },
                  {
                    dedupeKey: `care:${care.id}:${todayStr}:${cg.profileId}`,
                    careActivityId: care.id,
                    scheduledAt: dueUtc,
                  },
                );
              }
            }
          }
        }
      }
    }
  } catch (err) {
    console.error('Reminder scheduler tick error:', err);
  }
}

export function startReminderScheduler(): void {
  if (schedulerStarted) return;
  schedulerStarted = true;
  // Run every 60 seconds once server is listening
  setInterval(() => {
    void runReminderTick();
  }, 60000);
}
