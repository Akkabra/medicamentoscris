import type { FamilySnapshot, QueuedMutation } from '../types/app.ts';

function snapshotKey(uid: string) {
  return `cris_snapshot_v1_${uid}`;
}

function queueKey(uid: string) {
  return `cris_sync_queue_v1_${uid}`;
}

export function loadCachedSnapshot(uid: string): FamilySnapshot | null {
  try {
    const raw = localStorage.getItem(snapshotKey(uid));
    if (!raw) return null;
    return JSON.parse(raw) as FamilySnapshot;
  } catch {
    return null;
  }
}

export function saveCachedSnapshot(uid: string, snapshot: FamilySnapshot): void {
  try {
    localStorage.setItem(snapshotKey(uid), JSON.stringify(snapshot));
  } catch {
    // Ignore storage quota issues
  }
}

export function loadSyncQueue(uid: string): QueuedMutation[] {
  try {
    const raw = localStorage.getItem(queueKey(uid));
    if (!raw) return [];
    return JSON.parse(raw) as QueuedMutation[];
  } catch {
    return [];
  }
}

export function saveSyncQueue(uid: string, queue: QueuedMutation[]): void {
  try {
    localStorage.setItem(queueKey(uid), JSON.stringify(queue));
  } catch {
    // Ignore storage quota issues
  }
}

export function enqueueMutation(uid: string, mutation: QueuedMutation): QueuedMutation[] {
  const current = loadSyncQueue(uid);
  const next = [...current, mutation];
  saveSyncQueue(uid, next);
  return next;
}

export function removeMutation(uid: string, mutationId: string): QueuedMutation[] {
  const current = loadSyncQueue(uid);
  const next = current.filter((m) => m.id !== mutationId);
  saveSyncQueue(uid, next);
  return next;
}
