import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  Pencil,
  Plus,
  X,
} from 'lucide-react';
import { FormEvent, useEffect, useState } from 'react';
import {
  ComputedMonthSummary,
  formatCOP,
  formatCOPCompact,
  formatPercent,
  formatThousandsDots,
} from '../data/budgetData';

interface MonthlySummaryProps {
  summary: ComputedMonthSummary;
  periodCaption: string;
  onUpdateBaseBudget: (newBudget: number) => void;
  onOpenNewIncome: () => void;
  onOpenNewExpense: () => void;
}

export function MonthlySummary({
  summary,
  periodCaption,
  onUpdateBaseBudget,
  onOpenNewIncome,
  onOpenNewExpense,
}: MonthlySummaryProps) {
  const [isEditingBudget, setIsEditingBudget] = useState(false);
  const [budgetInput, setBudgetInput] = useState(String(summary.baseBudget));
  const [budgetError, setBudgetError] = useState<string | null>(null);

  useEffect(() => {
    if (!isEditingBudget) {
      setBudgetInput(String(summary.baseBudget));
      setBudgetError(null);
    }
  }, [summary.baseBudget, isEditingBudget]);

  const isPositiveBalance = summary.availableBalance >= 0;
  const spentBarWidth = Math.max(0, Math.min(100, summary.spentPercentage));
  const availBarWidth = Math.max(0, 100 - spentBarWidth);
  const showSpentLabelInside = spentBarWidth >= 24;
  const showAvailLabelInside = availBarWidth >= 24;

  const startEditing = () => {
    setBudgetInput(String(summary.baseBudget));
    setBudgetError(null);
    setIsEditingBudget(true);
  };

  const cancelEditing = () => {
    setBudgetInput(String(summary.baseBudget));
    setBudgetError(null);
    setIsEditingBudget(false);
  };

  const handleBudgetSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleanDigits = budgetInput.replace(/\D/g, '');
    const numeric = cleanDigits === '' ? 0 : Number(cleanDigits);
    if (Number.isNaN(numeric) || numeric < 0) {
      setBudgetError('Ingresa un valor válido mayor o igual a $0 COP.');
      return;
    }
    onUpdateBaseBudget(numeric);
    setIsEditingBudget(false);
    setBudgetError(null);
  };

  return (
    <section
      aria-labelledby="resumen-mensual-heading"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition-colors dark:border-white/[0.08] dark:bg-[#0E141D] dark:shadow-none sm:p-6"
    >
      {/* Top context row */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2
            id="resumen-mensual-heading"
            className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white sm:text-xl"
          >
            Resumen financiero del mes
          </h2>
          <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
            {periodCaption}
          </p>
        </div>

        {/* Estado de cuenta: Balance positivo vs Balance negativo */}
        <div
          className={`inline-flex self-start items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold sm:self-auto sm:text-sm ${
            isPositiveBalance
              ? 'border-emerald-500/30 bg-emerald-50 text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-950/50 dark:text-emerald-300'
              : 'border-rose-500/40 bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
          }`}
        >
          {isPositiveBalance ? (
            <>
              <CheckCircle2
                className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                aria-hidden="true"
              />
              <span>Balance positivo</span>
            </>
          ) : (
            <>
              <AlertTriangle
                className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400"
                aria-hidden="true"
              />
              <span>Balance negativo</span>
            </>
          )}
        </div>
      </div>

      {/* 3 metric blocks */}
      <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
        {/* Saldo disponible */}
        <div
          className={`rounded-xl border bg-slate-50 px-5 py-4 transition-colors dark:bg-[#090D14] ${
            isPositiveBalance
              ? 'border-slate-200 dark:border-white/[0.07]'
              : 'border-rose-400 dark:border-rose-500/35'
          }`}
        >
          <p className="text-xs font-medium text-slate-600 dark:text-slate-400 sm:text-sm">
            Saldo disponible
          </p>
          <div className="mt-2 flex items-baseline gap-2">
            <span
              className={`font-display text-2xl font-bold tracking-tight tabular-nums sm:text-3xl ${
                isPositiveBalance
                  ? 'text-slate-900 dark:text-white'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {formatCOPCompact(summary.availableBalance)}
            </span>
            <span
              className={`text-sm font-medium ${
                isPositiveBalance
                  ? 'text-slate-600 dark:text-slate-300'
                  : 'text-rose-600/90 dark:text-rose-300/90'
              }`}
            >
              COP
            </span>
            {isPositiveBalance ? (
              <ArrowUp
                className="h-4 w-4 shrink-0 self-center text-teal-600 dark:text-teal-400"
                aria-hidden="true"
              />
            ) : (
              <ArrowDown
                className="h-4 w-4 shrink-0 self-center text-rose-600 dark:text-rose-400"
                aria-hidden="true"
              />
            )}
          </div>
          {summary.totalIncome > 0 && (
            <p className="mt-1.5 text-xs text-emerald-600 dark:text-emerald-400 tabular-nums">
              Incluye +{formatCOP(summary.totalIncome)} en ingresos
            </p>
          )}
        </div>

        {/* Presupuesto mensual (editable inline, allows $0 COP) */}
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-5 py-4 dark:border-white/[0.07] dark:bg-[#090D14]">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-600 dark:text-slate-400 sm:text-sm">
              Presupuesto mensual
            </p>
            {!isEditingBudget && (
              <button
                type="button"
                onClick={startEditing}
                className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-200/80 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/[0.06] dark:hover:text-white"
              >
                <Pencil className="h-3 w-3" aria-hidden="true" />
                <span>Editar</span>
              </button>
            )}
          </div>

          {!isEditingBudget ? (
            <>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white tabular-nums sm:text-3xl">
                  {formatCOPCompact(summary.monthlyBudget)}
                </span>
                <span className="text-sm font-medium text-slate-600 dark:text-slate-300">
                  COP
                </span>
              </div>
              {summary.totalIncome > 0 && (
                <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  Base: {formatCOP(summary.baseBudget)}
                </p>
              )}
            </>
          ) : (
            <form onSubmit={handleBudgetSubmit} className="mt-2 space-y-2">
              <div className="flex items-center rounded-lg border border-amber-500/60 bg-white px-2.5 py-1.5 dark:bg-[#0E141D]">
                <span className="font-mono text-sm font-semibold text-slate-500 dark:text-slate-400">
                  $
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  autoFocus
                  aria-label="Editar presupuesto mensual base en COP"
                  value={budgetInput === '0' ? '0' : formatThousandsDots(budgetInput)}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, '').slice(0, 9);
                    setBudgetInput(digits);
                    if (budgetError) setBudgetError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') cancelEditing();
                  }}
                  placeholder="0"
                  className="mx-1.5 w-full bg-transparent font-mono text-base font-bold text-slate-900 focus:outline-none dark:text-white"
                />
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  COP
                </span>
              </div>

              {budgetError && (
                <p className="text-xs text-rose-500 dark:text-rose-400">
                  {budgetError}
                </p>
              )}

              <div className="flex items-center justify-end gap-1.5">
                <button
                  type="button"
                  onClick={cancelEditing}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/[0.06]"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                  <span>Cancelar</span>
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 rounded-md bg-amber-500 px-2.5 py-1 text-xs font-semibold text-slate-950 hover:bg-amber-400"
                >
                  <Check className="h-3 w-3" aria-hidden="true" />
                  <span>Aplicar</span>
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Total gastado */}
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-5 py-4 dark:border-white/[0.07] dark:bg-[#090D14]">
          <p className="text-xs font-medium text-slate-600 dark:text-slate-400 sm:text-sm">
            Total gastado
          </p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-display text-2xl font-bold tracking-tight text-amber-600 dark:text-amber-400 tabular-nums sm:text-3xl">
              {formatCOPCompact(summary.totalSpent)}
            </span>
            <span className="text-sm font-medium text-amber-600/90 dark:text-amber-300/90">
              COP
            </span>
          </div>
        </div>
      </div>

      {/* Acciones rápidas */}
      <div className="mx-auto mt-7 max-w-xl rounded-xl border border-slate-200 bg-slate-50 px-4 py-4 dark:border-white/[0.07] dark:bg-[#0A0F17] sm:px-5">
        <p className="text-center text-xs font-semibold tracking-wide text-slate-600 dark:text-slate-400">
          Acciones rápidas
        </p>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={onOpenNewIncome}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white shadow-sm transition-all duration-150 hover:bg-emerald-500 active:scale-[0.99] whitespace-nowrap"
          >
            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Registrar ingreso</span>
          </button>

          <button
            type="button"
            onClick={onOpenNewExpense}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 text-sm font-semibold text-white shadow-sm transition-all duration-150 hover:bg-violet-500 active:scale-[0.99] whitespace-nowrap"
          >
            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Registrar gasto</span>
          </button>
        </div>
      </div>

      {/* Dual-gradient progress bar */}
      <div className="mt-7">
        {(!showSpentLabelInside || !showAvailLabelInside) && (
          <div className="mb-1.5 flex items-center justify-between text-xs font-medium tabular-nums">
            <span className="text-orange-600 dark:text-orange-400">
              Gastado: {formatPercent(summary.spentPercentage)}
            </span>
            <span
              className={
                isPositiveBalance
                  ? 'text-teal-600 dark:text-teal-400'
                  : 'text-rose-600 dark:text-rose-400'
              }
            >
              Disponible: {formatPercent(summary.availablePercentage)}
            </span>
          </div>
        )}

        <div
          className="flex h-7 w-full overflow-hidden rounded-full border border-slate-200 bg-slate-100 dark:border-white/[0.07] dark:bg-[#090D14]"
          role="progressbar"
          aria-label="Porcentaje del presupuesto mensual gastado frente al disponible"
          aria-valuenow={Math.round(summary.spentPercentage)}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          {spentBarWidth > 0 && (
            <div
              className="flex h-full items-center bg-gradient-to-r from-orange-600 via-orange-500 to-amber-400 px-3.5 transition-all duration-300"
              style={{ width: `${spentBarWidth}%` }}
            >
              {showSpentLabelInside && (
                <span className="truncate text-xs font-semibold text-white drop-shadow-xs tabular-nums">
                  Gastado: {formatPercent(summary.spentPercentage)}
                </span>
              )}
            </div>
          )}

          {availBarWidth > 0 && (
            <div
              className={`flex h-full items-center justify-end px-3.5 transition-all duration-300 ${
                isPositiveBalance
                  ? 'bg-gradient-to-r from-teal-600 to-emerald-500'
                  : 'bg-rose-600'
              }`}
              style={{ width: `${availBarWidth}%` }}
            >
              {showAvailLabelInside && (
                <span className="truncate text-xs font-semibold text-white drop-shadow-xs tabular-nums">
                  Disponible: {formatPercent(summary.availablePercentage)}
                </span>
              )}
            </div>
          )}
        </div>

        <div className="mt-2.5 flex flex-col gap-1 text-xs text-slate-600 dark:text-slate-400 sm:flex-row sm:items-center sm:justify-between">
          <span>
            Fórmula: Saldo disponible = Presupuesto disponible − Gastos registrados
          </span>
          <span className="font-mono text-slate-700 dark:text-slate-300 tabular-nums">
            {formatCOP(summary.monthlyBudget)} − {formatCOP(summary.totalSpent)} ={' '}
            <strong
              className={`font-semibold ${
                isPositiveBalance
                  ? 'text-teal-600 dark:text-teal-400'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {formatCOP(summary.availableBalance)}
            </strong>
          </span>
        </div>
      </div>
    </section>
  );
}
