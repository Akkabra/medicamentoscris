import React, { useState } from 'react';
import { Check, Clock, AlertCircle, X, Ban } from 'lucide-react';
import type { DoseSlotItem } from '../types/app.ts';
import { formatClockTime, getDatePartsInTimeZone } from '../lib/time-client.ts';

interface DoseConfirmModalProps {
  slot: DoseSlotItem | null;
  caregiverLabel: string;
  timeZone: string;
  submitting: boolean;
  onConfirm: (params: {
    status: 'administered' | 'late' | 'omitted';
    administeredAt: string;
    notes: string;
  }) => Promise<void>;
  onClose: () => void;
}

export const DoseConfirmModal: React.FC<DoseConfirmModalProps> = ({
  slot,
  caregiverLabel,
  timeZone,
  submitting,
  onConfirm,
  onClose,
}) => {
  const nowParts = getDatePartsInTimeZone(new Date(), timeZone);
  const [mode, setMode] = useState<'administered' | 'late' | 'omitted'>('administered');
  const [customTime, setCustomTime] = useState(nowParts.timeStr);
  const [notes, setNotes] = useState('');

  if (!slot) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    let administeredAtIso = new Date().toISOString();
    if (mode === 'late' && /^\d{2}:\d{2}$/.test(customTime)) {
      const [hh, mm] = customTime.split(':').map(Number);
      const localDate = new Date();
      localDate.setHours(hh, mm, 0, 0);
      administeredAtIso = localDate.toISOString();
    }
    await onConfirm({
      status: mode,
      administeredAt: administeredAtIso,
      notes: notes.trim(),
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#17365C]/45 backdrop-blur-xs p-0 sm:p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white p-6 shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto"
      >
        <div className="w-10 h-1.5 bg-slate-200 rounded-full mx-auto mb-4 sm:hidden" />

        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-[#2478D4]">Confirmar registro</p>
            <h3 className="text-xl font-bold text-[#17365C] mt-0.5">
              {slot.medication.name}
            </h3>
            <p className="text-sm text-slate-500">{slot.medication.presentation}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100"
            aria-label="Cerrar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 rounded-2xl bg-[#EAF3FF]/70 p-4 space-y-2.5 text-sm">
          <div className="flex items-center justify-between">
            <span className="text-slate-600">Dosis correspondiente</span>
            <span className="font-mono font-bold text-base text-[#17365C] tabular-nums">
              {slot.medication.dose} {slot.medication.unit}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-600">Hora programada</span>
            <span className="font-semibold text-[#17365C] tabular-nums">
              {formatClockTime(slot.scheduledTime)}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-600">Fecha actual</span>
            <span className="font-semibold text-[#17365C]">{nowParts.dateStr}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-600">Cuidador que registra</span>
            <span className="font-semibold text-[#2478D4]">{caregiverLabel}</span>
          </div>
        </div>

        <div className="mt-4">
          <label className="block text-xs font-semibold text-slate-600 mb-2">
            Tipo de registro
          </label>
          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-100">
            <button
              type="button"
              onClick={() => setMode('administered')}
              className={`min-h-[42px] rounded-lg px-2 text-xs font-semibold transition flex items-center justify-center gap-1 ${
                mode === 'administered'
                  ? 'bg-[#24A56A] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Check className="h-3.5 w-3.5 shrink-0" />
              <span>Ahora</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('late')}
              className={`min-h-[42px] rounded-lg px-2 text-xs font-semibold transition flex items-center justify-center gap-1 ${
                mode === 'late'
                  ? 'bg-[#F2A43A] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Clock className="h-3.5 w-3.5 shrink-0" />
              <span>Atrasada</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('omitted')}
              className={`min-h-[42px] rounded-lg px-2 text-xs font-semibold transition flex items-center justify-center gap-1 ${
                mode === 'omitted'
                  ? 'bg-[#E45858] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Ban className="h-3.5 w-3.5 shrink-0" />
              <span>Omitida</span>
            </button>
          </div>
        </div>

        {mode === 'late' && (
          <div className="mt-3">
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Hora real en que se administró
            </label>
            <input
              type="time"
              value={customTime}
              onChange={(e) => setCustomTime(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3.5 text-sm font-mono focus:border-[#2478D4] focus:outline-none"
            />
          </div>
        )}

        <div className="mt-3">
          <label className="block text-xs font-semibold text-slate-600 mb-1">
            Observaciones (opcional)
          </label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={
              mode === 'omitted'
                ? 'Motivo de la omisión (ej. dormido, indicación médica)'
                : 'Ej. La tomó completa sin problema'
            }
            className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3.5 text-sm focus:border-[#2478D4] focus:outline-none"
          />
        </div>

        {slot.medication.instructions && (
          <div className="mt-3 flex items-start gap-2 rounded-xl bg-amber-50 border border-amber-200/70 px-3 py-2.5 text-xs text-amber-900">
            <AlertCircle className="h-4 w-4 text-[#F2A43A] shrink-0 mt-0.5" />
            <span>{slot.medication.instructions}</span>
          </div>
        )}

        <div className="mt-5 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="min-h-[48px] rounded-2xl border border-slate-200 bg-white text-slate-700 font-semibold text-sm hover:bg-slate-50 transition"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={submitting}
            className={`min-h-[48px] rounded-2xl text-white font-semibold text-sm shadow-sm transition disabled:opacity-60 ${
              mode === 'omitted'
                ? 'bg-[#E45858] hover:bg-[#cf4848]'
                : mode === 'late'
                  ? 'bg-[#F2A43A] hover:bg-[#df922b]'
                  : 'bg-[#2478D4] hover:bg-[#1D65B5]'
            }`}
          >
            {submitting
              ? 'Guardando...'
              : mode === 'omitted'
                ? 'Confirmar omisión'
                : 'Confirmar administración'}
          </button>
        </div>
      </form>
    </div>
  );
};
