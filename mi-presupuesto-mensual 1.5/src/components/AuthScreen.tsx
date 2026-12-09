import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogIn,
  Mail,
  Moon,
  Sun,
  User,
  UserPlus,
  Wallet,
} from 'lucide-react';
import { FormEvent, useState } from 'react';
import { auth, googleProvider } from '../firebase';

interface AuthScreenProps {
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
}

type AuthMode = 'login' | 'register' | 'reset';

function mapAuthError(err: unknown): {
  message: string;
  needsEmailProviderGuide?: boolean;
} {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code)
      : '';

  switch (code) {
    case 'auth/operation-not-allowed':
      return {
        message:
          'El acceso con correo y contraseña aún no está activado en Firebase Console. Actívalo en Authentication > Sign-in method > Correo electrónico/contraseña, o entra rápido con Google.',
        needsEmailProviderGuide: true,
      };
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return {
        message:
          'Correo o contraseña incorrectos. Verifica tus datos o usa "¿Olvidaste tu contraseña?" para cambiarla.',
      };
    case 'auth/email-already-in-use':
      return {
        message:
          'Ya existe una cuenta registrada con este correo. Intenta iniciar sesión o restablecer tu contraseña.',
      };
    case 'auth/weak-password':
      return {
        message: 'La contraseña debe tener al menos 6 caracteres.',
      };
    case 'auth/invalid-email':
      return {
        message: 'Ingresa un correo electrónico válido.',
      };
    case 'auth/popup-closed-by-user':
      return {
        message: 'Cerraste la ventana de Google antes de completar el ingreso.',
      };
    case 'auth/popup-blocked':
      return {
        message:
          'El navegador bloqueó la ventana de Google. Permite las ventanas emergentes e intenta de nuevo.',
      };
    case 'auth/unauthorized-domain':
      return {
        message:
          'Este dominio aún no está autorizado en Firebase Authentication (Settings > Authorized domains).',
      };
    case 'auth/too-many-requests':
      return {
        message:
          'Demasiados intentos seguidos. Espera un momento antes de intentar de nuevo.',
      };
    case 'auth/network-request-failed':
      return {
        message:
          'Sin conexión a internet o problema de red al conectar con Firebase. Intenta nuevamente.',
      };
    case 'auth/account-exists-with-different-credential':
      return {
        message:
          'Ya existe una cuenta con ese correo usando otro método de acceso.',
      };
    case 'auth/user-disabled':
      return {
        message: 'Esta cuenta se encuentra deshabilitada.',
      };
    default:
      return {
        message:
          err instanceof Error
            ? err.message
            : 'No se pudo completar la autenticación. Intenta de nuevo.',
      };
  }
}

const PENDING_NAME_KEY = 'mi_presupuesto_pending_name';

export function consumePendingRegistrationName(): string | null {
  try {
    const val = sessionStorage.getItem(PENDING_NAME_KEY);
    if (val) {
      sessionStorage.removeItem(PENDING_NAME_KEY);
      return val.trim() || null;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

export function AuthScreen({ theme, onToggleTheme }: AuthScreenProps) {
  const [mode, setMode] = useState<AuthMode>('login');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [showProviderGuide, setShowProviderGuide] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setErrorMsg(null);
    setSuccessMsg(null);
    setShowProviderGuide(false);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setShowProviderGuide(false);

    const trimmedEmail = email.trim();
    const trimmedName = displayName.trim();

    if (mode === 'reset') {
      if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
        setErrorMsg('Ingresa un correo electrónico válido para enviar el enlace.');
        return;
      }
      setIsSubmitting(true);
      try {
        auth.languageCode = 'es';
        await sendPasswordResetEmail(auth, trimmedEmail);
        setSuccessMsg(
          `Si existe una cuenta asociada a ${trimmedEmail}, recibirás un correo con el enlace para cambiar tu contraseña. Revisa también tu carpeta de spam.`
        );
      } catch (err) {
        const mapped = mapAuthError(err);
        setErrorMsg(mapped.message);
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    if (mode === 'register' && trimmedName.length < 2) {
      setErrorMsg('Escribe tu nombre (mínimo 2 caracteres).');
      return;
    }
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setErrorMsg('Ingresa un correo electrónico válido.');
      return;
    }
    if (password.length < 6) {
      setErrorMsg('La contraseña debe tener al menos 6 caracteres.');
      return;
    }
    if (mode === 'register' && password !== confirmPassword) {
      setErrorMsg('Las contraseñas no coinciden. Verifica que sean iguales.');
      return;
    }

    setIsSubmitting(true);
    try {
      if (mode === 'register') {
        try {
          sessionStorage.setItem(PENDING_NAME_KEY, trimmedName);
        } catch {
          // ignore storage errors
        }
        const cred = await createUserWithEmailAndPassword(
          auth,
          trimmedEmail,
          password
        );
        await updateProfile(cred.user, { displayName: trimmedName });
      } else {
        await signInWithEmailAndPassword(auth, trimmedEmail, password);
      }
    } catch (err) {
      try {
        sessionStorage.removeItem(PENDING_NAME_KEY);
      } catch {
        // ignore
      }
      const mapped = mapAuthError(err);
      setErrorMsg(mapped.message);
      setShowProviderGuide(Boolean(mapped.needsEmailProviderGuide));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleLogin = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setShowProviderGuide(false);
    setIsSubmitting(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const mapped = mapAuthError(err);
      setErrorMsg(mapped.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 transition-colors dark:bg-[#070B10] dark:text-slate-100">
      <div className="mx-auto flex min-h-screen max-w-5xl flex-col justify-between px-4 py-6 sm:px-6">
        {/* Top Bar with Theme Switch */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 text-slate-950 shadow-sm">
              <Wallet className="h-5 w-5" aria-hidden="true" />
            </div>
            <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white">
              Mi Presupuesto Mensual
            </span>
          </div>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={
              theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'
            }
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-100 dark:border-white/[0.08] dark:bg-[#0E141D] dark:text-slate-200 dark:hover:bg-white/[0.08]"
          >
            {theme === 'dark' ? (
              <>
                <Moon className="h-4 w-4 text-amber-400" aria-hidden="true" />
                <span className="hidden sm:inline">Modo oscuro</span>
              </>
            ) : (
              <>
                <Sun className="h-4 w-4 text-amber-500" aria-hidden="true" />
                <span className="hidden sm:inline">Modo claro</span>
              </>
            )}
          </button>
        </div>

        {/* Auth Card */}
        <div className="mx-auto my-8 w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-white/[0.08] dark:bg-[#0E141D] sm:p-8">
          <div className="text-center">
            <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              {mode === 'login'
                ? 'Inicia sesión en tu cuenta'
                : mode === 'register'
                  ? 'Crea tu cuenta personal'
                  : 'Cambiar tu contraseña'}
            </h1>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
              {mode === 'login'
                ? 'Accede a tus propios gastos, ingresos e inversiones en COP.'
                : mode === 'register'
                  ? 'Empieza desde cero con tu presupuesto mensual guardado solo para ti.'
                  : 'Ingresa tu correo y te enviaremos un enlace para elegir una nueva contraseña.'}
            </p>
          </div>

          {/* Segmented Tabs */}
          {mode !== 'reset' && (
            <div
              className="mt-6 grid grid-cols-2 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-white/[0.08] dark:bg-[#090D14]"
              role="tablist"
              aria-label="Tipo de acceso"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'login'}
                onClick={() => switchMode('login')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-all sm:text-sm ${
                  mode === 'login'
                    ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-slate-950 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Iniciar sesión</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'register'}
                onClick={() => switchMode('register')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-all sm:text-sm ${
                  mode === 'register'
                    ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-slate-950 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Crear cuenta</span>
              </button>
            </div>
          )}

          {/* Quick Google Button */}
          {mode !== 'reset' && (
            <>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => void handleGoogleLogin()}
                className="mt-5 flex h-11 w-full items-center justify-center gap-2.5 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-800 shadow-xs transition-colors hover:bg-slate-50 disabled:opacity-60 dark:border-white/[0.12] dark:bg-[#141C27] dark:text-white dark:hover:bg-[#1B2533]"
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#EA4335"
                    d="M12 10.2v3.9h5.5c-.2 1.2-.9 2.3-2 3l3.2 2.5c1.9-1.7 3-4.3 3-7.3 0-.7-.1-1.4-.2-2.1H12z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 22c2.7 0 5-.9 6.7-2.4l-3.2-2.5c-.9.6-2.1 1-3.5 1-2.7 0-5-1.8-5.8-4.3H2.9v2.6C4.6 19.8 8 22 12 22z"
                  />
                  <path
                    fill="#4A90E2"
                    d="M6.2 13.8c-.2-.6-.3-1.2-.3-1.8s.1-1.2.3-1.8V7.6H2.9C2.3 8.9 2 10.4 2 12s.3 3.1.9 4.4l3.3-2.6z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M12 5.9c1.5 0 2.8.5 3.9 1.5l2.9-2.9C17 2.9 14.7 2 12 2 8 2 4.6 4.2 2.9 7.6l3.3 2.6c.8-2.5 3.1-4.3 5.8-4.3z"
                  />
                </svg>
                <span>Entrar rápido con Google</span>
              </button>

              <div className="my-5 flex items-center gap-3">
                <div className="h-px flex-1 bg-slate-200 dark:bg-white/[0.08]" />
                <span className="text-xs font-medium text-slate-400">
                  o con tu correo
                </span>
                <div className="h-px flex-1 bg-slate-200 dark:bg-white/[0.08]" />
              </div>
            </>
          )}

          {/* Email/Password Form */}
          <form
            onSubmit={handleSubmit}
            noValidate
            className={mode === 'reset' ? 'mt-6 space-y-4' : 'space-y-4'}
          >
            {mode === 'register' && (
              <div>
                <label
                  htmlFor="auth-name"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  Tu nombre
                </label>
                <div className="mt-1.5 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 focus-within:border-amber-500 dark:border-white/[0.1] dark:bg-[#090D14]">
                  <User
                    className="h-4 w-4 shrink-0 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    id="auth-name"
                    type="text"
                    maxLength={50}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Ej. Camila"
                    className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-white dark:placeholder:text-slate-500"
                  />
                </div>
              </div>
            )}

            <div>
              <label
                htmlFor="auth-email"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Correo electrónico
              </label>
              <div className="mt-1.5 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 focus-within:border-amber-500 dark:border-white/[0.1] dark:bg-[#090D14]">
                <Mail
                  className="h-4 w-4 shrink-0 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  id="auth-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="correo@ejemplo.com"
                  className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-white dark:placeholder:text-slate-500"
                />
              </div>
            </div>

            {mode !== 'reset' && (
              <div>
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="auth-password"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
                  >
                    Contraseña
                  </label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => switchMode('reset')}
                      className="text-xs font-semibold text-violet-600 transition-colors hover:text-violet-500 dark:text-violet-400 dark:hover:text-violet-300"
                    >
                      ¿Olvidaste tu contraseña?
                    </button>
                  )}
                </div>
                <div className="mt-1.5 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 focus-within:border-amber-500 dark:border-white/[0.1] dark:bg-[#090D14]">
                  <Lock
                    className="h-4 w-4 shrink-0 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={
                      mode === 'register' ? 'new-password' : 'current-password'
                    }
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Mínimo 6 caracteres"
                    className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-white dark:placeholder:text-slate-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={
                      showPassword ? 'Ocultar contraseña' : 'Ver contraseña'
                    }
                    className="rounded-md p-1 text-slate-400 transition-colors hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>
            )}

            {mode === 'register' && (
              <div>
                <label
                  htmlFor="auth-confirm-password"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  Confirmar contraseña
                </label>
                <div className="mt-1.5 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 focus-within:border-amber-500 dark:border-white/[0.1] dark:bg-[#090D14]">
                  <KeyRound
                    className="h-4 w-4 shrink-0 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    id="auth-confirm-password"
                    type={showConfirmPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repite tu contraseña"
                    className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-white dark:placeholder:text-slate-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    aria-label={
                      showConfirmPassword
                        ? 'Ocultar confirmación'
                        : 'Ver confirmación'
                    }
                    className="rounded-md p-1 text-slate-400 transition-colors hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    {showConfirmPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>
            )}

            {successMsg && (
              <div className="rounded-xl border border-emerald-500/35 bg-emerald-50 p-3 text-xs text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">
                <div className="flex items-start gap-2">
                  <CheckCircle2
                    className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                    aria-hidden="true"
                  />
                  <span>{successMsg}</span>
                </div>
              </div>
            )}

            {errorMsg && (
              <div className="rounded-xl border border-rose-500/35 bg-rose-50 p-3 text-xs text-rose-700 dark:bg-rose-950/50 dark:text-rose-200">
                <div className="flex items-start gap-2">
                  <AlertCircle
                    className="mt-0.5 h-4 w-4 shrink-0 text-rose-500 dark:text-rose-400"
                    aria-hidden="true"
                  />
                  <span>{errorMsg}</span>
                </div>
                {showProviderGuide && (
                  <p className="mt-2 border-t border-rose-500/20 pt-2 text-[11px] leading-relaxed">
                    En Firebase Console abre <strong>Authentication</strong> →{' '}
                    <strong>Sign-in method</strong> → <strong>Agregar proveedor</strong>{' '}
                    → <strong>Correo electrónico/contraseña</strong> y habilítalo.
                  </p>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-violet-500 disabled:opacity-60"
            >
              {isSubmitting
                ? mode === 'reset'
                  ? 'Enviando enlace...'
                  : 'Ingresando...'
                : mode === 'login'
                  ? 'Iniciar sesión'
                  : mode === 'register'
                    ? 'Crear cuenta y empezar'
                    : 'Enviar enlace de cambio'}
            </button>

            {mode === 'reset' && (
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="flex h-10 w-full items-center justify-center rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-white/[0.1] dark:bg-[#141C27] dark:text-slate-200 dark:hover:bg-[#1B2533]"
              >
                Volver a iniciar sesión
              </button>
            )}
          </form>
        </div>

        <footer className="text-center text-xs text-slate-500">
          Tus datos financieros son privados y se sincronizan únicamente con tu cuenta.
        </footer>
      </div>
    </div>
  );
}
