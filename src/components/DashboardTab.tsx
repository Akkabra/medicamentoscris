import React from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Clock,
  Pill,
  Sparkles,
  Stethoscope,
} from 'lucide-react';
import type { DoseSlotItem, FamilySnapshot, TabKey } from '../types/app.ts';
import {
  diffDaysDateStr,
  formatClockTime,
  formatDateOnlyInTz,
  formatDateTimeInTz,
  getDatePartsInTimeZone,
} from '../lib/time-client.ts';

interface DashboardTabProps {
  snapshot: FamilySnapshot;
  doseSlots: DoseSlotItem[];
  onRegisterDose: (slot: DoseSlotItem) => void;
  onNavigate: (tab: TabKey) => void;
}

export const DashboardTab: React.FC<DashboardTabProps> = ({
  snapshot,
  doseSlots,
  onRegisterDose,
  onNavigate,
}) => {
  const tz = snapshot.familyGroup.timezone || 'America/Bogota';
  const todayStr = getDatePartsInTimeZone(new Date(), tz).dateStr;
  const treatmentDay = Math.max(
    1,
    diffDaysDateStr(snapshot.child.treatmentStartDate, todayStr) + 1,
  );

  const activeMeds = snapshot.medications.filter((m) => m.active);
  const unconfirmedMeds = activeMeds.filter((m) => !m.confirmedByParent);
  const maxDuration = activeMeds.reduce((acc, m) => Math.max(acc, m.durationDays), 7);

  const completedToday = doseSlots.filter(
    (s) => s.status === 'administered' || s.status === 'late',
  ).length;
  const pendingToday = doseSlots.filter(
    (s) => s.status === 'pending' || s.status === 'upcoming' || s.status === 'overdue',
  ).length;
  const totalToday = doseSlots.length;
  const progressPct = totalToday > 0 ? Math.round((completedToday / totalToday) * 100) : 0;

  const careActivity = snapshot.careActivities[0] ?? null;
  const careDaysRemaining = careActivity
    ? diffDaysDateStr(todayStr, careActivity.nextDueDate)
    : null;
  const latestPhoto = snapshot.photos[0] ?? null;
  const recentHistory = snapshot.history.slice(0, 6);

  return (
    <div className="space-y-6">
      {/* Main child summary card */}
      <section className="rounded-3xl bg-white p-5 sm:p-6 shadow-xs border border-slate-200/80">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-[#2478D4]">
              Un día a la vez. Estamos cuidando de Cris juntos.
            </p>
            <h2 className="mt-1 text-2xl font-bold text-[#17365C] tracking-tight">
              {snapshot.child.name}
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-semibold text-[#17365C]">
                Día {treatmentDay} de tratamiento
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {pendingToday === 0 && totalToday > 0
                  ? 'Dosis del día completadas'
                  : `${pendingToday} ${pendingToday === 1 ? 'dosis pendiente' : 'dosis pendientes'} hoy`}
              </span>
            </div>
          </div>

          <div className="sm:text-right">
            <span className="font-mono text-2xl font-bold text-[#17365C] tabular-nums">
              {progressPct}%
            </span>
            <p className="text-xs text-slate-500">
              {completedToday} de {totalToday} tomas hoy · ciclo de {maxDuration} días
            </p>
          </div>
        </div>

        <div className="mt-4 h-3 w-full rounded-full bg-[#EAF3FF] overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              progressPct === 100 && totalToday > 0 ? 'bg-[#24A56A]' : 'bg-[#2478D4]'
            }`}
            style={{ width: `${Math.max(4, progressPct)}%` }}
          />
        </div>
      </section>

      {/* Unconfirmed prescription alert */}
      {unconfirmedMeds.length > 0 && (
        <section className="rounded-2xl bg-[#F2A43A]/10 border border-[#F2A43A]/40 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-[#F2A43A] shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-bold text-[#17365C]">
                Confirma las horas de la fórmula médica
              </p>
              <p className="text-xs text-slate-600 mt-0.5">
                {unconfirmedMeds.map((m) => m.name).join(' y ')} están transcritos con horarios sugeridos. Revisa y confirma las horas indicadas por el médico para activar los recordatorios automáticos.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('medicamentos')}
            className="min-h-[44px] px-4 rounded-xl bg-[#F2A43A] text-white text-xs font-bold hover:bg-[#dc9029] transition whitespace-nowrap shrink-0"
          >
            Confirmar horarios
          </button>
        </section>
      )}

      {/* Next doses + Today's summary grid on desktop */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-[#17365C]">Próximas dosis de hoy</h3>
            <button
              type="button"
              onClick={() => onNavigate('medicamentos')}
              className="text-xs font-semibold text-[#2478D4] hover:underline min-h-[36px] px-2"
            >
              Ver fórmula
            </button>
          </div>

          {doseSlots.length === 0 ? (
            <div className="rounded-3xl bg-white p-6 text-center border border-slate-200/80">
              <Pill className="h-8 w-8 text-[#2478D4] mx-auto" />
              <p className="mt-2 text-sm font-semibold text-[#17365C]">
                No hay dosis programadas para hoy
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Revisa las fechas y horarios en la pestaña Medicamentos.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {doseSlots.map((slot) => {
                const isDone =
                  slot.status === 'administered' ||
                  slot.status === 'late' ||
                  slot.status === 'omitted';
                const isQueued = slot.status === 'queued';
                const isOverdue = slot.status === 'overdue';
                const isUpcoming = slot.status === 'upcoming';

                return (
                  <article
                    key={slot.key}
                    className={`rounded-3xl bg-white p-5 border transition ${
                      isOverdue
                        ? 'border-[#E45858]/50 shadow-xs'
                        : isUpcoming
                          ? 'border-[#F2A43A]/60 shadow-xs'
                          : isDone
                            ? 'border-slate-200/70 opacity-90'
                            : 'border-slate-200/80'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span
                            className={`font-bold ${
                              isDone
                                ? slot.status === 'omitted'
                                  ? 'text-[#E45858]'
                                  : 'text-[#24A56A]'
                                : isOverdue
                                  ? 'text-[#E45858]'
                                  : isUpcoming
                                    ? 'text-[#F2A43A]'
                                    : isQueued
                                      ? 'text-[#F2A43A]'
                                      : 'text-[#2478D4]'
                            }`}
                          >
                            {slot.status === 'administered'
                              ? 'Administrado'
                              : slot.status === 'late'
                                ? 'Administrado fuera de horario'
                                : slot.status === 'omitted'
                                  ? 'Omitida'
                                  : slot.status === 'queued'
                                    ? 'Pendiente de sincronización'
                                    : isOverdue
                                      ? 'Atrasada · Pendiente'
                                      : isUpcoming
                                        ? 'Próxima dosis'
                                        : 'Pendiente'}
                          </span>
                          <span aria-hidden="true" className="text-slate-300">
                            ·
                          </span>
                          <span className="text-slate-500 tabular-nums">
                            {slot.remainingText}
                          </span>
                        </div>

                        <h4 className="mt-1 text-lg font-bold text-[#17365C]">
                          {slot.medication.name}{' '}
                          <span className="text-sm font-medium text-slate-500">
                            {slot.medication.presentation}
                          </span>
                        </h4>
                      </div>

                      <div className="text-right shrink-0">
                        <p className="font-mono text-xl font-bold text-[#2478D4] tabular-nums">
                          {slot.medication.dose} {slot.medication.unit}
                        </p>
                        <p className="text-xs text-slate-500 tabular-nums">
                          Hora: {formatClockTime(slot.scheduledTime)}
                        </p>
                      </div>
                    </div>

                    {isDone && slot.doseLog ? (
                      <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
                        <div className="flex items-center gap-1.5">
                          <CheckCircle2
                            className={`h-4 w-4 ${
                              slot.status === 'omitted' ? 'text-[#E45858]' : 'text-[#24A56A]'
                            }`}
                          />
                          <span>
                            Registrado por <strong>{slot.doseLog.administeredByLabel}</strong>
                          </span>
                        </div>
                        <span className="tabular-nums">
                          {slot.doseLog.administeredAt
                            ? formatDateTimeInTz(slot.doseLog.administeredAt, tz)
                            : formatDateTimeInTz(slot.doseLog.createdAt, tz)}
                        </span>
                      </div>
                    ) : isQueued ? (
                      <div className="mt-3 pt-3 border-t border-slate-100 flex items-center gap-2 text-xs font-medium text-[#F2A43A]">
                        <Clock className="h-4 w-4" />
                        <span>Guardado localmente. Se enviará al recuperar conexión.</span>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onRegisterDose(slot)}
                        className={`mt-4 w-full min-h-[48px] rounded-2xl text-white font-bold text-sm shadow-xs active:scale-[0.99] transition ${
                          isOverdue
                            ? 'bg-[#E45858] hover:bg-[#d34949]'
                            : 'bg-[#2478D4] hover:bg-[#1D65B5]'
                        }`}
                      >
                        Registrar dosis
                      </button>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Right column: Activities of the day + Recent history */}
        <div className="lg:col-span-5 space-y-6">
          <section className="rounded-3xl bg-white p-5 border border-slate-200/80 space-y-4">
            <h3 className="text-base font-bold text-[#17365C]">Actividades del día</h3>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl bg-[#24A56A]/10 p-3.5">
                <p className="text-xs font-medium text-slate-600">Administrados</p>
                <p className="mt-1 font-mono text-2xl font-bold text-[#24A56A] tabular-nums">
                  {completedToday}
                </p>
              </div>
              <div className="rounded-2xl bg-[#EAF3FF] p-3.5">
                <p className="text-xs font-medium text-slate-600">Pendientes</p>
                <p className="mt-1 font-mono text-2xl font-bold text-[#2478D4] tabular-nums">
                  {pendingToday}
                </p>
              </div>
            </div>

            {careActivity && (
              <button
                type="button"
                onClick={() => onNavigate('curaciones')}
                className="w-full text-left rounded-2xl bg-[#F7F9FC] hover:bg-[#EAF3FF]/60 p-3.5 border border-slate-200/70 transition flex items-center justify-between gap-3 min-h-[56px]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="h-10 w-10 rounded-xl bg-[#EAF3FF] text-[#2478D4] flex items-center justify-center shrink-0">
                    <Stethoscope className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs text-slate-500">Próxima curación</p>
                    <p className="text-sm font-bold text-[#17365C] truncate">
                      {formatDateOnlyInTz(careActivity.nextDueDate)}
                    </p>
                  </div>
                </div>
                <span
                  className={`text-xs font-bold shrink-0 ${
                    careDaysRemaining !== null && careDaysRemaining <= 0
                      ? 'text-[#F2A43A]'
                      : 'text-[#2478D4]'
                  }`}
                >
                  {careDaysRemaining === 0
                    ? 'Hoy'
                    : careDaysRemaining !== null && careDaysRemaining < 0
                      ? `Atrasada ${Math.abs(careDaysRemaining)} d`
                      : `En ${careDaysRemaining} días`}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onNavigate('fotos')}
              className="w-full text-left rounded-2xl bg-[#F7F9FC] hover:bg-[#EAF3FF]/60 p-3.5 border border-slate-200/70 transition flex items-center justify-between gap-3 min-h-[56px]"
            >
              <div className="flex items-center gap-3 min-w-0">
                {latestPhoto ? (
                  <img
                    src={latestPhoto.signedUrl}
                    alt="Última fotografía registrada"
                    referrerPolicy="no-referrer"
                    className="h-10 w-10 rounded-xl object-cover shrink-0 border border-slate-200"
                  />
                ) : (
                  <div className="h-10 w-10 rounded-xl bg-[#EAF3FF] text-[#2478D4] flex items-center justify-center shrink-0">
                    <Camera className="h-5 w-5" />
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-xs text-slate-500">Última fotografía</p>
                  <p className="text-sm font-bold text-[#17365C] truncate">
                    {latestPhoto
                      ? `${latestPhoto.uploadedByLabel} · ${formatDateTimeInTz(latestPhoto.capturedAt, tz)}`
                      : 'Sin fotografías aún'}
                  </p>
                </div>
              </div>
              <Sparkles className="h-4 w-4 text-slate-400 shrink-0" />
            </button>
          </section>

          {/* Recent history */}
          <section className="rounded-3xl bg-white p-5 border border-slate-200/80">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-bold text-[#17365C]">Historial reciente</h3>
              <button
                type="button"
                onClick={() => onNavigate('historial')}
                className="text-xs font-semibold text-[#2478D4] hover:underline min-h-[36px] px-2"
              >
                Ver todo
              </button>
            </div>

            {recentHistory.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">
                Aún no hay movimientos registrados.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {recentHistory.map((item) => (
                  <div key={item.id} className="py-2.5 first:pt-0 last:pb-0">
                    <p className="text-sm text-[#243247] leading-snug">
                      {item.description}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-400 tabular-nums">
                      {item.actorLabel} · {formatDateTimeInTz(item.createdAt, tz)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
