import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Columns2,
  ImagePlus,
  Lock,
  Maximize2,
  X,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { compressImageFile } from '../lib/image-utils.ts';
import { formatDateTimeInTz } from '../lib/time-client.ts';
import type { FamilySnapshot, WoundPhoto } from '../types/app.ts';

interface PhotosTabProps {
  snapshot: FamilySnapshot;
  isOnline: boolean;
  onSnapshotUpdate: (snapshot: FamilySnapshot) => void;
}

export const PhotosTab: React.FC<PhotosTabProps> = ({
  snapshot,
  isOnline,
  onSnapshotUpdate,
}) => {
  const tz = snapshot.familyGroup.timezone || 'America/Bogota';
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [showLiveCamera, setShowLiveCamera] = useState(false);
  const [compareMode, setCompareMode] = useState(false);
  const [zoomPhoto, setZoomPhoto] = useState<WoundPhoto | null>(null);

  const [selectedCareLogId, setSelectedCareLogId] = useState<string>('');
  const [notes, setNotes] = useState('');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [base64, setBase64] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState<string>('image/jpeg');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [leftPhotoId, setLeftPhotoId] = useState<number | null>(null);
  const [rightPhotoId, setRightPhotoId] = useState<number | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const cleaningNumberByLogId = new Map<number, number>();
  for (const c of snapshot.careLogs) {
    cleaningNumberByLogId.set(c.id, c.cleaningNumber);
  }

  useEffect(() => {
    if (snapshot.photos.length >= 2) {
      setLeftPhotoId((prev) => prev ?? snapshot.photos[snapshot.photos.length - 1].id);
      setRightPhotoId((prev) => prev ?? snapshot.photos[0].id);
    }
  }, [snapshot.photos]);

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setShowLiveCamera(false);
  };

  const openLiveCamera = async () => {
    setErrorMsg(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setErrorMsg('Tu navegador no permite cámara directa aquí; usa el botón "Tomar foto".');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      setShowLiveCamera(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      }, 60);
    } catch {
      setErrorMsg('No se pudo abrir la cámara. Verifica permisos o selecciona desde galería.');
    }
  };

  const captureFromLiveCamera = () => {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement('canvas');
    const maxW = 1400;
    const scale = video.videoWidth > maxW ? maxW / video.videoWidth : 1;
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    setPreviewUrl(dataUrl);
    setBase64(dataUrl.replace(/^data:image\/jpeg;base64,/, ''));
    setMimeType('image/jpeg');
    stopCamera();
    setShowUploadModal(true);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    try {
      const compressed = await compressImageFile(file);
      setPreviewUrl(compressed.previewUrl);
      setBase64(compressed.base64);
      setMimeType(compressed.mimeType);
      setShowUploadModal(true);
    } catch {
      setErrorMsg('No se pudo leer la fotografía.');
    }
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!base64) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await authFetch('/api/photos', {
        method: 'POST',
        body: JSON.stringify({
          careLogId: selectedCareLogId ? Number(selectedCareLogId) : null,
          mimeType,
          imageBase64: base64,
          capturedAt: new Date().toISOString(),
          notes: notes.trim(),
        }),
      });
      const data = (await res.json()) as FamilySnapshot & { error?: string };
      if (!res.ok) {
        setErrorMsg(data.error || 'No se pudo subir la fotografía.');
        return;
      }
      onSnapshotUpdate(data);
      setShowUploadModal(false);
      setPreviewUrl(null);
      setBase64(null);
      setNotes('');
      setSelectedCareLogId('');
    } catch {
      setErrorMsg('Se requiere conexión a internet para guardar la fotografía de forma segura.');
    } finally {
      setBusy(false);
    }
  };

  const leftPhoto = snapshot.photos.find((p) => p.id === leftPhotoId) ?? null;
  const rightPhoto = snapshot.photos.find((p) => p.id === rightPhotoId) ?? null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#17365C]">Evolución de Cris</h2>
          <p className="text-xs text-slate-500 inline-flex items-center gap-1">
            <Lock className="h-3.5 w-3.5 text-[#24A56A]" />
            <span>Archivo fotográfico privado y cronológico</span>
          </p>
        </div>

        <div className="flex items-center gap-2">
          {snapshot.photos.length >= 2 && (
            <button
              type="button"
              onClick={() => setCompareMode((v) => !v)}
              className={`min-h-[44px] px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition ${
                compareMode
                  ? 'border-[#2478D4] bg-[#EAF3FF] text-[#17365C]'
                  : 'border-slate-200 bg-white text-[#17365C]'
              }`}
            >
              <Columns2 className="h-4 w-4 text-[#2478D4]" />
              <span>Comparar</span>
            </button>
          )}
        </div>
      </div>

      {/* Capture Actions */}
      <section className="rounded-3xl bg-white p-4 sm:p-5 border border-slate-200/80 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <label className="min-h-[48px] rounded-2xl bg-[#2478D4] text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer hover:bg-[#1D65B5] transition">
          <Camera className="h-4 w-4" />
          <span>Tomar foto</span>
          <input
            type="file"
            accept="image/*"
            capture="environment"
            disabled={!isOnline}
            onChange={(e) => void handleFileChange(e)}
            className="hidden"
          />
        </label>

        <button
          type="button"
          disabled={!isOnline}
          onClick={() => void openLiveCamera()}
          className="min-h-[48px] rounded-2xl bg-[#EAF3FF] text-[#17365C] font-semibold text-sm flex items-center justify-center gap-2 hover:bg-[#dbeaff] transition disabled:opacity-50"
        >
          <Camera className="h-4 w-4 text-[#2478D4]" />
          <span>Cámara en pantalla</span>
        </button>

        <label className="min-h-[48px] rounded-2xl border border-slate-200 bg-white text-[#17365C] font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer hover:bg-slate-50 transition">
          <ImagePlus className="h-4 w-4 text-slate-600" />
          <span>Elegir de galería</span>
          <input
            type="file"
            accept="image/*"
            disabled={!isOnline}
            onChange={(e) => void handleFileChange(e)}
            className="hidden"
          />
        </label>
      </section>

      {errorMsg && (
        <p className="rounded-2xl bg-[#E45858]/10 border border-[#E45858]/30 px-4 py-3 text-xs font-medium text-[#b93838]">
          {errorMsg}
        </p>
      )}

      {/* Chronological Side-by-Side Comparison View */}
      {compareMode && snapshot.photos.length >= 2 && (
        <section className="rounded-3xl bg-white p-5 border border-[#2478D4]/30 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-[#17365C]">
              Comparación cronológica
            </h3>
            <button
              type="button"
              onClick={() => setCompareMode(false)}
              className="text-xs font-semibold text-slate-500 hover:text-slate-800"
            >
              Cerrar vista
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-500">
                Fotografía anterior
              </label>
              <select
                value={leftPhotoId ?? ''}
                onChange={(e) => setLeftPhotoId(Number(e.target.value))}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 px-3 text-xs bg-white"
              >
                {snapshot.photos.map((p) => (
                  <option key={p.id} value={p.id}>
                    {formatDateTimeInTz(p.capturedAt, tz)} · {p.uploadedByLabel}
                  </option>
                ))}
              </select>
              {leftPhoto && (
                <button
                  type="button"
                  onClick={() => setZoomPhoto(leftPhoto)}
                  className="block w-full rounded-2xl overflow-hidden border border-slate-200"
                >
                  <img
                    src={leftPhoto.signedUrl}
                    alt="Registro anterior"
                    referrerPolicy="no-referrer"
                    className="w-full h-56 object-cover"
                  />
                </button>
              )}
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-500">
                Fotografía reciente
              </label>
              <select
                value={rightPhotoId ?? ''}
                onChange={(e) => setRightPhotoId(Number(e.target.value))}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 px-3 text-xs bg-white"
              >
                {snapshot.photos.map((p) => (
                  <option key={p.id} value={p.id}>
                    {formatDateTimeInTz(p.capturedAt, tz)} · {p.uploadedByLabel}
                  </option>
                ))}
              </select>
              {rightPhoto && (
                <button
                  type="button"
                  onClick={() => setZoomPhoto(rightPhoto)}
                  className="block w-full rounded-2xl overflow-hidden border border-slate-200"
                >
                  <img
                    src={rightPhoto.signedUrl}
                    alt="Registro reciente"
                    referrerPolicy="no-referrer"
                    className="w-full h-56 object-cover"
                  />
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Chronological Timeline */}
      {snapshot.photos.length === 0 ? (
        <div className="rounded-3xl bg-white p-8 text-center border border-slate-200/80">
          <Camera className="h-9 w-9 text-[#2478D4] mx-auto" />
          <p className="mt-3 text-sm font-bold text-[#17365C]">
            Aún no hay fotografías registradas
          </p>
          <p className="mt-1 text-xs text-slate-500 max-w-xs mx-auto">
            Toma o selecciona una imagen para llevar una línea de tiempo privada del cuidado de la herida.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {snapshot.photos.map((photo) => {
            const cleaningNum = photo.careLogId
              ? cleaningNumberByLogId.get(photo.careLogId)
              : undefined;

            return (
              <article
                key={photo.id}
                className="rounded-3xl bg-white overflow-hidden border border-slate-200/80 flex flex-col"
              >
                <div className="relative group bg-slate-100">
                  <img
                    src={photo.signedUrl}
                    alt={`Fotografía registrada por ${photo.uploadedByLabel}`}
                    referrerPolicy="no-referrer"
                    className="w-full h-56 object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => setZoomPhoto(photo)}
                    className="absolute bottom-3 right-3 min-h-[40px] min-w-[40px] rounded-xl bg-black/60 text-white flex items-center justify-center hover:bg-black/75 transition"
                    aria-label="Ampliar fotografía"
                  >
                    <Maximize2 className="h-4 w-4" />
                  </button>
                </div>

                <div className="p-4 space-y-2 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                    <span className="font-bold text-[#17365C]">
                      {cleaningNum ? `Limpieza #${cleaningNum}` : 'Registro fotográfico'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{photo.uploadedByLabel}</span>
                  </div>

                  <p className="text-xs font-mono text-slate-500 tabular-nums">
                    {formatDateTimeInTz(photo.capturedAt, tz)}
                  </p>

                  {photo.notes && (
                    <p className="text-sm text-[#243247] leading-snug pt-1">
                      {photo.notes}
                    </p>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Live Camera Modal */}
      {showLiveCamera && (
        <div className="fixed inset-0 z-50 bg-black flex flex-col justify-between p-4">
          <div className="flex items-center justify-between text-white">
            <span className="text-sm font-semibold">Cámara privada · Cris Control</span>
            <button
              type="button"
              onClick={stopCamera}
              className="min-h-[44px] min-w-[44px] rounded-full bg-white/15 flex items-center justify-center"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="w-full max-h-[70vh] rounded-2xl object-contain mx-auto"
          />
          <button
            type="button"
            onClick={captureFromLiveCamera}
            className="mx-auto min-h-[56px] px-8 rounded-full bg-[#2478D4] text-white font-bold text-sm shadow-lg"
          >
            Capturar fotografía
          </button>
        </div>
      )}

      {/* Upload Confirmation Modal */}
      {showUploadModal && previewUrl && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#17365C]/45 backdrop-blur-xs p-0 sm:p-4">
          <form
            onSubmit={handleUploadSubmit}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white p-6 shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#17365C]">Guardar fotografía</h3>
              <button
                type="button"
                onClick={() => setShowUploadModal(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <img
                src={previewUrl}
                alt="Vista previa"
                className="w-full h-52 object-cover rounded-2xl border border-slate-200"
              />

              {snapshot.careLogs.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Asociar con registro de limpieza
                  </label>
                  <select
                    value={selectedCareLogId}
                    onChange={(e) => setSelectedCareLogId(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3 text-sm bg-white"
                  >
                    <option value="">Registro independiente</option>
                    {snapshot.careLogs.map((c) => (
                      <option key={c.id} value={c.id}>
                        Limpieza #{c.cleaningNumber} · {formatDateTimeInTz(c.completedAt, tz)}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Observaciones (opcional)
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ej. Foto tomada después del cambio de vendaje."
                  className="w-full rounded-xl border border-slate-200 p-3 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setShowUploadModal(false)}
                  className="min-h-[48px] rounded-2xl border border-slate-200 font-semibold text-sm"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[48px] rounded-2xl bg-[#2478D4] text-white font-bold text-sm"
                >
                  {busy ? 'Subiendo...' : 'Guardar privada'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Fullscreen Zoom Lightbox */}
      {zoomPhoto && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex flex-col justify-between p-4"
          onClick={() => setZoomPhoto(null)}
        >
          <div className="flex items-center justify-between text-white">
            <div className="text-xs">
              <p className="font-bold">{zoomPhoto.uploadedByLabel}</p>
              <p className="text-white/70">
                {formatDateTimeInTz(zoomPhoto.capturedAt, tz)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setZoomPhoto(null)}
              className="min-h-[44px] min-w-[44px] rounded-full bg-white/15 flex items-center justify-center"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <img
            src={zoomPhoto.signedUrl}
            alt="Fotografía ampliada"
            referrerPolicy="no-referrer"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[75vh] max-w-full mx-auto object-contain rounded-xl"
          />

          <p className="text-center text-sm text-white/90 pb-2">
            {zoomPhoto.notes || 'Sin observaciones adicionales'}
          </p>
        </div>
      )}
    </div>
  );
};
