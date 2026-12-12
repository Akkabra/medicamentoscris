import React, { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Edit3,
  Plus,
  ShieldAlert,
  X,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { formatClockTime } from '../lib/time-client.ts';
import type { FamilySnapshot, Medication } from '../types/app.ts';

interface MedicationsTabProps {
  snapshot: FamilySnapshot;
  onSnapshotUpdate: (snapshot: FamilySnapshot) => void;
}

export const MedicationsTab: React.FC<MedicationsTabProps> = ({
  snapshot,
  onSnapshotUpdate,
}) => {
  const [editingMed, setEditingMed] = useState<Medication | null>(null);
  const [creating, setCreating] = useState(false);

  const [name, setName] = useState('');
  const [presentation, setPresentation] = useState('Jarabe');
  const [dose, setDose] = useState('');
  const [unit, setUnit] = useState('ml');
  const [durationDays, setDurationDays] = useState(7);
  const [startDate, setStartDate] = useState('');
  const [times, setTimes] = useState<string[]>(['08:00', '20:00']);
  const [instructions, setInstructions] = useState('');
  const [active, setActive] = useState(true);
  const [confirmSaveModal, setConfirmSaveModal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const openEdit = (med: Medication) => {
    setCreating(false);
    setEditingMed(med);
    setName(med.name);
    setPresentation(med.presentation);
    setDose(med.dose);
    setUnit(med.unit);
    setDurationDays(med.durationDays);
    setStartDate(med.startDate);
    setTimes(med.schedules.map((s) => s.scheduledTime));
    setInstructions(med.instructions || '');
    setActive(med.active);
    setConfirmSaveModal(false);
    setErrorMsg(null);
  };

  const openCreate = () => {
    setEditingMed(null);
    setCreating(true);
    setName('');
    setPresentation('Jarabe');
    setDose('');
    setUnit('ml');
    setDurationDays(5);
    setStartDate(snapshot.child.treatmentStartDate);
    setTimes(['08:00', '20:00']);
    setInstructions('');
    setActive(true);
    setConfirmSaveModal(false);
    setErrorMsg(null);
  };

  const handleConfirmFormulaTimes = async (med: Medication) => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await authFetch(`/api/medications/${med.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          confirmedByParent: true,
          instructions:
            med.instructions.includes('Confirmar con la fórmula médica')
              ? 'Horario confirmado según fórmula médica.'
              : med.instructions,
        }),
      });
      const data = (await res.json()) as FamilySnapshot & { error?: string };
      if (!res.ok) {
        setErrorMsg(data.error || 'No se pudo confirmar.');
        return;
      }
      onSnapshotUpdate(data);
    } catch {
      setErrorMsg('Error de conexión al confirmar horario.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveMedication = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const cleanTimes = times.filter((t) => /^\d{2}:\d{2}$/.test(t));
      if (!name.trim() || !dose.trim() || cleanTimes.length === 0) {
        setErrorMsg('Completa el nombre, la dosis y al menos un horario.');
        setBusy(false);
        return;
      }

      const url = creating ? '/api/medications' : `/api/medications/${editingMed!.id}`;
      const method = creating ? 'POST' : 'PATCH';
      const res = await authFetch(url, {
        method,
        body: JSON.stringify({
          name: name.trim(),
          presentation: presentation.trim(),
          dose: dose.trim(),
          unit: unit.trim(),
          frequency: cleanTimes.length,
          durationDays,
          startDate,
          times: cleanTimes,
          instructions: instructions.trim(),
          active,
          confirmedByParent: true,
        }),
      });
      const data = (await res.json()) as FamilySnapshot & { error?: string };
      if (!res.ok) {
        setErrorMsg(data.error || 'No se pudo guardar el medicamento.');
        return;
      }
      onSnapshotUpdate(data);
      setEditingMed(null);
      setCreating(false);
      setConfirmSaveModal(false);
    } catch {
      setErrorMsg('Error de red al guardar los cambios.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#17365C]">Medicamentos</h2>
          <p className="text-xs text-slate-500">
            Fórmula médica y horarios exactos para {snapshot.child.name}
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="min-h-[44px] px-4 rounded-xl bg-[#2478D4] text-white text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[#1D65B5] transition shrink-0"
        >
          <Plus className="h-4 w-4" />
          <span>Agregar</span>
        </button>
      </div>

      {errorMsg && (
        <div className="rounded-2xl bg-[#E45858]/10 border border-[#E45858]/30 p-3.5 text-xs font-medium text-[#b93838]">
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {snapshot.medications.map((med) => (
          <article
            key={med.id}
            className="rounded-3xl bg-white p-5 border border-slate-200/80 flex flex-col justify-between gap-4"
          >
            <div>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-xs">
                    <span
                      className={`font-bold ${
                        med.active ? 'text-[#24A56A]' : 'text-slate-400'
                      }`}
                    >
                      {med.active ? 'Activo' : 'Finalizado'}
                    </span>
                    <span aria-hidden="true" className="text-slate-300">
                      ·
                    </span>
                    <span className="text-slate-500">
                      {med.frequency}x al día · {med.durationDays} días
                    </span>
                  </div>
                  <h3 className="mt-1 text-lg font-bold text-[#17365C]">{med.name}</h3>
                  <p className="text-xs text-slate-500">{med.presentation}</p>
                </div>

                <div className="text-right shrink-0">
                  <p className="font-mono text-xl font-bold text-[#2478D4] tabular-nums">
                    {med.dose} {med.unit}
                  </p>
                  <p className="text-[11px] text-slate-400">por toma</p>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                {med.schedules.map((s) => (
                  <span
                    key={s.id}
                    className="inline-flex items-center gap-1 rounded-xl bg-[#EAF3FF] px-3 py-1.5 text-xs font-semibold text-[#17365C] tabular-nums"
                  >
                    <Clock className="h-3.5 w-3.5 text-[#2478D4]" />
                    {formatClockTime(s.scheduledTime)}
                  </span>
                ))}
              </div>

              <div className="mt-3 text-xs text-slate-500 space-y-1">
                <p>
                  Vigencia: <span className="font-medium text-[#243247]">{med.startDate}</span> al{' '}
                  <span className="font-medium text-[#243247]">{med.endDate}</span>
                </p>
                {med.instructions && (
                  <p className="text-slate-600">{med.instructions}</p>
                )}
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 space-y-2">
              {!med.confirmedByParent && (
                <div className="rounded-2xl bg-[#F2A43A]/10 border border-[#F2A43A]/30 p-3 space-y-2">
                  <div className="flex items-start gap-2 text-xs text-amber-900">
                    <ShieldAlert className="h-4 w-4 text-[#F2A43A] shrink-0 mt-0.5" />
                    <span>
                      Por confirmar: verifica con tu fórmula médica antes de activar los recordatorios.
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => openEdit(med)}
                      className="flex-1 min-h-[40px] rounded-xl bg-white border border-slate-200 text-xs font-semibold text-[#17365C] hover:bg-slate-50"
                    >
                      Ajustar horas
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleConfirmFormulaTimes(med)}
                      className="flex-1 min-h-[40px] rounded-xl bg-[#24A56A] text-white text-xs font-bold hover:bg-[#1e8c59]"
                    >
                      Confirmar horario
                    </button>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between gap-2">
                {med.confirmedByParent && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#24A56A]">
                    <CheckCircle2 className="h-4 w-4" />
                    Recordatorios activos
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => openEdit(med)}
                  className="ml-auto min-h-[40px] px-3.5 rounded-xl border border-slate-200 text-xs font-semibold text-[#17365C] hover:bg-slate-50 inline-flex items-center gap-1.5"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  <span>Editar con confirmación</span>
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>

      {/* Edit / Create Medication Modal */}
      {(editingMed || creating) && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#17365C]/45 backdrop-blur-xs p-0 sm:p-4">
          <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl bg-white p-6 shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#17365C]">
                {creating ? 'Nuevo medicamento' : `Editar ${editingMed?.name}`}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setEditingMed(null);
                  setCreating(false);
                }}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-3.5 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Nombre
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Presentación
                  </label>
                  <input
                    type="text"
                    value={presentation}
                    onChange={(e) => setPresentation(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Dosis
                  </label>
                  <input
                    type="text"
                    value={dose}
                    onChange={(e) => setDose(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Unidad
                  </label>
                  <select
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3 text-sm bg-white"
                  >
                    <option value="ml">ml</option>
                    <option value="mg">mg</option>
                    <option value="gotas">gotas</option>
                    <option value="tableta">tableta</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Duración (días)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={90}
                    value={durationDays}
                    onChange={(e) => setDurationDays(Number(e.target.value) || 1)}
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3 text-sm font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Fecha de inicio
                  </label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Estado
                  </label>
                  <select
                    value={active ? 'active' : 'finished'}
                    onChange={(e) => setActive(e.target.value === 'active')}
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3 text-sm bg-white"
                  >
                    <option value="active">Activo</option>
                    <option value="finished">Finalizado</option>
                  </select>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-slate-600">
                    Horas exactas de administración
                  </label>
                  <button
                    type="button"
                    onClick={() => setTimes([...times, '12:00'])}
                    className="text-xs font-semibold text-[#2478D4] hover:underline"
                  >
                    + Añadir hora
                  </button>
                </div>
                <div className="space-y-2">
                  {times.map((t, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        type="time"
                        value={t}
                        onChange={(e) => {
                          const next = [...times];
                          next[idx] = e.target.value;
                          setTimes(next);
                        }}
                        className="flex-1 min-h-[44px] rounded-xl border border-slate-200 px-3 text-sm font-mono"
                      />
                      {times.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setTimes(times.filter((_, i) => i !== idx))}
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#E45858] hover:bg-red-50"
                          aria-label="Quitar hora"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Instrucciones adicionales
                </label>
                <textarea
                  rows={2}
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  placeholder="Ej. Administrar después de comidas, agitar frasco antes."
                  className="w-full rounded-xl border border-slate-200 p-3 text-sm"
                />
              </div>

              {!confirmSaveModal ? (
                <div className="pt-2 flex gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingMed(null);
                      setCreating(false);
                    }}
                    className="flex-1 min-h-[46px] rounded-xl border border-slate-200 text-slate-700 font-semibold text-sm"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmSaveModal(true)}
                    className="flex-1 min-h-[46px] rounded-xl bg-[#2478D4] text-white font-semibold text-sm hover:bg-[#1D65B5]"
                  >
                    Revisar y guardar
                  </button>
                </div>
              ) : (
                <div className="rounded-2xl bg-[#EAF3FF] p-4 space-y-3">
                  <p className="text-xs font-semibold text-[#17365C]">
                    ¿Confirmas estos cambios en la fórmula? Las dosis ya registradas en el historial no se modificarán.
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmSaveModal(false)}
                      className="flex-1 min-h-[42px] rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700"
                    >
                      Volver
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleSaveMedication()}
                      className="flex-1 min-h-[42px] rounded-xl bg-[#24A56A] text-white text-xs font-bold"
                    >
                      {busy ? 'Guardando...' : 'Sí, confirmar cambios'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
