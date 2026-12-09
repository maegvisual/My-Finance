import {
  EmailAuthProvider,
  linkWithCredential,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  sendPasswordResetEmail,
  updatePassword,
  User,
} from 'firebase/auth';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  X,
} from 'lucide-react';
import { FormEvent, useEffect, useState } from 'react';
import { auth, googleProvider } from '../firebase';

interface ChangePasswordModalProps {
  isOpen: boolean;
  user: User;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

function mapChangePasswordError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code)
      : '';

  switch (code) {
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'La contraseña actual no es correcta. Si la olvidaste, usa la opción para enviarte un enlace al correo.';
    case 'auth/weak-password':
      return 'La nueva contraseña debe tener al menos 6 caracteres.';
    case 'auth/requires-recent-login':
      return 'Por seguridad, vuelve a iniciar sesión e intenta cambiar la contraseña nuevamente.';
    case 'auth/too-many-requests':
      return 'Demasiados intentos seguidos. Espera un momento e intenta de nuevo.';
    case 'auth/provider-already-linked':
      return 'Tu cuenta ya tiene una contraseña configurada. Recarga e intenta actualizarla.';
    case 'auth/popup-closed-by-user':
      return 'Cerraste la ventana de Google antes de confirmar tu identidad.';
    case 'auth/network-request-failed':
      return 'Error de conexión. Verifica tu internet e intenta nuevamente.';
    default:
      return err instanceof Error
        ? err.message
        : 'No se pudo actualizar la contraseña. Intenta de nuevo.';
  }
}

export function ChangePasswordModal({
  isOpen,
  user,
  onClose,
  onSuccess,
}: ChangePasswordModalProps) {
  const hasPasswordProvider = user.providerData.some(
    (p) => p.providerId === 'password'
  );
  const userEmail = user.email || '';

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [resetSentMsg, setResetSentMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSendingReset, setIsSendingReset] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setShowCurrent(false);
    setShowNew(false);
    setShowConfirm(false);
    setErrorMsg(null);
    setResetSentMsg(null);
  }, [isOpen, user.uid]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting && !isSendingReset) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isSubmitting, isSendingReset, onClose]);

  if (!isOpen) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setResetSentMsg(null);

    if (!userEmail) {
      setErrorMsg('Esta cuenta no tiene un correo electrónico asociado.');
      return;
    }

    if (hasPasswordProvider && !currentPassword) {
      setErrorMsg('Ingresa tu contraseña actual.');
      return;
    }

    if (newPassword.length < 6) {
      setErrorMsg('La nueva contraseña debe tener al menos 6 caracteres.');
      return;
    }

    if (hasPasswordProvider && currentPassword === newPassword) {
      setErrorMsg('La nueva contraseña debe ser diferente a la actual.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setErrorMsg('Las contraseñas nuevas no coinciden.');
      return;
    }

    setIsSubmitting(true);
    try {
      if (hasPasswordProvider) {
        const credential = EmailAuthProvider.credential(
          userEmail,
          currentPassword
        );
        await reauthenticateWithCredential(user, credential);
        await updatePassword(user, newPassword);
        onSuccess('Contraseña actualizada correctamente.');
        onClose();
      } else {
        const credential = EmailAuthProvider.credential(userEmail, newPassword);
        try {
          await linkWithCredential(user, credential);
        } catch (linkErr) {
          const code =
            typeof linkErr === 'object' && linkErr !== null && 'code' in linkErr
              ? String((linkErr as { code?: unknown }).code)
              : '';
          if (code === 'auth/requires-recent-login') {
            await reauthenticateWithPopup(user, googleProvider);
            await linkWithCredential(user, credential);
          } else {
            throw linkErr;
          }
        }
        onSuccess(
          'Contraseña configurada correctamente. Ahora también puedes entrar con tu correo y contraseña.'
        );
        onClose();
      }
    } catch (err) {
      setErrorMsg(mapChangePasswordError(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSendResetLink = async () => {
    if (!userEmail) {
      setErrorMsg('Tu cuenta no tiene un correo electrónico configurado.');
      return;
    }
    setErrorMsg(null);
    setResetSentMsg(null);
    setIsSendingReset(true);
    try {
      auth.languageCode = 'es';
      await sendPasswordResetEmail(auth, userEmail);
      setResetSentMsg(
        `Te enviamos un enlace para cambiar tu contraseña a ${userEmail}. Revisa tu correo o carpeta de spam.`
      );
    } catch (err) {
      setErrorMsg(mapChangePasswordError(err));
    } finally {
      setIsSendingReset(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="change-password-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting && !isSendingReset) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-white/[0.1] dark:bg-[#0E141D]">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-500/15 text-violet-600 dark:text-violet-300">
              <KeyRound className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="change-password-title"
                className="font-display text-lg font-bold text-slate-900 dark:text-white"
              >
                {hasPasswordProvider
                  ? 'Cambiar contraseña'
                  : 'Crear contraseña de acceso'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {userEmail}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isSubmitting || isSendingReset}
            onClick={onClose}
            aria-label="Cerrar ventana"
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-white/[0.08] dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          {hasPasswordProvider
            ? 'Actualiza la contraseña con la que ingresas a tu cuenta usando tu correo.'
            : 'Actualmente ingresas con Google. Puedes asignar una contraseña para entrar también con correo y contraseña.'}
        </p>

        <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
          {hasPasswordProvider && (
            <div>
              <label
                htmlFor="current-password"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Contraseña actual
              </label>
              <div className="mt-1.5 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 focus-within:border-amber-500 dark:border-white/[0.1] dark:bg-[#090D14]">
                <Lock
                  className="h-4 w-4 shrink-0 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  id="current-password"
                  type={showCurrent ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Tu contraseña actual"
                  className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-white dark:placeholder:text-slate-500"
                />
                <button
                  type="button"
                  onClick={() => setShowCurrent((prev) => !prev)}
                  aria-label={
                    showCurrent
                      ? 'Ocultar contraseña actual'
                      : 'Ver contraseña actual'
                  }
                  className="rounded-md p-1 text-slate-400 transition-colors hover:text-slate-600 dark:hover:text-slate-200"
                >
                  {showCurrent ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>
          )}

          <div>
            <label
              htmlFor="new-password"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
            >
              Nueva contraseña
            </label>
            <div className="mt-1.5 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 focus-within:border-amber-500 dark:border-white/[0.1] dark:bg-[#090D14]">
              <KeyRound
                className="h-4 w-4 shrink-0 text-slate-400"
                aria-hidden="true"
              />
              <input
                id="new-password"
                type={showNew ? 'text' : 'password'}
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Mínimo 6 caracteres"
                className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-white dark:placeholder:text-slate-500"
              />
              <button
                type="button"
                onClick={() => setShowNew((prev) => !prev)}
                aria-label={
                  showNew ? 'Ocultar nueva contraseña' : 'Ver nueva contraseña'
                }
                className="rounded-md p-1 text-slate-400 transition-colors hover:text-slate-600 dark:hover:text-slate-200"
              >
                {showNew ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="confirm-new-password"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
            >
              Confirmar nueva contraseña
            </label>
            <div className="mt-1.5 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 focus-within:border-amber-500 dark:border-white/[0.1] dark:bg-[#090D14]">
              <KeyRound
                className="h-4 w-4 shrink-0 text-slate-400"
                aria-hidden="true"
              />
              <input
                id="confirm-new-password"
                type={showConfirm ? 'text' : 'password'}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Repite la nueva contraseña"
                className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-white dark:placeholder:text-slate-500"
              />
              <button
                type="button"
                onClick={() => setShowConfirm((prev) => !prev)}
                aria-label={
                  showConfirm
                    ? 'Ocultar confirmación'
                    : 'Ver confirmación'
                }
                className="rounded-md p-1 text-slate-400 transition-colors hover:text-slate-600 dark:hover:text-slate-200"
              >
                {showConfirm ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {resetSentMsg && (
            <div className="rounded-xl border border-emerald-500/35 bg-emerald-50 p-3 text-xs text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">
              <div className="flex items-start gap-2">
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                  aria-hidden="true"
                />
                <span>{resetSentMsg}</span>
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
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              disabled={isSubmitting || isSendingReset}
              onClick={onClose}
              className="h-10 rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60 dark:border-white/[0.1] dark:bg-[#141C27] dark:text-slate-200 dark:hover:bg-[#1B2533]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSubmitting || isSendingReset}
              className="h-10 rounded-xl bg-violet-600 px-4 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-violet-500 disabled:opacity-60"
            >
              {isSubmitting
                ? 'Guardando...'
                : hasPasswordProvider
                  ? 'Guardar nueva contraseña'
                  : 'Crear contraseña'}
            </button>
          </div>
        </form>

        {hasPasswordProvider && (
          <div className="mt-4 border-t border-slate-200 pt-3.5 dark:border-white/[0.08]">
            <button
              type="button"
              disabled={isSendingReset || isSubmitting}
              onClick={() => void handleSendResetLink()}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-60 dark:border-white/[0.08] dark:bg-[#090D14] dark:text-slate-300 dark:hover:bg-white/[0.06]"
            >
              <Mail className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
              <span>
                {isSendingReset
                  ? 'Enviando enlace al correo...'
                  : '¿No recuerdas la contraseña actual? Enviar enlace al correo'}
              </span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
