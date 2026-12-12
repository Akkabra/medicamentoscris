import React, { useMemo, useState } from 'react';
import {
  Camera,
  FilePlus2,
  Pill,
  Settings,
  Stethoscope,
  X,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { formatDateTimeInTz, getDatePartsInTimeZone } from '../lib/time-client.ts';
import type { AuditLog, FamilySnapshot } from '../types/app.ts';

interface HistoryTabProps {
  snapshot: FamilySnapshot;
  onSnapshotUpdate: (snapshot: FamilySnapshot) => void;
}

type CategoryFilter = 'all' | 'medications' | 'care' | 'photos' | 'config';

export const HistoryTab: React.FC<HistoryTabProps> = ({
  snapshot,
  onSnapshotUpdate,
}) => {
  const tz = snapshot.familyGroup.timezone || 'America/Bogota';
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [caregiverFilter, setCaregiverFilter] = useState<string>('all');
  const [dateFilter, setDateFilter] = useState<string>('');

  const [annotatingItem, setAnnotatingItem] = useState<AuditLog | null>(null);
  const [annotationText, setAnnotationText] = useState('');
  const [busy, setBusy] = useState(false);

  const filtered = useMemo(() => {
    return snapshot.history.filter((entry) => {
      if (category === 'medications') {
        if (!['dose_administered', 'dose_late', 'dose_omitted', 'medication_created', 'medication_updated'].includes(entry.action)) {
          return false;
        }
      } else if (category === 'care') {
        if (!['care_completed', 'care_config_updated'].includes(entry.action)) {
          return false;
        }
      } else if (category === 'photos') {
        if (entry.action !== 'photo_uploaded') return false;
      } else if (category === 'config') {
        if (!['settings_updated', 'family_created', 'caregiver_joined', 'annotation_added'].includes(entry.action)) {
          return false;
        }
      }

      if (caregiverFilter !== 'all' && entry.actorLabel !== caregiverFilter) {
        return false;
      }

      if (dateFilter) {
        const entryDateStr = getDatePartsInTimeZone(new Date(entry.createdAt), tz).dateStr;
        if (entryDateStr !== dateFilter) return false;
      }

      return true;
    });
  }, [snapshot.history, category, caregiverFilter, dateFilter, tz]);

  const handleSaveAnnotation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!annotatingItem || !annotationText.trim()) return;
    setBusy(true);
    try {
      const res = await authFetch('/api/history/annotate', {
        method: 'POST',
        body: JSON.stringify({
          parentAuditId: annotatingItem.id,
          note: annotationText.trim(),
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as FamilySnapshot;
        onSnapshotUpdate(data);
        setAnnotatingItem(null);
        setAnnotationText('');
      }
    } finally {
      setBusy(false);
    }
  };

  const renderIcon = (action: string) => {
    if (action.startsWith('dose_') || action.startsWith('medication_')) {
      return <Pill className="h-4 w-4 text-[#2478D4]" />;
    }
    if (action.startsWith('care_')) {
      return <Stethoscope className="h-4 w-4 text-[#24A56A]" />;
    }
    if (action === 'photo_uploaded') {
      return <Camera className="h-4 w-4 text-[#2478D4]" />;
    }
    return <Settings className="h-4 w-4 text-slate-500" />;
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-[#17365C]">Historial</h2>
        <p className="text-xs text-slate-500">
          Registro cronológico inalterable con trazabilidad completa
        </p>
      </div>

      {/* Filters */}
      <div className="space-y-3 rounded-3xl bg-white p-4 border border-slate-200/80">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {(
            [
              ['all', 'Todos'],
              ['medications', 'Medicamentos'],
              ['care', 'Curaciones'],
              ['photos', 'Fotos'],
              ['config', 'Ajustes'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setCategory(key)}
              className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition ${
                category === key
                  ? 'bg-[#2478D4] text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <select
            value={caregiverFilter}
            onChange={(e) => setCaregiverFilter(e.target.value)}
            className="min-h-[40px] rounded-xl border border-slate-200 px-3 text-xs bg-white"
          >
            <option value="all">Todos los cuidadores</option>
            {snapshot.members.map((m) => (
              <option key={m.id} value={m.displayName}>
                {m.displayName}
              </option>
            ))}
          </select>

          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="min-h-[40px] rounded-xl border border-slate-200 px-3 text-xs bg-white"
          />
        </div>
      </div>

      {/* History List */}
      <div className="rounded-3xl bg-white border border-slate-200/80 divide-y divide-slate-100">
        {filtered.length === 0 ? (
          <p className="p-8 text-center text-xs text-slate-500">
            No hay registros que coincidan con los filtros seleccionados.
          </p>
        ) : (
          filtered.map((item) => (
            <div key={item.id} className="p-4 flex items-start gap-3">
              <div className="h-9 w-9 rounded-xl bg-[#F7F9FC] flex items-center justify-center shrink-0 mt-0.5">
                {renderIcon(item.action)}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm text-[#243247] leading-snug">{item.description}</p>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span className="font-semibold text-[#17365C]">{item.actorLabel}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    {formatDateTimeInTz(item.createdAt, tz)}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-[11px] text-slate-400">#{item.id}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAnnotatingItem(item);
                  setAnnotationText('');
                }}
                title="Agregar anotación o aclaración"
                className="min-h-[40px] min-w-[40px] rounded-xl text-slate-400 hover:text-[#2478D4] hover:bg-[#EAF3FF] flex items-center justify-center shrink-0"
              >
                <FilePlus2 className="h-4 w-4" />
              </button>
            </div>
          ))
        )}
      </div>

      {/* Non-destructive annotation modal */}
      {annotatingItem && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#17365C]/45 backdrop-blur-xs p-0 sm:p-4">
          <form
            onSubmit={handleSaveAnnotation}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white p-6 shadow-2xl border border-slate-200"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#17365C]">
                Agregar anotación médica
              </h3>
              <button
                type="button"
                onClick={() => setAnnotatingItem(null)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mt-2 text-xs text-slate-500 bg-[#F7F9FC] p-3 rounded-xl">
              Sobre registro #{annotatingItem.id}: {annotatingItem.description}
            </p>
            <textarea
              rows={3}
              required
              value={annotationText}
              onChange={(e) => setAnnotationText(e.target.value)}
              placeholder="Ej. Aclaración: la dosis se administró con jeringa dosificadora."
              className="mt-3 w-full rounded-xl border border-slate-200 p-3 text-sm"
            />
            <div className="mt-4 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setAnnotatingItem(null)}
                className="min-h-[44px] rounded-xl border border-slate-200 text-sm font-semibold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={busy}
                className="min-h-[44px] rounded-xl bg-[#2478D4] text-white text-sm font-bold"
              >
                {busy ? 'Guardando...' : 'Guardar anotación'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
