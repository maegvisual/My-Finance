import { AlertCircle, Check, X } from 'lucide-react';
import { FormEvent, useState } from 'react';
import {
  ALL_CATEGORIES,
  buildIsoDateForMonth,
  ExpenseCategory,
  ExpenseEntry,
  formatDateFromISO,
  formatThousandsDots,
  MonthBudgetDataset,
} from '../data/budgetData';

interface ExpenseEditInlineFormProps {
  expense: ExpenseEntry;
  dataset: MonthBudgetDataset;
  onSave: (updated: ExpenseEntry) => Promise<void> | void;
  onCancel: () => void;
}

export function ExpenseEditInlineForm({
  expense,
  dataset,
  onSave,
  onCancel,
}: ExpenseEditInlineFormProps) {
  const initialIso =
    expense.isoDate && /^\d{4}-\d{2}-\d{2}$/.test(expense.isoDate)
      ? expense.isoDate
      : buildIsoDateForMonth(dataset, expense.day);

  const [description, setDescription] = useState(expense.description);
  const [category, setCategory] = useState<ExpenseCategory>(expense.category);
  const [rawDigits, setRawDigits] = useState(String(Math.round(expense.amount)));
  const [isoDate, setIsoDate] = useState(initialIso);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const trimmedDesc = description.trim();
    const numericAmount = Number(rawDigits);

    if (trimmedDesc.length < 2) {
      setErrorMsg('La descripción debe tener al menos 2 caracteres.');
      return;
    }
    if (!rawDigits || Number.isNaN(numericAmount) || numericAmount <= 0) {
      setErrorMsg('El valor del gasto debe ser numérico y mayor que cero.');
      return;
    }
    if (numericAmount > 500000000) {
      setErrorMsg('El valor supera el límite permitido ($500.000.000 COP).');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
      setErrorMsg('Selecciona una fecha válida para el movimiento.');
      return;
    }

    const formatted = formatDateFromISO(isoDate);
    const updated: ExpenseEntry = {
      ...expense,
      description: trimmedDesc,
      category,
      amount: Math.round(numericAmount),
      isoDate,
      day: formatted.day,
      dateLabel: formatted.dateLabel,
      fullDateLabel: formatted.fullDateLabel,
    };

    setIsSaving(true);
    try {
      await onSave(updated);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'No se pudieron guardar los cambios.'
      );
      setIsSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="mt-2 space-y-3 rounded-xl border border-amber-500/40 bg-slate-50 p-3.5 text-left dark:bg-[#090D14]"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label
            htmlFor={`edit-desc-${expense.id}`}
            className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300"
          >
            Descripción del gasto *
          </label>
          <input
            id={`edit-desc-${expense.id}`}
            type="text"
            maxLength={120}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-amber-500 focus:outline-none dark:border-white/[0.1] dark:bg-[#0E141D] dark:text-white"
          />
        </div>

        <div>
          <label
            htmlFor={`edit-cat-${expense.id}`}
            className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300"
          >
            Categoría *
          </label>
          <select
            id={`edit-cat-${expense.id}`}
            value={category}
            onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-amber-500 focus:outline-none dark:border-white/[0.1] dark:bg-[#0E141D] dark:text-white"
          >
            {ALL_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor={`edit-amount-${expense.id}`}
            className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300"
          >
            Valor (COP) *
          </label>
          <div className="mt-1 flex items-center rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 focus-within:border-amber-500 dark:border-white/[0.1] dark:bg-[#0E141D]">
            <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
              $
            </span>
            <input
              id={`edit-amount-${expense.id}`}
              type="text"
              inputMode="numeric"
              value={formatThousandsDots(rawDigits)}
              onChange={(e) =>
                setRawDigits(e.target.value.replace(/\D/g, '').slice(0, 9))
              }
              className="mx-1 w-full bg-transparent font-mono text-xs font-semibold text-slate-900 focus:outline-none dark:text-white"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor={`edit-date-${expense.id}`}
            className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300"
          >
            Fecha del movimiento *
          </label>
          <input
            id={`edit-date-${expense.id}`}
            type="date"
            value={isoDate}
            onChange={(e) => setIsoDate(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-amber-500 focus:outline-none dark:border-white/[0.1] dark:bg-[#0E141D] dark:text-white dark:[color-scheme:dark]"
          />
        </div>
      </div>

      {errorMsg && (
        <p className="flex items-center gap-1.5 text-xs font-medium text-rose-600 dark:text-rose-400">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{errorMsg}</span>
        </p>
      )}

      <div className="flex items-center justify-end gap-2">
        <button
          type="button"
          disabled={isSaving}
          onClick={onCancel}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-white/10 dark:bg-[#141C27] dark:text-slate-200 dark:hover:bg-white/[0.08]"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Cancelar</span>
        </button>
        <button
          type="submit"
          disabled={isSaving}
          className="inline-flex items-center gap-1 rounded-lg bg-violet-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-60"
        >
          <Check className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{isSaving ? 'Guardando...' : 'Guardar'}</span>
        </button>
      </div>
    </form>
  );
}
