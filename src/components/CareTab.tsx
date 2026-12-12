import React, { useState } from 'react';
import {
  Calendar,
  Camera,
  CheckCircle2,
  Clock,
  Settings2,
  Stethoscope,
  X,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { compressImageFile } from '../lib/image-utils.ts';
import {
  diffDaysDateStr,
  formatClockTime,
  formatDateOnlyInTz,
  formatDateTimeInTz,
  getDatePartsInTimeZone,
} from '../lib/time-client.ts';
import type { FamilySnapshot } from '../types/app.ts';

interface CareTabProps {
  snapshot: FamilySnapshot;
  caregiverLabel: string;
  isOnline: boolean;
  onSnapshotUpdate: (snapshot: FamilySnapshot) => void;
  onQueueCareCompletion: (payload: Record<string, unknown>) => void;
}

export const CareTab: React.FC<CareTabProps> = ({
  snapshot,
  caregiverLabel,
  isOnline,
  onSnapshotUpdate,
  onQueueCareCompletion,
}) => {
  const tz = snapshot.familyGroup.timezone || 'America/Bogota';
  const todayStr = getDatePartsInTimeZone(new Date(), tz).dateStr;
  const activity = snapshot.careActivities[0] ?? null;

  const [showCompleteModal, setShowCompleteModal] = useState(false);
  const [showConfigModal, setShowConfigModal] = useState(false);
  const [observations, setObservations] = useState('');
  const [photoBase64, setPhotoBase64] = useState<string | null>(null);
  const [photoMimeType, setPhotoMimeType] = useState<string | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [freqDays, setFreqDays] = useState(activity?.frequencyDays ?? 4);
  const [startDate, setStartDate] = useState(activity?.startDate ?? todayStr);
  const [reminderTime, setReminderTime] = useState(activity?.reminderTime ?? '09:00');

  if (!activity) {
    return (
      <div className="rounded-3xl bg-white p-6 text-center border border-slate-200">
        No hay actividades de curación configuradas.
      </div>
    );
  }

  const daysRemaining = diffDaysDateStr(todayStr, activity.nextDueDate);
  const lastCompletedToday =
    activity.lastCompletedAt &&
    getDatePartsInTimeZone(new Date(activity.lastCompletedAt), tz).dateStr === todayStr;

  const statusLabel = lastCompletedToday
    ? 'Realizada'
    : daysRemaining <= 0
      ? 'Pendiente'
      : daysRemaining === 1
        ? 'Próxima'
        : 'Programada';

  const statusColor = lastCompletedToday
    ? 'text-[#24A56A]'
    : daysRemaining <= 0
      ? 'text-[#F2A43A]'
      : 'text-[#2478D4]';

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file);
      setPhotoBase64(compressed.base64);
      setPhotoMimeType(compressed.mimeType);
      setPhotoPreview(compressed.previewUrl);
    } catch {
      setErrorMsg('No se pudo procesar la fotografía seleccionada.');
    }
  };

  const handleCompleteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const payload = {
      careActivityId: activity.id,
      completedAt: new Date().toISOString(),
      observations: observations.trim(),
      photoBase64: photoBase64 ?? undefined,
      photoMimeType: photoMimeType ?? undefined,
      clientMutationId: `care_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    };

    if (!isOnline && !photoBase64) {
      onQueueCareCompletion(payload);
      setShowCompleteModal(false);
      setObservations('');
      return;
    }

    setBusy(true);
    try {
      const res = await authFetch('/api/care/complete', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as FamilySnapshot & { error?: string };
      if (!res.ok) {
        setErrorMsg(data.error || 'No se pudo registrar la limpieza.');
        return;
      }
      onSnapshotUpdate(data);
      setShowCompleteModal(false);
      setObservations('');
      setPhotoBase64(null);
      setPhotoMimeType(null);
      setPhotoPreview(null);
    } catch {
      if (!photoBase64) {
        onQueueCareCompletion(payload);
        setShowCompleteModal(false);
        setObservations('');
      } else {
        setErrorMsg('Sin conexión para subir la fotografía. Intenta de nuevo con internet.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await authFetch(`/api/care/${activity.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          frequencyDays: freqDays,
          startDate,
          reminderTime,
        }),
      });
      const data = (await res.json()) as FamilySnapshot & { error?: string };
      if (!res.ok) {
        setErrorMsg(data.error || 'No se pudo actualizar la frecuencia.');
        return;
      }
      onSnapshotUpdate(data);
      setShowConfigModal(false);
    } catch {
      setErrorMsg('Error de conexión al guardar la configuración.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#17365C]">Curaciones de Cris</h2>
          <p className="text-xs text-slate-500">
            {activity.activityType} · cada {activity.frequencyDays} días
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setFreqDays(activity.frequencyDays);
            setStartDate(activity.startDate);
            setReminderTime(activity.reminderTime);
            setShowConfigModal(true);
          }}
          className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-[#17365C] hover:bg-slate-50 inline-flex items-center gap-1.5"
        >
          <Settings2 className="h-4 w-4 text-[#2478D4]" />
          <span>Periodicidad</span>
        </button>
      </div>

      {/* Main Care Card */}
      <section className="rounded-3xl bg-white p-6 border border-slate-200/80 shadow-xs space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="h-12 w-12 rounded-2xl bg-[#EAF3FF] text-[#2478D4] flex items-center justify-center shrink-0">
              <Stethoscope className="h-6 w-6" />
            </div>
            <div>
              <span className={`text-xs font-bold ${statusColor}`}>{statusLabel}</span>
              <h3 className="text-lg font-bold text-[#17365C] mt-0.5">
                {activity.activityType}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Recordatorio a las {formatClockTime(activity.reminderTime)}
              </p>
            </div>
          </div>

          <div className="text-right shrink-0">
            <p className="font-mono text-2xl font-bold text-[#17365C] tabular-nums">
              {daysRemaining <= 0 ? 'Hoy' : `${daysRemaining} d`}
            </p>
            <p className="text-[11px] text-slate-500">
              {daysRemaining < 0
                ? `Atrasada ${Math.abs(daysRemaining)} d`
                : daysRemaining === 0
                  ? 'Toca hoy'
                  : 'días restantes'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
          <div className="rounded-2xl bg-[#F7F9FC] p-3.5 border border-slate-200/60">
            <p className="text-xs text-slate-500">Última limpieza realizada</p>
            <p className="mt-1 font-semibold text-[#17365C]">
              {activity.lastCompletedAt
                ? formatDateTimeInTz(activity.lastCompletedAt, tz)
                : 'Aún no registrada'}
            </p>
          </div>
          <div className="rounded-2xl bg-[#EAF3FF]/60 p-3.5 border border-[#2478D4]/15">
            <p className="text-xs text-slate-600">Próxima limpieza programada</p>
            <p className="mt-1 font-semibold text-[#17365C]">
              {formatDateOnlyInTz(activity.nextDueDate)}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setErrorMsg(null);
            setShowCompleteModal(true);
          }}
          className="w-full min-h-[50px] rounded-2xl bg-[#2478D4] text-white font-bold text-sm shadow-sm hover:bg-[#1D65B5] active:scale-[0.99] transition"
        >
          REGISTRAR LIMPIEZA
        </button>
      </section>

      {/* Care History List */}
      <section className="rounded-3xl bg-white p-5 border border-slate-200/80 space-y-3">
        <h3 className="text-base font-bold text-[#17365C]">
          Limpiezas confirmadas ({snapshot.careLogs.length})
        </h3>
        {snapshot.careLogs.length === 0 ? (
          <p className="text-xs text-slate-500 py-4 text-center">
            Aún no se han registrado curaciones. La próxima fecha se calculará automáticamente a partir de la limpieza confirmada.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {snapshot.careLogs.map((log) => (
              <div key={log.id} className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="h-5 w-5 text-[#24A56A] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-bold text-[#17365C]">
                      Limpieza #{log.cleaningNumber}
                    </p>
                    <p className="text-xs text-slate-500">
                      Por <strong>{log.completedByLabel}</strong> ·{' '}
                      {formatDateTimeInTz(log.completedAt, tz)}
                    </p>
                    {log.observations && (
                      <p className="mt-1 text-xs text-[#243247] bg-[#F7F9FC] rounded-xl px-3 py-2">
                        {log.observations}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Complete Cleaning Modal */}
      {showCompleteModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#17365C]/45 backdrop-blur-xs p-0 sm:p-4">
          <form
            onSubmit={handleCompleteSubmit}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white p-6 shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-[#17365C]">
                  Registrar limpieza #{snapshot.careLogs.length + 1}
                </h3>
                <p className="text-xs text-slate-500">
                  Responsable: <strong className="text-[#2478D4]">{caregiverLabel}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCompleteModal(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Observaciones de la curación
                </label>
                <textarea
                  rows={3}
                  value={observations}
                  onChange={(e) => setObservations(e.target.value)}
                  placeholder="Ej. Limpieza con suero fisiológico y cambio de gasa estéril."
                  className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:border-[#2478D4] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Fotografía de esta limpieza (opcional)
                </label>
                {photoPreview ? (
                  <div className="relative rounded-2xl overflow-hidden border border-slate-200">
                    <img
                      src={photoPreview}
                      alt="Vista previa de curación"
                      className="w-full h-44 object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setPhotoBase64(null);
                        setPhotoMimeType(null);
                        setPhotoPreview(null);
                      }}
                      className="absolute top-2 right-2 min-h-[36px] min-w-[36px] rounded-full bg-black/60 text-white flex items-center justify-center"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    <label className="min-h-[46px] rounded-xl border border-dashed border-[#2478D4]/50 bg-[#EAF3FF]/40 text-xs font-semibold text-[#17365C] flex items-center justify-center gap-2 cursor-pointer hover:bg-[#EAF3FF]">
                      <Camera className="h-4 w-4 text-[#2478D4]" />
                      <span>Tomar foto</span>
                      <input
                        type="file"
                        accept="image/*"
                        capture="environment"
                        onChange={(e) => void handlePhotoSelect(e)}
                        className="hidden"
                      />
                    </label>
                    <label className="min-h-[46px] rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-[#17365C] flex items-center justify-center gap-2 cursor-pointer hover:bg-slate-100">
                      <Calendar className="h-4 w-4 text-slate-500" />
                      <span>De galería</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => void handlePhotoSelect(e)}
                        className="hidden"
                      />
                    </label>
                  </div>
                )}
              </div>

              {errorMsg && (
                <p className="rounded-xl bg-[#E45858]/10 border border-[#E45858]/30 px-3 py-2 text-xs font-medium text-[#b93838]">
                  {errorMsg}
                </p>
              )}

              <div className="grid grid-cols-2 gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setShowCompleteModal(false)}
                  className="min-h-[48px] rounded-2xl border border-slate-200 text-slate-700 font-semibold text-sm"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[48px] rounded-2xl bg-[#24A56A] text-white font-bold text-sm hover:bg-[#1e8c59] disabled:opacity-60"
                >
                  {busy ? 'Guardando...' : 'Confirmar limpieza'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Frequency Config Modal */}
      {showConfigModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#17365C]/45 backdrop-blur-xs p-0 sm:p-4">
          <form
            onSubmit={handleSaveConfig}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white p-6 shadow-2xl border border-slate-200"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#17365C]">Configurar curaciones</h3>
              <button
                type="button"
                onClick={() => setShowConfigModal(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-3.5 text-sm">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Frecuencia (cada cuántos días)
                </label>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={freqDays}
                  onChange={(e) => setFreqDays(Number(e.target.value) || 4)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3 font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Fecha de inicio
                </label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Hora del recordatorio
                </label>
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-[#2478D4]" />
                  <input
                    type="time"
                    value={reminderTime}
                    onChange={(e) => setReminderTime(e.target.value)}
                    className="flex-1 min-h-[44px] rounded-xl border border-slate-200 px-3 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowConfigModal(false)}
                  className="min-h-[46px] rounded-xl border border-slate-200 font-semibold text-sm"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[46px] rounded-xl bg-[#2478D4] text-white font-semibold text-sm"
                >
                  {busy ? 'Guardando...' : 'Guardar'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
