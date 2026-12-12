import crypto from 'crypto';
import { and, desc, eq } from 'drizzle-orm';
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
  notificationLogs,
  notificationSubscriptions,
  profiles,
  woundPhotos,
} from '../db/schema.ts';
import { createSignedPhotoUrl } from './crypto.ts';
import { addDaysToDateStr, getDatePartsInTimeZone } from './time.ts';

export async function upsertProfile(uid: string, email: string, fullName?: string) {
  const safeName = (fullName && fullName.trim()) || email.split('@')[0] || 'Cuidador';
  const rows = await db
    .insert(profiles)
    .values({ uid, email, fullName: safeName })
    .onConflictDoUpdate({
      target: profiles.uid,
      set: {
        email,
        ...(fullName && fullName.trim() ? { fullName: fullName.trim() } : {}),
      },
    })
    .returning();
  return rows[0];
}

export async function getFamilyContextByUid(uid: string) {
  const profileRows = await db
    .select()
    .from(profiles)
    .where(eq(profiles.uid, uid))
    .limit(1);

  if (profileRows.length === 0) return null;
  const profile = profileRows[0];

  const memberRows = await db
    .select()
    .from(familyMembers)
    .where(eq(familyMembers.profileId, profile.id))
    .limit(1);

  if (memberRows.length === 0) {
    return { profile, member: null, familyGroup: null, child: null };
  }

  const member = memberRows[0];
  const groupRows = await db
    .select()
    .from(familyGroups)
    .where(eq(familyGroups.id, member.familyGroupId))
    .limit(1);

  if (groupRows.length === 0) {
    return { profile, member: null, familyGroup: null, child: null };
  }

  const familyGroup = groupRows[0];
  const childRows = await db
    .select()
    .from(children)
    .where(eq(children.familyGroupId, familyGroup.id))
    .limit(1);

  return {
    profile,
    member,
    familyGroup,
    child: childRows[0] ?? null,
  };
}

export async function createFamilySpace(params: {
  profileId: number;
  role: 'papa' | 'mama' | 'cuidador';
  displayName: string;
  childName: string;
  treatmentStartDate?: string;
  timezone?: string;
}) {
  const tz = params.timezone || 'America/Bogota';
  const todayStr =
    params.treatmentStartDate || getDatePartsInTimeZone(new Date(), tz).dateStr;
  const inviteCode = crypto.randomBytes(4).toString('hex').toUpperCase();

  return await db.transaction(async (tx) => {
    const [group] = await tx
      .insert(familyGroups)
      .values({
        name: `Cuidado de ${params.childName.trim() || 'Cristopher'}`,
        inviteCode,
        timezone: tz,
      })
      .returning();

    const [member] = await tx
      .insert(familyMembers)
      .values({
        familyGroupId: group.id,
        profileId: params.profileId,
        role: params.role,
        displayName: params.displayName.trim(),
      })
      .returning();

    const [child] = await tx
      .insert(children)
      .values({
        familyGroupId: group.id,
        name: params.childName.trim() || 'Cristopher',
        treatmentStartDate: todayStr,
      })
      .returning();

    // Seed prescribed medications (requiring parent confirmation of exact hours before reminders activate)
    const [cefalexina] = await tx
      .insert(medications)
      .values({
        childId: child.id,
        name: 'Cefalexina',
        presentation: 'Jarabe',
        dose: '2.5',
        unit: 'ml',
        frequency: 2,
        durationDays: 7,
        startDate: todayStr,
        endDate: addDaysToDateStr(todayStr, 6),
        instructions:
          'Confirmar con la fórmula médica las horas exactas antes de activar recordatorios.',
        confirmedByParent: false,
        active: true,
      })
      .returning();

    await tx.insert(medicationSchedules).values([
      { medicationId: cefalexina.id, scheduledTime: '08:00', active: true },
      { medicationId: cefalexina.id, scheduledTime: '20:00', active: true },
    ]);

    const [advil] = await tx
      .insert(medications)
      .values({
        childId: child.id,
        name: 'Advil Children',
        presentation: 'Suspensión oral',
        dose: '3',
        unit: 'ml',
        frequency: 3,
        durationDays: 3,
        startDate: todayStr,
        endDate: addDaysToDateStr(todayStr, 2),
        instructions:
          'Confirmar con la fórmula médica las horas exactas antes de activar recordatorios.',
        confirmedByParent: false,
        active: true,
      })
      .returning();

    await tx.insert(medicationSchedules).values([
      { medicationId: advil.id, scheduledTime: '06:00', active: true },
      { medicationId: advil.id, scheduledTime: '14:00', active: true },
      { medicationId: advil.id, scheduledTime: '22:00', active: true },
    ]);

    // Seed initial wound care activity (every 4 days)
    await tx.insert(careActivities).values({
      childId: child.id,
      activityType: 'Limpieza de herida y cambio de vendaje',
      frequencyDays: 4,
      startDate: todayStr,
      nextDueDate: todayStr,
      reminderTime: '09:00',
      active: true,
    });

    await tx.insert(auditLogs).values({
      familyGroupId: group.id,
      profileId: params.profileId,
      actorLabel: params.displayName.trim(),
      action: 'family_created',
      entityType: 'family_group',
      entityId: group.id,
      description: `${params.displayName.trim()} creó el espacio familiar para ${child.name}.`,
    });

    return { group, member, child };
  });
}

export async function joinFamilySpace(params: {
  profileId: number;
  inviteCode: string;
  role: 'papa' | 'mama' | 'cuidador';
  displayName: string;
}) {
  const normalizedCode = params.inviteCode.trim().toUpperCase();
  const groupRows = await db
    .select()
    .from(familyGroups)
    .where(eq(familyGroups.inviteCode, normalizedCode))
    .limit(1);

  if (groupRows.length === 0) {
    throw new Error('Código de invitación no encontrado. Verifica con el otro cuidador.');
  }

  const group = groupRows[0];

  const existingMember = await db
    .select()
    .from(familyMembers)
    .where(
      and(
        eq(familyMembers.familyGroupId, group.id),
        eq(familyMembers.profileId, params.profileId),
      ),
    )
    .limit(1);

  if (existingMember.length > 0) {
    return { group, member: existingMember[0] };
  }

  const [member] = await db
    .insert(familyMembers)
    .values({
      familyGroupId: group.id,
      profileId: params.profileId,
      role: params.role,
      displayName: params.displayName.trim(),
    })
    .returning();

  await db.insert(auditLogs).values({
    familyGroupId: group.id,
    profileId: params.profileId,
    actorLabel: params.displayName.trim(),
    action: 'caregiver_joined',
    entityType: 'family_member',
    entityId: member.id,
    description: `${params.displayName.trim()} se unió al cuidado compartido.`,
  });

  return { group, member };
}

export async function getFullFamilySnapshot(familyGroupId: number, currentProfileId: number) {
  const [group] = await db
    .select()
    .from(familyGroups)
    .where(eq(familyGroups.id, familyGroupId))
    .limit(1);

  const [child] = await db
    .select()
    .from(children)
    .where(eq(children.familyGroupId, familyGroupId))
    .limit(1);

  const members = await db
    .select({
      id: familyMembers.id,
      profileId: familyMembers.profileId,
      role: familyMembers.role,
      displayName: familyMembers.displayName,
      email: profiles.email,
      notifyEnabled: profiles.notifyEnabled,
      followupMinutes: profiles.followupMinutes,
      createdAt: familyMembers.createdAt,
    })
    .from(familyMembers)
    .innerJoin(profiles, eq(familyMembers.profileId, profiles.id))
    .where(eq(familyMembers.familyGroupId, familyGroupId));

  const meds = child
    ? await db
        .select()
        .from(medications)
        .where(eq(medications.childId, child.id))
        .orderBy(medications.id)
    : [];

  const schedulesByMed = new Map<number, (typeof medicationSchedules.$inferSelect)[]>();
  const logsByMed = new Map<number, (typeof doseLogs.$inferSelect)[]>();

  for (const med of meds) {
    const scheds = await db
      .select()
      .from(medicationSchedules)
      .where(eq(medicationSchedules.medicationId, med.id))
      .orderBy(medicationSchedules.scheduledTime);
    schedulesByMed.set(med.id, scheds);

    const logs = await db
      .select()
      .from(doseLogs)
      .where(eq(doseLogs.medicationId, med.id))
      .orderBy(desc(doseLogs.scheduledAt));
    logsByMed.set(med.id, logs);
  }

  const careActivityRows = child
    ? await db
        .select()
        .from(careActivities)
        .where(eq(careActivities.childId, child.id))
    : [];

  const careLogsList =
    careActivityRows.length > 0
      ? await db
          .select()
          .from(careLogs)
          .where(eq(careLogs.careActivityId, careActivityRows[0].id))
          .orderBy(desc(careLogs.completedAt))
      : [];

  const photoRows = child
    ? await db
        .select({
          id: woundPhotos.id,
          childId: woundPhotos.childId,
          careLogId: woundPhotos.careLogId,
          storagePath: woundPhotos.storagePath,
          mimeType: woundPhotos.mimeType,
          capturedAt: woundPhotos.capturedAt,
          uploadedAt: woundPhotos.uploadedAt,
          uploadedByProfileId: woundPhotos.uploadedByProfileId,
          uploadedByLabel: woundPhotos.uploadedByLabel,
          notes: woundPhotos.notes,
        })
        .from(woundPhotos)
        .where(eq(woundPhotos.childId, child.id))
        .orderBy(desc(woundPhotos.capturedAt))
    : [];

  const photosWithSignedUrls = await Promise.all(
    photoRows.map(async (p) => ({
      ...p,
      signedUrl: await createSignedPhotoUrl(p.id, familyGroupId, 900),
    })),
  );

  const historyRows = await db
    .select()
    .from(auditLogs)
    .where(eq(auditLogs.familyGroupId, familyGroupId))
    .orderBy(desc(auditLogs.createdAt))
    .limit(250);

  const subCountRows = await db
    .select({ id: notificationSubscriptions.id })
    .from(notificationSubscriptions)
    .where(
      and(
        eq(notificationSubscriptions.profileId, currentProfileId),
        eq(notificationSubscriptions.active, true),
      ),
    );

  const recentNotifications = await db
    .select()
    .from(notificationLogs)
    .where(eq(notificationLogs.profileId, currentProfileId))
    .orderBy(desc(notificationLogs.scheduledAt))
    .limit(20);

  return {
    serverTime: new Date().toISOString(),
    familyGroup: group,
    child,
    members,
    medications: meds.map((m) => ({
      ...m,
      schedules: schedulesByMed.get(m.id) ?? [],
      doseLogs: logsByMed.get(m.id) ?? [],
    })),
    careActivities: careActivityRows,
    careLogs: careLogsList,
    photos: photosWithSignedUrls,
    history: historyRows,
    pushStatus: {
      hasActiveSubscription: subCountRows.length > 0,
      recentLogs: recentNotifications,
    },
  };
}
