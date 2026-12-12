import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowRight,
  HeartHandshake,
  LogIn,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import {
  authFetch,
  logOut,
  registerWithEmail,
  signInWithEmail,
  signInWithGoogle,
} from '../lib/firebase.ts';
import type { FamilySnapshot } from '../types/app.ts';
import { BrandMark } from './BrandMark.tsx';
import { PWAInstallButton } from './PWAInstallButton.tsx';

interface AuthOnboardingProps {
  firebaseUser: User | null;
  initialInviteCode: string;
  onFamilyReady: (snapshot: FamilySnapshot) => void;
}

export const AuthOnboarding: React.FC<AuthOnboardingProps> = ({
  firebaseUser,
  initialInviteCode,
  onFamilyReady,
}) => {
  const [authTab, setAuthTab] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  const [setupMode, setSetupMode] = useState<'create' | 'join'>(
    initialInviteCode ? 'join' : 'create',
  );
  const [role, setRole] = useState<'papa' | 'mama'>('mama');
  const [displayName, setDisplayName] = useState(
    firebaseUser?.displayName || 'Mamá',
  );
  const [childName, setChildName] = useState('Cristopher');
  const [inviteCode, setInviteCode] = useState(initialInviteCode);
  const [setupError, setSetupError] = useState<string | null>(null);
  const [setupBusy, setSetupBusy] = useState(false);

  useEffect(() => {
    if (firebaseUser?.displayName) {
      setDisplayName(firebaseUser.displayName);
    }
  }, [firebaseUser]);

  useEffect(() => {
    if (initialInviteCode) {
      setInviteCode(initialInviteCode);
      setSetupMode('join');
    }
  }, [initialInviteCode]);

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setAuthBusy(true);
    try {
      await signInWithGoogle();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error al iniciar sesión';
      if (msg.includes('popup-closed-by-user')) {
        setAuthError('Cerraste la ventana de acceso antes de terminar.');
      } else {
        setAuthError('No pudimos conectar con Google. Intenta de nuevo.');
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (!email.trim() || password.length < 6) {
      setAuthError('Ingresa tu correo y una contraseña de al menos 6 caracteres.');
      return;
    }
    setAuthBusy(true);
    try {
      if (authTab === 'login') {
        await signInWithEmail(email, password);
      } else {
        await registerWithEmail(email, password, fullName || 'Cuidador');
      }
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code: string }).code)
          : '';
      if (code === 'auth/operation-not-allowed') {
        setAuthError(
          'El acceso con correo/contraseña aún no está habilitado en Firebase Console. Usa "Continuar con Google" para ingresar al instante.',
        );
      } else if (
        code === 'auth/invalid-credential' ||
        code === 'auth/wrong-password' ||
        code === 'auth/user-not-found'
      ) {
        setAuthError('Correo o contraseña incorrectos.');
      } else if (code === 'auth/email-already-in-use') {
        setAuthError('Ese correo ya tiene cuenta. Cambia a "Iniciar sesión".');
      } else {
        setAuthError('No se pudo autenticar. Verifica tus datos o usa Google.');
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleCreateFamily = async (e: React.FormEvent) => {
    e.preventDefault();
    setSetupError(null);
    setSetupBusy(true);
    try {
      const res = await authFetch('/api/family/create', {
        method: 'POST',
        body: JSON.stringify({
          role,
          displayName: displayName.trim() || (role === 'papa' ? 'Papá' : 'Mamá'),
          childName: childName.trim() || 'Cristopher',
          timezone: 'America/Bogota',
        }),
      });
      const data = (await res.json()) as FamilySnapshot & { error?: string };
      if (!res.ok) {
        setSetupError(data.error || 'No se pudo crear el espacio familiar.');
        return;
      }
      onFamilyReady(data);
    } catch {
      setSetupError('Error de red al crear el espacio familiar.');
    } finally {
      setSetupBusy(false);
    }
  };

  const handleJoinFamily = async (e: React.FormEvent) => {
    e.preventDefault();
    setSetupError(null);
    if (!inviteCode.trim()) {
      setSetupError('Ingresa el código de invitación compartido por el otro cuidador.');
      return;
    }
    setSetupBusy(true);
    try {
      const res = await authFetch('/api/family/join', {
        method: 'POST',
        body: JSON.stringify({
          inviteCode: inviteCode.trim().toUpperCase(),
          role,
          displayName: displayName.trim() || (role === 'papa' ? 'Papá' : 'Mamá'),
        }),
      });
      const data = (await res.json()) as FamilySnapshot & { error?: string };
      if (!res.ok) {
        setSetupError(data.error || 'Código inválido o expirado.');
        return;
      }
      onFamilyReady(data);
    } catch {
      setSetupError('Error de red al unirse al espacio familiar.');
    } finally {
      setSetupBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F9FC] flex flex-col justify-center px-4 py-8">
      <div className="mx-auto w-full max-w-md space-y-6">
        <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-sm border border-slate-200/80">
          <div className="flex flex-col items-center text-center">
            <BrandMark variant="full" className="h-36 w-auto" />
            <p className="mt-3 text-sm text-slate-600 leading-relaxed max-w-xs">
              Organiza medicamentos, curaciones y fotos de Cristopher en tiempo real entre papá y mamá.
            </p>
          </div>

          {!firebaseUser ? (
            <div className="mt-6 space-y-5">
              <button
                type="button"
                disabled={authBusy}
                onClick={() => void handleGoogleSignIn()}
                className="w-full min-h-[48px] flex items-center justify-center gap-3 rounded-2xl bg-[#2478D4] text-white font-semibold text-base shadow-sm hover:bg-[#1D65B5] active:scale-[0.99] transition disabled:opacity-60"
              >
                <LogIn className="h-5 w-5" />
                <span>Continuar con Google</span>
              </button>

              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-slate-200" />
                <span className="mx-3 text-xs text-slate-400">o con correo</span>
                <div className="flex-grow border-t border-slate-200" />
              </div>

              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('login');
                    setAuthError(null);
                  }}
                  className={`min-h-[40px] rounded-lg text-sm font-semibold transition ${
                    authTab === 'login'
                      ? 'bg-white text-[#17365C] shadow-xs'
                      : 'text-slate-600 hover:text-[#17365C]'
                  }`}
                >
                  Iniciar sesión
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('register');
                    setAuthError(null);
                  }}
                  className={`min-h-[40px] rounded-lg text-sm font-semibold transition ${
                    authTab === 'register'
                      ? 'bg-white text-[#17365C] shadow-xs'
                      : 'text-slate-600 hover:text-[#17365C]'
                  }`}
                >
                  Crear cuenta
                </button>
              </div>

              <form onSubmit={handleEmailAuth} className="space-y-3.5">
                {authTab === 'register' && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Tu nombre (ej. Papá Carlos / Mamá Laura)
                    </label>
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Nombre del cuidador"
                      className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3.5 text-sm focus:border-[#2478D4] focus:outline-none"
                    />
                  </div>
                )}
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Correo electrónico
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="tu@correo.com"
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3.5 text-sm focus:border-[#2478D4] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Contraseña
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Mínimo 6 caracteres"
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3.5 text-sm focus:border-[#2478D4] focus:outline-none"
                  />
                </div>

                {authError && (
                  <p className="rounded-xl bg-[#E45858]/10 border border-[#E45858]/30 px-3.5 py-2.5 text-xs font-medium text-[#b93838]">
                    {authError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={authBusy}
                  className="w-full min-h-[46px] rounded-xl bg-[#17365C] text-white font-semibold text-sm hover:bg-[#102642] transition disabled:opacity-60"
                >
                  {authBusy
                    ? 'Ingresando...'
                    : authTab === 'login'
                      ? 'Entrar con correo'
                      : 'Registrar cuenta'}
                </button>
              </form>
            </div>
          ) : (
            <div className="mt-6 space-y-5">
              <div className="rounded-2xl bg-[#EAF3FF] px-4 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[#17365C]/70">Sesión iniciada</p>
                  <p className="text-sm font-semibold text-[#17365C] truncate">
                    {firebaseUser.email}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void logOut()}
                  className="text-xs font-semibold text-[#2478D4] hover:underline shrink-0 min-h-[36px] px-2"
                >
                  Cambiar cuenta
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setSetupMode('create');
                    setSetupError(null);
                  }}
                  className={`min-h-[42px] rounded-lg text-xs font-semibold transition flex items-center justify-center gap-1.5 ${
                    setupMode === 'create'
                      ? 'bg-white text-[#17365C] shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  <HeartHandshake className="h-4 w-4" />
                  <span>Crear espacio</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSetupMode('join');
                    setSetupError(null);
                  }}
                  className={`min-h-[42px] rounded-lg text-xs font-semibold transition flex items-center justify-center gap-1.5 ${
                    setupMode === 'join'
                      ? 'bg-white text-[#17365C] shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  <UserPlus className="h-4 w-4" />
                  <span>Tengo invitación</span>
                </button>
              </div>

              <form
                onSubmit={setupMode === 'create' ? handleCreateFamily : handleJoinFamily}
                className="space-y-4"
              >
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                    ¿Quién está usando este teléfono?
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setRole('mama');
                        if (!displayName || displayName === 'Papá') setDisplayName('Mamá');
                      }}
                      className={`min-h-[44px] rounded-xl border text-sm font-semibold transition ${
                        role === 'mama'
                          ? 'border-[#2478D4] bg-[#EAF3FF] text-[#17365C]'
                          : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      Mamá
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRole('papa');
                        if (!displayName || displayName === 'Mamá') setDisplayName('Papá');
                      }}
                      className={`min-h-[44px] rounded-xl border text-sm font-semibold transition ${
                        role === 'papa'
                          ? 'border-[#2478D4] bg-[#EAF3FF] text-[#17365C]'
                          : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      Papá
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Nombre visible en el historial
                  </label>
                  <input
                    type="text"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Ej. Mamá Ana o Papá Luis"
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3.5 text-sm focus:border-[#2478D4] focus:outline-none"
                  />
                </div>

                {setupMode === 'create' ? (
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Nombre del niño
                    </label>
                    <input
                      type="text"
                      required
                      value={childName}
                      onChange={(e) => setChildName(e.target.value)}
                      placeholder="Cristopher"
                      className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3.5 text-sm focus:border-[#2478D4] focus:outline-none"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Código de invitación familiar
                    </label>
                    <input
                      type="text"
                      required
                      value={inviteCode}
                      onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                      placeholder="Ej. A1B2C3D4"
                      className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3.5 text-sm font-mono uppercase tracking-wider focus:border-[#2478D4] focus:outline-none"
                    />
                  </div>
                )}

                {setupError && (
                  <p className="rounded-xl bg-[#E45858]/10 border border-[#E45858]/30 px-3.5 py-2.5 text-xs font-medium text-[#b93838]">
                    {setupError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={setupBusy}
                  className="w-full min-h-[48px] flex items-center justify-center gap-2 rounded-2xl bg-[#2478D4] text-white font-semibold text-sm shadow-sm hover:bg-[#1D65B5] transition disabled:opacity-60"
                >
                  <span>
                    {setupBusy
                      ? 'Configurando...'
                      : setupMode === 'create'
                        ? 'Comenzar cuidado de Cris'
                        : 'Unirme al cuidado de Cris'}
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            </div>
          )}

          <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <ShieldCheck className="h-4 w-4 text-[#24A56A] shrink-0" />
              <span>Espacio privado solo para cuidadores autorizados</span>
            </div>
          </div>
        </div>

        <PWAInstallButton />
      </div>
    </div>
  );
};
