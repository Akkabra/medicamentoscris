export type TabKey =
  | 'inicio'
  | 'medicamentos'
  | 'curaciones'
  | 'fotos'
  | 'historial'
  | 'ajustes';

export interface Profile {
  id: number;
  uid: string;
  fullName: string;
  email: string;
  notifyEnabled: boolean;
  followupMinutes: number;
  createdAt: string;
}

export interface FamilyGroup {
  id: number;
  name: string;
  inviteCode: string;
  timezone: string;
  createdAt: string;
}

export interface FamilyMember {
  id: number;
  profileId: number;
  role: 'papa' | 'mama' | 'cuidador';
  displayName: string;
  email?: string;
  notifyEnabled?: boolean;
  followupMinutes?: number;
  createdAt: string;
}

export interface Child {
  id: number;
  familyGroupId: number;
  name: string;
  birthDate: string | null;
  treatmentStartDate: string;
  createdAt: string;
}

export interface MedicationSchedule {
  id: number;
  medicationId: number;
  scheduledTime: string;
  active: boolean;
}

export interface DoseLog {
  id: number;
  medicationId: number;
  scheduleId: number | null;
  scheduledAt: string;
  administeredAt: string | null;
  administeredByProfileId: number;
  administeredByLabel: string;
  status: 'administered' | 'late' | 'omitted';
  notes: string;
  clientMutationId: string | null;
  createdAt: string;
}

export interface Medication {
  id: number;
  childId: number;
  name: string;
  presentation: string;
  dose: string;
  unit: string;
  frequency: number;
  durationDays: number;
  startDate: string;
  endDate: string;
  instructions: string;
  confirmedByParent: boolean;
  active: boolean;
  createdAt: string;
  schedules: MedicationSchedule[];
  doseLogs: DoseLog[];
}

export interface CareActivity {
  id: number;
  childId: number;
  activityType: string;
  frequencyDays: number;
  startDate: string;
  nextDueDate: string;
  lastCompletedAt: string | null;
  reminderTime: string;
  active: boolean;
}

export interface CareLog {
  id: number;
  careActivityId: number;
  cleaningNumber: number;
  completedAt: string;
  completedByProfileId: number;
  completedByLabel: string;
  observations: string;
  createdAt: string;
}

export interface WoundPhoto {
  id: number;
  childId: number;
  careLogId: number | null;
  storagePath: string;
  mimeType: string;
  capturedAt: string;
  uploadedAt: string;
  uploadedByProfileId: number;
  uploadedByLabel: string;
  notes: string;
  signedUrl: string;
}

export interface AuditLog {
  id: number;
  familyGroupId: number;
  profileId: number;
  actorLabel: string;
  action: string;
  entityType: string;
  entityId: number | null;
  description: string;
  metadata: Record<string, unknown> | null;
  parentAuditId: number | null;
  createdAt: string;
}

export interface NotificationLog {
  id: number;
  profileId: number;
  medicationId: number | null;
  careActivityId: number | null;
  doseLogId: number | null;
  dedupeKey: string;
  scheduledAt: string;
  sentAt: string | null;
  status: string;
  payload: Record<string, unknown> | null;
}

export interface OnlineCaregiver {
  profileId: number;
  displayName: string;
  role: string;
}

export interface FamilySnapshot {
  serverTime: string;
  familyGroup: FamilyGroup;
  child: Child;
  members: FamilyMember[];
  medications: Medication[];
  careActivities: CareActivity[];
  careLogs: CareLog[];
  photos: WoundPhoto[];
  history: AuditLog[];
  pushStatus: {
    hasActiveSubscription: boolean;
    recentLogs: NotificationLog[];
  };
  onlineCaregivers?: OnlineCaregiver[];
}

export interface DoseSlotItem {
  key: string;
  medication: Medication;
  scheduleId: number;
  scheduledTime: string;
  scheduledAtIso: string;
  scheduledDateObj: Date;
  status: 'pending' | 'upcoming' | 'overdue' | 'administered' | 'late' | 'omitted' | 'queued';
  doseLog: DoseLog | null;
  remainingText: string;
  diffMinutes: number;
}

export interface QueuedMutation {
  id: string;
  type: 'register_dose' | 'complete_care';
  createdAt: string;
  payload: Record<string, unknown>;
}
