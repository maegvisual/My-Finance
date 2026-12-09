import { Check, Wallet } from 'lucide-react';
import { FormEvent, useEffect, useState } from 'react';
import { formatCOP, formatThousandsDots } from '../data/budgetData';

interface MonthSetupModalProps {
  isOpen: boolean;
  monthLabel: string;
  isFirstTimeAccount: boolean;
  userName: string;
  initialBudget?: number;
  isSaving?: boolean;
  serverError?: string | null;
  onConfirmBudget: (budget: number) => void;
}

export function MonthSetupModal({
  isOpen,
  monthLabel,
  isFirstTimeAccount,
  userName,
  initialBudget = 0,
  isSaving = false,
  serverError = null,
  onConfirmBudget,
}: MonthSetupModalProps) {
  const [digits, setDigits] = useState(
    initialBudget > 0 ? String(initialBudget) : ''
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setDigits(initialBudget > 0 ? String(initialBudget) : '');
      setError(null);
    }
  }, [isOpen, monthLabel, initialBudget]);

  if (!isOpen) return null;

  const numericValue = digits === '' ? 0 : Number(digits);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (Number.isNaN(numericValue) || numericValue < 0) {
      setError('Ingresa un valor válido mayor o igual a $0 COP.');
      return;
    }
    onConfirmBudget(numericValue);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="month-setup-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-white/[0.1] dark:bg-[#0E141D]">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-500 dark:text-amber-400">
            <Wallet className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2
              id="month-setup-title"
              className="font-display text-lg font-bold text-slate-900 dark:text-white"
            >
              {isFirstTimeAccount
                ? `¡Bienvenido, ${userName}! Configura tu mes`
                : `Nuevo mes: ${monthLabel}`}
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              {isFirstTimeAccount
                ? `¿Cuál es tu presupuesto o ingreso mensual para ${monthLabel}?`
                : `¿Cuánto es tu ingreso o presupuesto mensual para ${monthLabel}?`}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="month-setup-amount"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
            >
              Ingreso / presupuesto mensual (COP)
            </label>
            <div className="mt-1.5 flex items-center rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 focus-within:border-amber-500 dark:border-white/[0.1] dark:bg-[#090D14]">
              <span className="font-mono text-lg font-bold text-slate-500 dark:text-slate-400">
                $
              </span>
              <input
                id="month-setup-amount"
                type="text"
                inputMode="numeric"
                autoFocus
                value={formatThousandsDots(digits)}
                onChange={(e) => {
                  setDigits(e.target.value.replace(/\D/g, '').slice(0, 9));
                  if (error) setError(null);
                }}
                placeholder="0"
                className="mx-2 w-full bg-transparent font-mono text-xl font-bold text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-white dark:placeholder:text-slate-600"
              />
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                COP
              </span>
            </div>

            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              Puedes dejarlo en <strong className="font-mono">$0 COP</strong> si este mes tu ingreso base será cero.
            </p>

            {(error || serverError) && (
              <p
                role="alert"
                className="mt-2 rounded-lg border border-rose-500/30 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:bg-rose-950/50 dark:text-rose-200"
              >
                {error || serverError}
              </p>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            {[0, 1500000, 2500000, 3200000].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setDigits(preset === 0 ? '0' : String(preset))}
                className={`rounded-lg border px-2.5 py-1 font-mono text-xs font-medium transition-colors ${
                  numericValue === preset
                    ? 'border-amber-500 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                    : 'border-slate-200 bg-slate-100 text-slate-700 hover:border-slate-300 dark:border-white/[0.08] dark:bg-[#141C27] dark:text-slate-300'
                }`}
              >
                {formatCOP(preset).replace(' COP', '')}
              </button>
            ))}
          </div>

          <div className="flex flex-col-reverse gap-2.5 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              disabled={isSaving}
              onClick={() => onConfirmBudget(0)}
              className="rounded-xl border border-slate-200 bg-slate-100 px-4 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-200 disabled:opacity-50 dark:border-white/[0.08] dark:bg-[#141C27] dark:text-slate-200 dark:hover:bg-white/[0.08]"
            >
              Iniciar con $0 COP
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-violet-500 disabled:opacity-60"
            >
              <Check className="h-4 w-4" aria-hidden="true" />
              <span>{isSaving ? 'Guardando...' : `Guardar para ${monthLabel}`}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
