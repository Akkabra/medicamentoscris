import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Camera,
  ClipboardList,
  Home,
  Pill,
  Settings,
  Stethoscope,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { AuthOnboarding } from './components/AuthOnboarding.tsx';
import { BrandMark } from './components/BrandMark.tsx';
import { CareTab } from './components/CareTab.tsx';
import { DashboardTab } from './components/DashboardTab.tsx';
import { DoseConfirmModal } from './components/DoseConfirmModal.tsx';
import { HistoryTab } from './components/HistoryTab.tsx';
import { MedicationsTab } from './components/MedicationsTab.tsx';
import { PhotosTab } from './components/PhotosTab.tsx';
import { PWAInstallButton } from './components/PWAInstallButton.tsx';
import { SettingsView } from './components/SettingsView.tsx';
import { useFamilyRealtime } from './hooks/useFamilyRealtime.ts';
import { useOnlineStatus } from './hooks/useOnlineStatus.ts';
import { auth, authFetch } from './lib/firebase.ts';
import {
  enqueueMutation,
  loadCachedSnapshot,
  loadSyncQueue,
  removeMutation,
  saveCachedSnapshot,
} from './lib/offline-queue.ts';
import { computeTodayDoseSlots, formatTodayHeader } from './lib/time-client.ts';
import type {
  DoseSlotItem,
  FamilySnapshot,
  Profile,
  QueuedMutation,
  TabKey,
} from './types/app.ts';

export default function App() {
  const isOnline = useOnlineStatus();

  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [vapidPublicKey, setVapidPublicKey] = useState('');
  const [snapshot, setSnapshot] = useState<FamilySnapshot | null>(null);
  const [loadingApp, setLoadingApp] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<TabKey>(() => {
    const params = new URLSearchParams(window.location.search);
    const t = params.get('tab');
    if (
      t === 'inicio' ||
      t === 'medicamentos' ||
      t === 'curaciones' ||
      t === 'fotos' ||
      t === 'historial' ||
      t === 'ajustes'
    ) {
      return t;
    }
    return 'inicio';
  });

  const [initialInviteCode] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return (params.get('invite') || '').trim().toUpperCase();
  });

  const [selectedDoseSlot, setSelectedDoseSlot] = useState<DoseSlotItem | null>(null);
  const [doseSubmitting, setDoseSubmitting] = useState(false);
  const [queuedMutations, setQueuedMutations] = useState<QueuedMutation[]>([]);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [nowTick, setNowTick] = useState(() => new Date());

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((curr) => (curr === msg ? null : curr));
    }, 4500);
  }, []);

  // Update clock every 30s for countdowns
  useEffect(() => {
    const timer = window.setInterval(() => setNowTick(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);

  // Firebase Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (!user) {
        setProfile(null);
        setSnapshot(null);
        setQueuedMutations([]);
        setLoadingApp(false);
      }
    });
    return () => unsub();
  }, []);

  const fetchSnapshot = useCallback(async () => {
    if (!firebaseUser) return;
    try {
      const meRes = await authFetch('/api/me');
      if (!meRes.ok) {
        const errBody = (await meRes.json().catch(() => ({}))) as { error?: string };
        throw new Error(errBody.error || `Error del servidor (${meRes.status}).`);
      }
      const meData = (await meRes.json()) as {
        profile: Profile;
        familyGroup: unknown;
        vapidPublicKey: string;
      };
      setProfile(meData.profile);
      setVapidPublicKey(meData.vapidPublicKey || '');

      if (meData.familyGroup) {
        const snapRes = await authFetch('/api/family/snapshot');
        if (snapRes.ok) {
          const snapData = (await snapRes.json()) as FamilySnapshot;
          setSnapshot(snapData);
          saveCachedSnapshot(firebaseUser.uid, snapData);
        }
      } else {
        setSnapshot(null);
      }
      setLoadError(null);
    } catch (err: unknown) {
      const cached = loadCachedSnapshot(firebaseUser.uid);
      if (cached) {
        setSnapshot(cached);
        setLoadError(null);
      } else {
        const msg = err instanceof Error ? err.message : '';
        setLoadError(msg || 'No pudimos conectar con el servidor. Verifica tu internet.');
      }
    } finally {
      setLoadingApp(false);
    }
  }, [firebaseUser]);

  // Initial load when firebaseUser changes
  useEffect(() => {
    if (!authReady || !firebaseUser) return;
    setQueuedMutations(loadSyncQueue(firebaseUser.uid));
    const cached = loadCachedSnapshot(firebaseUser.uid);
    if (cached) {
      setSnapshot(cached);
      setLoadingApp(false);
    } else {
      setLoadingApp(true);
    }
    void fetchSnapshot();
  }, [authReady, firebaseUser, fetchSnapshot]);

  // Real-time WebSocket sync
  const { wsConnected, onlineCaregivers } = useFamilyRealtime(
    Boolean(firebaseUser && snapshot),
    isOnline,
    () => {
      void fetchSnapshot();
    },
  );

  // Flush offline sync queue when connection returns
  useEffect(() => {
    if (!isOnline || !firebaseUser || queuedMutations.length === 0) return;

    let cancelled = false;
    const flush = async () => {
      for (const item of queuedMutations) {
        if (cancelled) break;
        try {
          const endpoint =
            item.type === 'register_dose' ? '/api/doses' : '/api/care/complete';
          const res = await authFetch(endpoint, {
            method: 'POST',
            body: JSON.stringify(item.payload),
          });
          if (res.ok) {
            const nextQueue = removeMutation(firebaseUser.uid, item.id);
            setQueuedMutations(nextQueue);
            showToast('Registro pendiente sincronizado con el servidor.');
          } else if (res.status === 409) {
            const errData = (await res.json()) as { error?: string };
            const nextQueue = removeMutation(firebaseUser.uid, item.id);
            setQueuedMutations(nextQueue);
            showToast(errData.error || 'El otro cuidador ya registró esta actividad.');
          }
        } catch {
          break;
        }
      }
      await fetchSnapshot();
    };

    void flush();
    return () => {
      cancelled = true;
    };
  }, [isOnline, firebaseUser, queuedMutations, fetchSnapshot, showToast]);

  const handleSnapshotUpdate = useCallback(
    (nextSnap: FamilySnapshot) => {
      setSnapshot(nextSnap);
      if (firebaseUser) {
        saveCachedSnapshot(firebaseUser.uid, nextSnap);
      }
    },
    [firebaseUser],
  );

  const caregiverLabel = useMemo(() => {
    if (!snapshot || !profile) return 'Cuidador';
    const member = snapshot.members.find((m) => m.profileId === profile.id);
    return member?.displayName || profile.fullName;
  }, [snapshot, profile]);

  const doseSlots = useMemo(() => {
    if (!snapshot) return [];
    return computeTodayDoseSlots(
      snapshot.medications,
      snapshot.familyGroup.timezone || 'America/Bogota',
      nowTick,
      queuedMutations,
    );
  }, [snapshot, nowTick, queuedMutations]);

  const handleConfirmDose = async (params: {
    status: 'administered' | 'late' | 'omitted';
    administeredAt: string;
    notes: string;
  }) => {
    if (!selectedDoseSlot || !firebaseUser) return;

    const mutationId = `dose_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const payload = {
      medicationId: selectedDoseSlot.medication.id,
      scheduleId: selectedDoseSlot.scheduleId,
      scheduledAt: selectedDoseSlot.scheduledAtIso,
      administeredAt: params.administeredAt,
      status: params.status,
      notes: params.notes,
      clientMutationId: mutationId,
    };

    if (!isOnline) {
      const next = enqueueMutation(firebaseUser.uid, {
        id: mutationId,
        type: 'register_dose',
        createdAt: new Date().toISOString(),
        payload,
      });
      setQueuedMutations(next);
      setSelectedDoseSlot(null);
      showToast('Sin conexión: dosis guardada localmente para sincronizar luego.');
      return;
    }

    setDoseSubmitting(true);
    try {
      const res = await authFetch('/api/doses', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        snapshot?: FamilySnapshot;
        error?: string;
      };
      if (res.status === 409) {
        showToast(data.error || 'Esta dosis ya fue registrada por el otro cuidador.');
        setSelectedDoseSlot(null);
        await fetchSnapshot();
        return;
      }
      if (!res.ok) {
        showToast(data.error || 'No se pudo registrar la dosis.');
        return;
      }
      if (data.snapshot) {
        handleSnapshotUpdate(data.snapshot);
      }
      setSelectedDoseSlot(null);
      showToast('Dosis registrada y sincronizada.');
    } catch {
      const next = enqueueMutation(firebaseUser.uid, {
        id: mutationId,
        type: 'register_dose',
        createdAt: new Date().toISOString(),
        payload,
      });
      setQueuedMutations(next);
      setSelectedDoseSlot(null);
      showToast('Sin red: dosis guardada en cola de sincronización.');
    } finally {
      setDoseSubmitting(false);
    }
  };

  const handleQueueCareCompletion = (payload: Record<string, unknown>) => {
    if (!firebaseUser) return;
    const next = enqueueMutation(firebaseUser.uid, {
      id: String(payload['clientMutationId'] || `care_${Date.now()}`),
      type: 'complete_care',
      createdAt: new Date().toISOString(),
      payload,
    });
    setQueuedMutations(next);
    showToast('Limpieza guardada localmente. Se sincronizará al volver la conexión.');
  };

  if (!authReady || (firebaseUser && loadingApp)) {
    return (
      <div className="min-h-screen bg-[#F7F9FC] flex flex-col items-center justify-center p-6">
        <BrandMark variant="icon" className="h-14 w-14" />
        <p className="mt-4 text-sm font-semibold text-[#17365C]">
          Preparando el cuidado de Cris...
        </p>
      </div>
    );
  }

  if (!firebaseUser || !snapshot) {
    return (
      <>
        {loadError && (
          <div className="bg-[#E45858] text-white text-xs text-center py-2 px-4">
            {loadError}
          </div>
        )}
        <AuthOnboarding
          firebaseUser={firebaseUser}
          initialInviteCode={initialInviteCode}
          onFamilyReady={(snap) => {
            handleSnapshotUpdate(snap);
            void fetchSnapshot();
          }}
        />
      </>
    );
  }

  const tz = snapshot.familyGroup.timezone || 'America/Bogota';
  const todayFormatted = formatTodayHeader(nowTick, tz);

  return (
    <div className="min-h-screen bg-[#F7F9FC] text-[#243247] pb-24">
      {/* Compact Sticky Header */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200/80">
        <div className="mx-auto max-w-6xl px-4 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <BrandMark variant="icon" className="h-8 w-8 shrink-0" />
            <div className="min-w-0">
              <p className="text-sm font-bold text-[#17365C] truncate leading-tight">
                Hola, estamos cuidando de Cris
              </p>
              <div className="flex items-center gap-1.5 text-[11px] text-slate-500 truncate">
                <span className="capitalize">{todayFormatted}</span>
                <span aria-hidden="true">·</span>
                <span
                  className={`inline-flex items-center gap-1 font-medium ${
                    !isOnline
                      ? 'text-[#E45858]'
                      : wsConnected
                        ? 'text-[#24A56A]'
                        : 'text-slate-500'
                  }`}
                >
                  {isOnline ? (
                    <Wifi className="h-3 w-3 shrink-0" />
                  ) : (
                    <WifiOff className="h-3 w-3 shrink-0" />
                  )}
                  <span>
                    {!isOnline
                      ? 'Sin conexión'
                      : wsConnected
                        ? `En línea${onlineCaregivers.length > 1 ? ` (${onlineCaregivers.length})` : ''}`
                        : 'Conectado'}
                  </span>
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={() => setActiveTab('ajustes')}
              aria-label="Configuración"
              className={`min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center transition ${
                activeTab === 'ajustes'
                  ? 'bg-[#EAF3FF] text-[#2478D4]'
                  : 'text-[#17365C] hover:bg-slate-100'
              }`}
            >
              <Settings className="h-5 w-5" />
            </button>
          </div>
        </div>
      </header>

      {/* Offline / Pending Sync Alert */}
      {(!isOnline || queuedMutations.length > 0) && (
        <div className="bg-[#F2A43A] text-white text-xs font-semibold py-2 px-4 text-center">
          {!isOnline
            ? 'Modo sin conexión: mostrando la última información sincronizada.'
            : `Sincronizando ${queuedMutations.length} registro(s) pendiente(s)...`}
        </div>
      )}

      {/* Toast Notification */}
      {toastMsg && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-2rem)] max-w-md rounded-2xl bg-[#17365C] text-white px-4 py-3 text-xs font-semibold shadow-xl text-center">
          {toastMsg}
        </div>
      )}

      {/* Main Content */}
      <main className="mx-auto max-w-6xl px-4 py-5">
        {activeTab === 'inicio' && (
          <DashboardTab
            snapshot={snapshot}
            doseSlots={doseSlots}
            onRegisterDose={(slot) => setSelectedDoseSlot(slot)}
            onNavigate={setActiveTab}
          />
        )}
        {activeTab === 'medicamentos' && (
          <MedicationsTab
            snapshot={snapshot}
            onSnapshotUpdate={handleSnapshotUpdate}
          />
        )}
        {activeTab === 'curaciones' && (
          <CareTab
            snapshot={snapshot}
            caregiverLabel={caregiverLabel}
            isOnline={isOnline}
            onSnapshotUpdate={handleSnapshotUpdate}
            onQueueCareCompletion={handleQueueCareCompletion}
          />
        )}
        {activeTab === 'fotos' && (
          <PhotosTab
            snapshot={snapshot}
            isOnline={isOnline}
            onSnapshotUpdate={handleSnapshotUpdate}
          />
        )}
        {activeTab === 'historial' && (
          <HistoryTab
            snapshot={snapshot}
            onSnapshotUpdate={handleSnapshotUpdate}
          />
        )}
        {activeTab === 'ajustes' && profile && (
          <SettingsView
            snapshot={snapshot}
            profile={profile}
            vapidPublicKey={vapidPublicKey}
            isOnline={isOnline}
            wsConnected={wsConnected}
            pendingSyncCount={queuedMutations.length}
            onSnapshotUpdate={handleSnapshotUpdate}
            onForceSync={fetchSnapshot}
          />
        )}
      </main>

      {/* Dose Registration Confirmation Modal */}
      <DoseConfirmModal
        slot={selectedDoseSlot}
        caregiverLabel={caregiverLabel}
        timeZone={tz}
        submitting={doseSubmitting}
        onConfirm={handleConfirmDose}
        onClose={() => setSelectedDoseSlot(null)}
      />

      {/* 5-Tab Bottom Navigation */}
      <nav
        aria-label="Navegación principal"
        className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe"
      >
        <div className="mx-auto max-w-3xl grid grid-cols-5 h-16 items-center">
          {(
            [
              ['inicio', 'Inicio', Home],
              ['medicamentos', 'Medicamentos', Pill],
              ['curaciones', 'Curaciones', Stethoscope],
              ['fotos', 'Fotos', Camera],
              ['historial', 'Historial', ClipboardList],
            ] as const
          ).map(([key, label, Icon]) => {
            const active = activeTab === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setActiveTab(key)}
                className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 transition ${
                  active ? 'text-[#2478D4]' : 'text-slate-500 hover:text-[#17365C]'
                }`}
              >
                <Icon className={`h-5 w-5 ${active ? 'stroke-[2.4]' : 'stroke-[1.9]'}`} />
                <span className={`text-[10px] tracking-tight ${active ? 'font-bold' : 'font-medium'}`}>
                  {label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
