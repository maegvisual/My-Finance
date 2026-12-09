import { AlertCircle, ArrowLeft, Check } from 'lucide-react';
import { FormEvent, useState } from 'react';
import {
  ALL_CATEGORIES,
  buildIsoDateForMonth,
  ExpenseCategory,
  ExpenseEntry,
  formatCOP,
  MonthBudgetDataset,
} from '../data/budgetData';
import { CategoryIcon } from './CategoryIcon';

interface NewExpenseScreenProps {
  dataset: MonthBudgetDataset;
  currentAvailableBalance: number;
  onCancel: () => void;
  onSaveExpense: (entry: ExpenseEntry) => Promise<void> | void;
}

const QUICK_AMOUNTS = [10000, 25000, 50000, 100000];

interface FormErrors {
  amount?: string;
  category?: string;
  description?: string;
  day?: string;
  submit?: string;
}

export function NewExpenseScreen({
  dataset,
  currentAvailableBalance,
  onCancel,
  onSaveExpense,
}: NewExpenseScreenProps) {
  const [rawAmount, setRawAmount] = useState('');
  const [category, setCategory] = useState<ExpenseCategory | null>(
    'Mercado y despensa'
  );
  const [description, setDescription] = useState('');
  const [day, setDay] = useState<number>(dataset.currentDay);
  const [errors, setErrors] = useState<FormErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const parsedAmount = Number(rawAmount.replace(/\D/g, '')) || 0;
  const projectedBalance = currentAvailableBalance - parsedAmount;

  const handleAmountChange = (value: string) => {
    const digitsOnly = value.replace(/\D/g, '').slice(0, 8);
    setRawAmount(digitsOnly);
    if (errors.amount) {
      setErrors((prev) => ({ ...prev, amount: undefined }));
    }
  };

  const handleQuickAmount = (amount: number) => {
    setRawAmount(String(amount));
    if (errors.amount) {
      setErrors((prev) => ({ ...prev, amount: undefined }));
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const nextErrors: FormErrors = {};
    const trimmedDesc = description.trim();

    if (!rawAmount || parsedAmount < 100) {
      nextErrors.amount =
        'Ingresa un monto válido en COP (mínimo $100 COP).';
    } else if (parsedAmount > 50000000) {
      nextErrors.amount =
        'El monto ingresado supera el límite permitido por registro ($50.000.000 COP).';
    }

    if (!category) {
      nextErrors.category = 'Selecciona una categoría para el gasto.';
    }

    if (trimmedDesc.length < 2) {
      nextErrors.description =
        'Agrega una descripción breve (mínimo 2 caracteres).';
    }

    if (day < 1 || day > dataset.totalDays) {
      nextErrors.day = `El día debe estar entre 1 y ${dataset.totalDays}.`;
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    const prefix = dataset.shortMonthName.toLowerCase();
    const uniqueSuffix = `${Date.now().toString(36).slice(-4)}-${Math.random()
      .toString(36)
      .slice(2, 6)}`;
    const isoDate = buildIsoDateForMonth(dataset, day);
    const newEntry: ExpenseEntry = {
      id: `${prefix}-${String(day).padStart(2, '0')}-${uniqueSuffix}`,
      type: 'expense',
      monthId: dataset.id,
      day,
      isoDate,
      dateLabel: `${day} ${dataset.shortMonthName}`,
      fullDateLabel: `${day} de ${dataset.fullMonthName}, ${dataset.year}`,
      category: category!,
      description: trimmedDesc,
      amount: parsedAmount,
      createdAt: Date.now(),
    };

    setIsSubmitting(true);
    try {
      await onSaveExpense(newEntry);
    } catch (err) {
      setErrors({
        submit:
          err instanceof Error
            ? err.message
            : 'No se pudo guardar el gasto. Intenta de nuevo.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      {/* Header */}
      <div>
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-500 transition-colors hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Volver al Dashboard</span>
        </button>

        <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Registrar nuevo gasto
        </h2>
        <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
          Registro rápido para {dataset.label} · Completa el monto, categoría y
          concepto en segundos.
        </p>
      </div>

      {/* Registration Form */}
      <form
        onSubmit={handleSubmit}
        noValidate
        className="space-y-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-white/[0.08] dark:bg-[#0E141D] dark:shadow-none sm:p-7"
      >
        {/* 1. Monto */}
        <div>
          <label
            htmlFor="expense-amount"
            className="block text-sm font-semibold text-slate-900 dark:text-white"
          >
            ¿Cuánto pagaste? (COP)
          </label>
          <div className="mt-2 flex items-center rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 focus-within:border-violet-500/60 dark:border-white/[0.1] dark:bg-[#090D14]">
            <span className="font-mono text-xl font-bold text-slate-500 dark:text-slate-400 sm:text-2xl">
              $
            </span>
            <input
              id="expense-amount"
              type="text"
              inputMode="numeric"
              autoFocus
              value={rawAmount}
              onChange={(e) => handleAmountChange(e.target.value)}
              placeholder="0"
              aria-invalid={Boolean(errors.amount)}
              className="mx-2 w-full bg-transparent font-mono text-2xl font-bold text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-white dark:placeholder:text-slate-600 sm:text-3xl"
            />
            <span className="text-sm font-semibold text-slate-500 dark:text-slate-400">
              COP
            </span>
          </div>

          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {QUICK_AMOUNTS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => handleQuickAmount(preset)}
                  className={`rounded-lg border px-2.5 py-1 font-mono text-xs font-medium transition-colors ${
                    parsedAmount === preset
                      ? 'border-violet-500/60 bg-violet-500/15 text-violet-700 dark:text-violet-300'
                      : 'border-slate-200 bg-slate-100 text-slate-700 hover:border-slate-300 dark:border-white/[0.08] dark:bg-[#141C27] dark:text-slate-300 dark:hover:border-white/20 dark:hover:text-white'
                  }`}
                >
                  {formatCOP(preset).replace(' COP', '')}
                </button>
              ))}
            </div>

            {parsedAmount > 0 && (
              <span className="font-mono text-xs font-medium text-amber-600 dark:text-amber-400 tabular-nums">
                {formatCOP(parsedAmount)}
              </span>
            )}
          </div>

          {errors.amount && (
            <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-rose-600 dark:text-rose-400">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{errors.amount}</span>
            </p>
          )}
        </div>

        {/* 2. Categoría */}
        <div>
          <span className="block text-sm font-semibold text-slate-900 dark:text-white">
            Categoría
          </span>
          <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {ALL_CATEGORIES.map((cat) => {
              const isSelected = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    setCategory(cat);
                    if (errors.category) {
                      setErrors((prev) => ({ ...prev, category: undefined }));
                    }
                  }}
                  aria-pressed={isSelected}
                  className={`flex items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-all ${
                    isSelected
                      ? 'border-violet-500/60 bg-violet-500/10 text-slate-900 dark:text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 dark:border-white/[0.07] dark:bg-[#090D14] dark:text-slate-300 dark:hover:border-white/20 dark:hover:text-white'
                  }`}
                >
                  <CategoryIcon category={cat} size="sm" />
                  <span className="truncate text-sm font-medium">{cat}</span>
                </button>
              );
            })}
          </div>
          {errors.category && (
            <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-rose-600 dark:text-rose-400">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{errors.category}</span>
            </p>
          )}
        </div>

        {/* 3. Descripción & Día */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label
              htmlFor="expense-description"
              className="block text-sm font-semibold text-slate-900 dark:text-white"
            >
              Descripción
            </label>
            <input
              id="expense-description"
              type="text"
              maxLength={120}
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                if (errors.description) {
                  setErrors((prev) => ({ ...prev, description: undefined }));
                }
              }}
              placeholder="Ej. Mercado semanal, detergente, farmacia..."
              aria-invalid={Boolean(errors.description)}
              className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-violet-500/60 focus:outline-none dark:border-white/[0.1] dark:bg-[#090D14] dark:text-white dark:placeholder:text-slate-500"
            />
            {errors.description && (
              <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-rose-600 dark:text-rose-400">
                <AlertCircle
                  className="h-3.5 w-3.5 shrink-0"
                  aria-hidden="true"
                />
                <span>{errors.description}</span>
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="expense-day"
              className="block text-sm font-semibold text-slate-900 dark:text-white"
            >
              Día del mes
            </label>
            <select
              id="expense-day"
              value={day}
              onChange={(e) => {
                setDay(Number(e.target.value));
                if (errors.day) {
                  setErrors((prev) => ({ ...prev, day: undefined }));
                }
              }}
              className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-violet-500/60 focus:outline-none dark:border-white/[0.1] dark:bg-[#090D14] dark:text-white"
            >
              {Array.from({ length: dataset.totalDays }, (_, idx) => idx + 1)
                .reverse()
                .map((d) => (
                  <option key={d} value={d}>
                    {d} de {dataset.fullMonthName}
                  </option>
                ))}
            </select>
            {errors.day && (
              <p className="mt-2 text-xs font-medium text-rose-600 dark:text-rose-400">
                {errors.day}
              </p>
            )}
          </div>
        </div>

        {/* Live Balance Preview */}
        <div className="flex flex-col gap-1 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs dark:border-white/[0.06] dark:bg-[#090D14] sm:flex-row sm:items-center sm:justify-between">
          <span className="text-slate-600 dark:text-slate-400">
            Saldo disponible actual:{' '}
            <strong className="font-mono text-slate-900 dark:text-slate-200 tabular-nums">
              {formatCOP(currentAvailableBalance)}
            </strong>
          </span>
          <span className="text-slate-600 dark:text-slate-400">
            Saldo luego de guardar:{' '}
            <strong
              className={`font-mono tabular-nums ${
                projectedBalance < 0
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-teal-600 dark:text-teal-400'
              }`}
            >
              {formatCOP(projectedBalance)}
            </strong>
          </span>
        </div>

        {errors.submit && (
          <p className="flex items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:bg-rose-950/50 dark:text-rose-200">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{errors.submit}</span>
          </p>
        )}

        {/* Submit / Cancel Buttons */}
        <div className="flex flex-col-reverse gap-3 pt-1 sm:flex-row sm:justify-end">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onCancel}
            className="rounded-xl bg-slate-200 px-5 py-2.5 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-300 disabled:opacity-50 dark:bg-slate-700 dark:text-slate-100 dark:hover:bg-slate-600"
          >
            Cancelar
          </button>

          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-violet-600 px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-violet-500 disabled:opacity-70"
          >
            <Check className="h-4 w-4" aria-hidden="true" />
            <span>{isSubmitting ? 'Guardando...' : 'Guardar gasto'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
