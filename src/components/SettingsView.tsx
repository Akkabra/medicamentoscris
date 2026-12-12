import React, { useState } from 'react';
import {
  Bell,
  Check,
  Copy,
  LogOut,
  RefreshCw,
  Share2,
  Smartphone,
  Users,
} from 'lucide-react';
import { authFetch, logOut } from '../lib/firebase.ts';
import type { FamilySnapshot, Profile } from '../types/app.ts';
import { PWAInstallButton } from './PWAInstallButton.tsx';

interface SettingsViewProps {
  snapshot: FamilySnapshot;
  profile: Profile;
  vapidPublicKey: string;
  isOnline: boolean;
  wsConnected: boolean;
  pendingSyncCount: number;
  onSnapshotUpdate: (snapshot: FamilySnapshot) => void;
  onForceSync: () => Promise<void>;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  snapshot,
  profile,
  vapidPublicKey,
  isOnline,
  wsConnected,
  pendingSyncCount,
  onSnapshotUpdate,
  onForceSync,
}) => {
  const currentMember = snapshot.members.find((m) => m.profileId === profile.id);

  const [childName, setChildName] = useState(snapshot.child.name);
  const [treatmentStartDate, setTreatmentStartDate] = useState(
    snapshot.child.treatmentStartDate,
  );
  const [timezone, setTimezone] = useState(snapshot.familyGroup.timezone);
  const [displayName, setDisplayName] = useState(
    currentMember?.displayName || profile.fullName,
  );
  const [role, setRole] = useState<'papa' | 'mama'>(
    currentMember?.role === 'papa' ? 'papa' : 'mama',
  );
  const [notifyEnabled, setNotifyEnabled] = useState(profile.notifyEnabled);
  const [followupMinutes, setFollowupMinutes] = useState(profile.followupMinutes);

  const [saving, setSaving] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const inviteUrl = `${window.location.origin}/?invite=${snapshot.familyGroup.inviteCode}`;

  const handleCopyInvite = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setFeedback(`Comparte este código con el otro cuidador: ${snapshot.familyGroup.inviteCode}`);
    }
  };

  const handleShareInvite = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Cris Control Medicamentos',
          text: `Únete al espacio familiar para cuidar de ${snapshot.child.name}. Código: ${snapshot.familyGroup.inviteCode}`,
          url: inviteUrl,
        });
        return;
      } catch {
        // Fallback to copy
      }
    }
    await handleCopyInvite();
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const res = await authFetch('/api/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          childName,
          treatmentStartDate,
          timezone,
          displayName,
          role,
          notifyEnabled,
          followupMinutes,
        }),
      });
      const data = (await res.json()) as FamilySnapshot & { error?: string };
      if (!res.ok) {
        setFeedback(data.error || 'No se pudieron guardar los ajustes.');
        return;
      }
      onSnapshotUpdate(data);
      setFeedback('Configuración guardada y sincronizada.');
    } catch {
      setFeedback('Error de red al guardar los ajustes.');
    } finally {
      setSaving(false);
    }
  };

  const handleEnablePush = async () => {
    setPushBusy(true);
    setFeedback(null);
    try {
      if (!('Notification' in window) || !('serviceWorker' in navigator)) {
        setFeedback(
          'Este navegador no soporta notificaciones Web Push. En iPhone debes agregar la app a la pantalla de inicio desde Safari.',
        );
        return;
      }

      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        setFeedback(
          'Permiso de notificaciones denegado. Puedes habilitarlo desde la configuración del navegador.',
        );
        return;
      }

      const registration = await navigator.serviceWorker.ready;
      const appServerKey = urlBase64ToUint8Array(vapidPublicKey);
      const sub = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: appServerKey.buffer as ArrayBuffer,
      });

      const res = await authFetch('/api/push/subscribe', {
        method: 'POST',
        body: JSON.stringify({ subscription: sub.toJSON() }),
      });

      if (res.ok) {
        setNotifyEnabled(true);
        await onForceSync();
        setFeedback('Notificaciones activadas en este dispositivo.');
      } else {
        setFeedback('No se pudo registrar la suscripción en el servidor.');
      }
    } catch {
      setFeedback(
        'No se pudieron activar las notificaciones aquí. En iOS, instala primero la PWA en la pantalla de inicio.',
      );
    } finally {
      setPushBusy(false);
    }
  };

  const handleTestPush = async () => {
    setPushBusy(true);
    setFeedback(null);
    try {
      const res = await authFetch('/api/push/test', { method: 'POST' });
      const data = (await res.json()) as { sentCount?: number; status?: string };
      if (data.sentCount && data.sentCount > 0) {
        setFeedback('Notificación de prueba enviada. Revisa la barra de tu dispositivo.');
      } else {
        setFeedback('Primero activa las notificaciones en este teléfono para recibir la prueba.');
      }
    } catch {
      setFeedback('No se pudo enviar la prueba.');
    } finally {
      setPushBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-[#17365C]">Configuración</h2>
        <p className="text-xs text-slate-500">
          Preferencias familiares, notificaciones y sincronización
        </p>
      </div>

      {feedback && (
        <div className="rounded-2xl bg-[#EAF3FF] border border-[#2478D4]/30 px-4 py-3 text-xs font-semibold text-[#17365C]">
          {feedback}
        </div>
      )}

      {/* Family invitation card */}
      <section className="rounded-3xl bg-white p-5 border border-slate-200/80 space-y-4">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-[#EAF3FF] text-[#2478D4] flex items-center justify-center">
            <Users className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-[#17365C]">Cuidadores e invitación</h3>
            <p className="text-xs text-slate-500">
              Comparte este enlace seguro con el otro padre
            </p>
          </div>
        </div>

        <div className="rounded-2xl bg-[#F7F9FC] p-4 border border-slate-200/70 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-500">Código familiar</span>
            <span className="font-mono text-base font-bold text-[#17365C] tracking-wider">
              {snapshot.familyGroup.inviteCode}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => void handleCopyInvite()}
              className="min-h-[44px] rounded-xl border border-slate-200 bg-white text-xs font-semibold text-[#17365C] flex items-center justify-center gap-1.5"
            >
              {copied ? <Check className="h-4 w-4 text-[#24A56A]" /> : <Copy className="h-4 w-4" />}
              <span>{copied ? 'Copiado' : 'Copiar enlace'}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleShareInvite()}
              className="min-h-[44px] rounded-xl bg-[#2478D4] text-white text-xs font-semibold flex items-center justify-center gap-1.5"
            >
              <Share2 className="h-4 w-4" />
              <span>Enviar invitación</span>
            </button>
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold text-slate-500">
            Miembros conectados ({snapshot.members.length})
          </p>
          <div className="divide-y divide-slate-100">
            {snapshot.members.map((m) => (
              <div key={m.id} className="py-2 flex items-center justify-between text-sm">
                <div>
                  <p className="font-semibold text-[#17365C]">{m.displayName}</p>
                  <p className="text-xs text-slate-500">{m.email}</p>
                </div>
                <span className="text-xs font-semibold text-[#2478D4] capitalize">
                  {m.role === 'papa' ? 'Papá' : m.role === 'mama' ? 'Mamá' : 'Cuidador'}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Push Notifications & PWA Installation */}
      <section className="rounded-3xl bg-white p-5 border border-slate-200/80 space-y-4">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-[#EAF3FF] text-[#2478D4] flex items-center justify-center">
            <Bell className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-[#17365C]">
              Recordatorios y aplicación móvil
            </h3>
            <p className="text-xs text-slate-500">
              Te avisamos a la hora exacta para evitar olvidos, incluso con la app cerrada
            </p>
          </div>
        </div>

        <div className="rounded-2xl bg-[#F7F9FC] p-4 text-xs text-slate-600 space-y-2 border border-slate-200/70">
          <p className="font-semibold text-[#17365C]">
            ¿Por qué activar las notificaciones?
          </p>
          <p>
            Recibirás un aviso cuando toque dar Cefalexina, Advil Children o hacer la curación. Si alguno de los dos registra la dosis, el recordatorio se cancela automáticamente para ambos.
          </p>
          <p className="text-[11px] text-slate-500">
            Nota: En iPhone (iOS), Apple requiere instalar la app en la pantalla de inicio (Safari → Compartir → Agregar a pantalla de inicio) antes de conceder permiso de notificaciones.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={pushBusy}
            onClick={() => void handleEnablePush()}
            className="min-h-[46px] rounded-xl bg-[#2478D4] text-white text-xs font-bold hover:bg-[#1D65B5] transition disabled:opacity-60"
          >
            {snapshot.pushStatus.hasActiveSubscription
              ? 'Actualizar permiso en este dispositivo'
              : 'Activar notificaciones aquí'}
          </button>
          <button
            type="button"
            disabled={pushBusy}
            onClick={() => void handleTestPush()}
            className="min-h-[46px] rounded-xl border border-slate-200 bg-white text-[#17365C] text-xs font-semibold hover:bg-slate-50"
          >
            Enviar notificación de prueba
          </button>
        </div>

        <PWAInstallButton />
      </section>

      {/* General Profile & Child Settings */}
      <form
        onSubmit={handleSaveSettings}
        className="rounded-3xl bg-white p-5 border border-slate-200/80 space-y-4 text-sm"
      >
        <h3 className="text-base font-bold text-[#17365C]">Datos del tratamiento y cuidador</h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Nombre del niño
            </label>
            <input
              type="text"
              value={childName}
              onChange={(e) => setChildName(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Fecha de inicio del tratamiento
            </label>
            <input
              type="date"
              value={treatmentStartDate}
              onChange={(e) => setTreatmentStartDate(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Tu nombre visible
            </label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Rol familiar
            </label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value === 'papa' ? 'papa' : 'mama')}
              className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3 bg-white"
            >
              <option value="mama">Mamá</option>
              <option value="papa">Papá</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Zona horaria
            </label>
            <select
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3 bg-white"
            >
              <option value="America/Bogota">America/Bogota (Colombia)</option>
              <option value="America/Mexico_City">America/Mexico_City</option>
              <option value="America/Lima">America/Lima</option>
              <option value="America/Santiago">America/Santiago</option>
              <option value="America/Argentina/Buenos_Aires">America/Buenos_Aires</option>
              <option value="America/New_York">America/New_York</option>
              <option value="Europe/Madrid">Europe/Madrid</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Recordatorio adicional si sigue pendiente
            </label>
            <select
              value={followupMinutes}
              onChange={(e) => setFollowupMinutes(Number(e.target.value))}
              className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3 bg-white"
            >
              <option value={10}>10 minutos después</option>
              <option value={15}>15 minutos después</option>
              <option value={20}>20 minutos después</option>
              <option value={30}>30 minutos después</option>
            </select>
          </div>
        </div>

        <label className="flex items-center justify-between rounded-2xl bg-[#F7F9FC] px-4 py-3 cursor-pointer">
          <span className="text-sm font-medium text-[#17365C]">
            Recibir recordatorios en mi dispositivo
          </span>
          <input
            type="checkbox"
            checked={notifyEnabled}
            onChange={(e) => setNotifyEnabled(e.target.checked)}
            className="h-5 w-5 accent-[#2478D4]"
          />
        </label>

        <button
          type="submit"
          disabled={saving}
          className="w-full min-h-[48px] rounded-2xl bg-[#17365C] text-white font-bold text-sm hover:bg-[#102642] transition"
        >
          {saving ? 'Guardando...' : 'Guardar preferencias'}
        </button>
      </form>

      {/* Sync status & sign out */}
      <section className="rounded-3xl bg-white p-5 border border-slate-200/80 space-y-3">
        <div className="flex items-center justify-between text-xs">
          <div className="flex items-center gap-2 text-slate-600">
            <Smartphone className="h-4 w-4 text-[#2478D4]" />
            <span>
              Estado:{' '}
              <strong className="text-[#17365C]">
                {!isOnline
                  ? 'Sin conexión (datos locales)'
                  : wsConnected
                    ? 'Sincronizado en tiempo real'
                    : 'Conectado'}
              </strong>
              {pendingSyncCount > 0 ? ` · ${pendingSyncCount} por enviar` : ''}
            </span>
          </div>
          <button
            type="button"
            onClick={() => void onForceSync()}
            className="min-h-[36px] px-3 rounded-xl bg-[#EAF3FF] text-[#2478D4] font-semibold inline-flex items-center gap-1"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Sincronizar</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => void logOut()}
          className="w-full min-h-[44px] rounded-xl border border-[#E45858]/30 text-[#E45858] font-semibold text-sm flex items-center justify-center gap-2 hover:bg-red-50 transition"
        >
          <LogOut className="h-4 w-4" />
          <span>Cerrar sesión</span>
        </button>
      </section>
    </div>
  );
};
