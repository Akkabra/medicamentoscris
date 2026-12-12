import React, { useState } from 'react';
import { Download, Share, PlusSquare, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={`inline-flex items-center justify-center gap-2 rounded-xl bg-[#2478D4] text-white font-semibold shadow-sm hover:bg-[#1D65B5] active:scale-[0.98] transition whitespace-nowrap shrink-0 min-h-[44px] ${
          compact ? 'px-3 py-2 text-xs' : 'w-full px-4 py-3 text-sm'
        }`}
      >
        <Download className="h-4 w-4 shrink-0" />
        <span>Instalar app</span>
      </button>
    );
  }

  if (isIOS || !compact) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowGuide(true)}
          className={`inline-flex items-center justify-center gap-2 rounded-xl border border-[#2478D4]/30 bg-[#EAF3FF] text-[#17365C] font-semibold hover:bg-[#dcebff] active:scale-[0.98] transition whitespace-nowrap shrink-0 min-h-[44px] ${
            compact ? 'px-3 py-2 text-xs' : 'w-full px-4 py-3 text-sm'
          }`}
        >
          <Download className="h-4 w-4 shrink-0 text-[#2478D4]" />
          <span>{isIOS ? 'Instalar en iPhone' : 'Cómo instalar'}</span>
        </button>

        {showGuide && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#17365C]/40 backdrop-blur-xs p-4">
            <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-xl border border-slate-200">
              <div className="flex items-start justify-between gap-4">
                <h3 className="text-lg font-bold text-[#17365C]">
                  Instalar en tu teléfono
                </h3>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
                  aria-label="Cerrar guía"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="mt-4 space-y-4 text-sm text-[#243247]">
                <div className="rounded-2xl bg-[#F7F9FC] p-4 border border-slate-200/80">
                  <p className="font-semibold text-[#17365C]">En iPhone / iPad (Safari)</p>
                  <ol className="mt-2 space-y-1.5 text-slate-600 list-decimal list-inside">
                    <li className="flex items-center gap-1.5">
                      <span>1. Toca el botón</span>
                      <Share className="h-4 w-4 text-[#2478D4] inline shrink-0" />
                      <strong>Compartir</strong> en la barra inferior.
                    </li>
                    <li className="flex items-center gap-1.5">
                      <span>2. Elige</span>
                      <PlusSquare className="h-4 w-4 text-[#2478D4] inline shrink-0" />
                      <strong>Agregar a pantalla de inicio</strong>.
                    </li>
                    <li>3. Abre la app desde tu pantalla de inicio para activar alertas.</li>
                  </ol>
                </div>

                <div className="rounded-2xl bg-[#F7F9FC] p-4 border border-slate-200/80">
                  <p className="font-semibold text-[#17365C]">En Android (Chrome)</p>
                  <ol className="mt-2 space-y-1.5 text-slate-600 list-decimal list-inside">
                    <li>Toca el menú de tres puntos arriba a la derecha.</li>
                    <li>Selecciona <strong>Instalar aplicación</strong> o <strong>Agregar a pantalla principal</strong>.</li>
                  </ol>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="mt-5 w-full min-h-[44px] rounded-xl bg-[#2478D4] text-white font-semibold text-sm hover:bg-[#1D65B5] transition"
              >
                Entendido
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
