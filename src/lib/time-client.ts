import type { DoseSlotItem, Medication, QueuedMutation } from '../types/app.ts';

export function isValidTimeZone(tz: string): boolean {
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function getDatePartsInTimeZone(date: Date, timeZone: string) {
  const safeTz = isValidTimeZone(timeZone) ? timeZone : 'America/Bogota';
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: safeTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });

  const parts = formatter.formatToParts(date);
  const map: Record<string, string> = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = p.value;
  }

  const year = Number(map['year']);
  const month = Number(map['month']);
  const day = Number(map['day']);
  let hour = Number(map['hour']);
  if (hour === 24) hour = 0;
  const minute = Number(map['minute']);
  const second = Number(map['second']);

  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    year,
    month,
    day,
    hour,
    minute,
    second,
    dateStr: `${year}-${pad(month)}-${pad(day)}`,
    timeStr: `${pad(hour)}:${pad(minute)}`,
  };
}

export function zonedWallTimeToUtc(dateStr: string, timeStr: string, timeZone: string): Date {
  const safeTz = isValidTimeZone(timeZone) ? timeZone : 'America/Bogota';
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = timeStr.split(':').map(Number);

  let guess = new Date(Date.UTC(y, (m || 1) - 1, d || 1, hh || 0, mm || 0, 0, 0));

  for (let i = 0; i < 2; i++) {
    const parts = getDatePartsInTimeZone(guess, safeTz);
    const localAsUtc = Date.UTC(
      parts.year,
      parts.month - 1,
      parts.day,
      parts.hour,
      parts.minute,
      parts.second,
    );
    const targetAsUtc = Date.UTC(y, (m || 1) - 1, d || 1, hh || 0, mm || 0, 0);
    const diffMs = targetAsUtc - localAsUtc;
    if (diffMs === 0) break;
    guess = new Date(guess.getTime() + diffMs);
  }
  return guess;
}

export function diffDaysDateStr(fromDateStr: string, toDateStr: string): number {
  const [y1, m1, d1] = fromDateStr.split('-').map(Number);
  const [y2, m2, d2] = toDateStr.split('-').map(Number);
  const t1 = Date.UTC(y1, (m1 || 1) - 1, d1 || 1);
  const t2 = Date.UTC(y2, (m2 || 1) - 1, d2 || 1);
  return Math.round((t2 - t1) / 86400000);
}

export function formatClockTime(time24: string): string {
  const [hh, mm] = time24.split(':').map(Number);
  if (Number.isNaN(hh) || Number.isNaN(mm)) return time24;
  const period = hh >= 12 ? 'p. m.' : 'a. m.';
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${h12}:${String(mm).padStart(2, '0')} ${period}`;
}

export function formatDateTimeInTz(iso: string, timeZone: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  const safeTz = isValidTimeZone(timeZone) ? timeZone : 'America/Bogota';
  return new Intl.DateTimeFormat('es-CO', {
    timeZone: safeTz,
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(dt);
}

export function formatDateOnlyInTz(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return new Intl.DateTimeFormat('es-CO', {
    timeZone: 'UTC',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(dt);
}

export function formatTodayHeader(date: Date, timeZone: string): string {
  const safeTz = isValidTimeZone(timeZone) ? timeZone : 'America/Bogota';
  return new Intl.DateTimeFormat('es-CO', {
    timeZone: safeTz,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(date);
}

export function formatRemainingMinutes(diffMinutes: number): string {
  const abs = Math.abs(Math.round(diffMinutes));
  const hrs = Math.floor(abs / 60);
  const mins = abs % 60;
  const label = hrs > 0 ? `${hrs} h ${mins} min` : `${mins} min`;
  if (diffMinutes > 1) return `En ${label}`;
  if (diffMinutes >= -5) return 'Es ahora';
  return `Hace ${label}`;
}

export function computeTodayDoseSlots(
  medications: Medication[],
  timeZone: string,
  now: Date,
  queuedMutations: QueuedMutation[],
): DoseSlotItem[] {
  const todayStr = getDatePartsInTimeZone(now, timeZone).dateStr;
  const queuedDoseKeys = new Set<string>();
  for (const q of queuedMutations) {
    if (q.type === 'register_dose') {
      const mId = q.payload['medicationId'];
      const sAt = q.payload['scheduledAt'];
      if (mId && sAt) queuedDoseKeys.add(`${mId}:${sAt}`);
    }
  }

  const items: DoseSlotItem[] = [];

  for (const med of medications) {
    if (!med.active) continue;
    if (todayStr < med.startDate || todayStr > med.endDate) continue;

    for (const sched of med.schedules) {
      if (!sched.active) continue;

      const slotDate = zonedWallTimeToUtc(todayStr, sched.scheduledTime, timeZone);
      const slotIso = slotDate.toISOString();
      const diffMinutes = (slotDate.getTime() - now.getTime()) / 60000;

      const matchedLog =
        med.doseLogs.find((l) => Math.abs(new Date(l.scheduledAt).getTime() - slotDate.getTime()) < 60000) ??
        null;

      const isQueued = queuedDoseKeys.has(`${med.id}:${slotIso}`);

      let status: DoseSlotItem['status'];
      if (matchedLog) {
        status = matchedLog.status;
      } else if (isQueued) {
        status = 'queued';
      } else if (diffMinutes < -15) {
        status = 'overdue';
      } else if (diffMinutes <= 60) {
        status = 'upcoming';
      } else {
        status = 'pending';
      }

      items.push({
        key: `${med.id}:${sched.id}:${todayStr}`,
        medication: med,
        scheduleId: sched.id,
        scheduledTime: sched.scheduledTime,
        scheduledAtIso: slotIso,
        scheduledDateObj: slotDate,
        status,
        doseLog: matchedLog,
        remainingText: matchedLog
          ? matchedLog.administeredAt
            ? formatDateTimeInTz(matchedLog.administeredAt, timeZone)
            : 'Omitida'
          : isQueued
            ? 'Pendiente de sincronización'
            : formatRemainingMinutes(diffMinutes),
        diffMinutes,
      });
    }
  }

  // Sort: actionable pending/overdue/upcoming first by time, then completed at bottom
  items.sort((a, b) => {
    const aDone = a.status === 'administered' || a.status === 'late' || a.status === 'omitted';
    const bDone = b.status === 'administered' || b.status === 'late' || b.status === 'omitted';
    if (aDone !== bDone) return aDone ? 1 : -1;
    return a.scheduledDateObj.getTime() - b.scheduledDateObj.getTime();
  });

  return items;
}
