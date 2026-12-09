import { AlertCircle, ArrowLeft, Check, CheckCircle2 } from 'lucide-react';
import { motion } from 'motion/react';
import { FormEvent, useState } from 'react';
import {
  buildIsoDateForMonth,
  formatCOP,
  formatDateFromISO,
  formatThousandsDots,
  INCOME_CATEGORIES,
  IncomeCategory,
  IncomeEntry,
  MonthBudgetDataset,
  PAYMENT_METHODS,
  PaymentMethod,
} from '../data/budgetData';

interface NewIncomeScreenProps {
  dataset: MonthBudgetDataset;
  currentAvailableBalance: number;
  onCancel: () => void;
  onSaveIncome: (entry: IncomeEntry) => Promise<void> | void;
}

interface IncomeFormErrors {
  amount?: string;
  description?: string;
  date?: string;
  submit?: string;
}

export function NewIncomeScreen({
  dataset,
  currentAvailableBalance,
  onCancel,
  onSaveIncome,
}: NewIncomeScreenProps) {
  const [rawDigits, setRawDigits] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<IncomeCategory>('Salario');
  const [isoDate, setIsoDate] = useState<string>(() =>
    buildIsoDateForMonth(dataset, dataset.currentDay)
  );
  const [paymentMethod, setPaymentMethod] =
    useState<PaymentMethod>('Cuenta bancaria');
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<IncomeFormErrors>({});
  const [isSavingSuccess, setIsSavingSuccess] = useState(false);

  const parsedAmount = Number(rawDigits) || 0;
  const projectedBalance = currentAvailableBalance + parsedAmount;

  const handleAmountChange = (input: string) => {
    const digitsOnly = input.replace(/\D/g, '').slice(0, 9);
    setRawDigits(digitsOnly);
    if (errors.amount) {
      setErrors((prev) => ({ ...prev, amount: undefined }));
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isSavingSuccess) return;

    const nextErrors: IncomeFormErrors = {};
    const trimmedDesc = description.trim();

    if (!rawDigits || parsedAmount <= 0) {
      nextErrors.amount =
        'Ingresa un valor válido mayor a $0 COP para el ingreso.';
    } else if (parsedAmount > 500000000) {
      nextErrors.amount = 'El valor supera el máximo permitido por registro.';
    }

    if (trimmedDesc.length < 2) {
      nextErrors.description =
        'Por favor escribe una descripción breve del ingreso (ej. Salario, Freelance).';
    }

    if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
      nextErrors.date = 'Selecciona la fecha en que recibiste el ingreso.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    const formattedDate = formatDateFromISO(isoDate);
    const entry: IncomeEntry = {
      id: `ing-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      type: 'income',
      monthId: dataset.id,
      isoDate,
      day: formattedDate.day,
      dateLabel: formattedDate.dateLabel,
      fullDateLabel: formattedDate.fullDateLabel,
      category,
      description: trimmedDesc,
      paymentMethod,
      notes: notes.trim() || undefined,
      amount: parsedAmount,
      createdAt: Date.now(),
    };

    setIsSavingSuccess(true);
    setErrors({});
    try {
      await onSaveIncome(entry);
    } catch (err) {
      setIsSavingSuccess(false);
      setErrors({
        submit:
          err instanceof Error
            ? err.message
            : 'No se pudo guardar el ingreso. Intenta nuevamente.',
      });
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="mx-auto max-w-2xl space-y-6"
    >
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
          Registrar Nuevo Ingreso
        </h2>
        <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
          Suma un ingreso a {dataset.label} para actualizar automáticamente tu
          presupuesto disponible.
        </p>
      </div>

      {/* Form Card */}
      <form
        onSubmit={handleSubmit}
        noValidate
        className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/[0.08] dark:bg-[#0E141D] dark:shadow-xl sm:p-7"
      >
        {/* Valor del ingreso */}
        <div>
          <label
            htmlFor="income-amount"
            className="block text-sm font-semibold text-slate-900 dark:text-white"
          >
            Valor del ingreso <span className="text-rose-500">*</span>
          </label>
          <div className="mt-2 flex items-center rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 transition-colors focus-within:border-rose-500/60 dark:border-white/[0.1] dark:bg-[#090D14]">
            <span className="font-mono text-xl font-bold text-slate-500 dark:text-slate-400 sm:text-2xl">
              $
            </span>
            <input
              id="income-amount"
              type="text"
              inputMode="numeric"
              autoFocus
              value={formatThousandsDots(rawDigits)}
              onChange={(e) => handleAmountChange(e.target.value)}
              placeholder="850.000"
              aria-invalid={Boolean(errors.amount)}
              className="mx-2 w-full bg-transparent font-mono text-2xl font-bold text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-white dark:placeholder:text-slate-600 sm:text-3xl"
            />
            <span className="text-sm font-semibold text-slate-500 dark:text-slate-400">
              COP
            </span>
          </div>

          {parsedAmount > 0 && (
            <p className="mt-1.5 font-mono text-xs font-medium text-emerald-600 dark:text-emerald-400 tabular-nums">
              Formato COP: {formatCOP(parsedAmount)}
            </p>
          )}

          {errors.amount && (
            <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-rose-600 dark:text-rose-400">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{errors.amount}</span>
            </p>
          )}
        </div>

        {/* Descripción */}
        <div>
          <label
            htmlFor="income-description"
            className="block text-sm font-semibold text-slate-900 dark:text-white"
          >
            Descripción <span className="text-rose-500">*</span>
          </label>
          <input
            id="income-description"
            type="text"
            maxLength={120}
            value={description}
            onChange={(e) => {
              setDescription(e.target.value);
              if (errors.description) {
                setErrors((prev) => ({ ...prev, description: undefined }));
              }
            }}
            placeholder="Ej. Salario, Freelance, Venta, Bonificación, Reembolso"
            aria-invalid={Boolean(errors.description)}
            className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-rose-500/60 focus:outline-none dark:border-white/[0.1] dark:bg-[#090D14] dark:text-white dark:placeholder:text-slate-500"
          />
          {errors.description && (
            <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-rose-600 dark:text-rose-400">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{errors.description}</span>
            </p>
          )}
        </div>

        {/* Categoría, Fecha y Medio de pago */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label
              htmlFor="income-category"
              className="block text-sm font-semibold text-slate-900 dark:text-white"
            >
              Categoría
            </label>
            <select
              id="income-category"
              value={category}
              onChange={(e) => setCategory(e.target.value as IncomeCategory)}
              className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 focus:border-rose-500/60 focus:outline-none dark:border-white/[0.1] dark:bg-[#090D14] dark:text-white"
            >
              {INCOME_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="income-date"
              className="block text-sm font-semibold text-slate-900 dark:text-white"
            >
              Fecha del ingreso
            </label>
            <input
              id="income-date"
              type="date"
              value={isoDate}
              onChange={(e) => {
                setIsoDate(e.target.value);
                if (errors.date) {
                  setErrors((prev) => ({ ...prev, date: undefined }));
                }
              }}
              aria-invalid={Boolean(errors.date)}
              className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 focus:border-rose-500/60 focus:outline-none dark:border-white/[0.1] dark:bg-[#090D14] dark:text-white dark:[color-scheme:dark]"
            />
            {errors.date && (
              <p className="mt-1.5 text-xs text-rose-600 dark:text-rose-400">
                {errors.date}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="income-payment-method"
              className="block text-sm font-semibold text-slate-900 dark:text-white"
            >
              Medio de pago
            </label>
            <select
              id="income-payment-method"
              value={paymentMethod}
              onChange={(e) =>
                setPaymentMethod(e.target.value as PaymentMethod)
              }
              className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 focus:border-rose-500/60 focus:outline-none dark:border-white/[0.1] dark:bg-[#090D14] dark:text-white"
            >
              {PAYMENT_METHODS.map((method) => (
                <option key={method} value={method}>
                  {method}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Observaciones */}
        <div>
          <label
            htmlFor="income-notes"
            className="block text-sm font-semibold text-slate-900 dark:text-white"
          >
            Observaciones{' '}
            <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
              (opcional)
            </span>
          </label>
          <textarea
            id="income-notes"
            rows={3}
            maxLength={300}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Notas adicionales sobre este ingreso..."
            className="mt-2 w-full resize-none rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-rose-500/60 focus:outline-none dark:border-white/[0.1] dark:bg-[#090D14] dark:text-white dark:placeholder:text-slate-500"
          />
        </div>

        {/* Live Balance Impact Preview */}
        <div className="flex flex-col gap-1 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs dark:border-white/[0.06] dark:bg-[#090D14] sm:flex-row sm:items-center sm:justify-between">
          <span className="text-slate-600 dark:text-slate-400">
            Saldo disponible actual:{' '}
            <strong className="font-mono text-slate-900 dark:text-slate-200 tabular-nums">
              {formatCOP(currentAvailableBalance)}
            </strong>
          </span>
          <span className="text-slate-600 dark:text-slate-400">
            Nuevo saldo disponible:{' '}
            <strong className="font-mono text-emerald-600 dark:text-emerald-400 tabular-nums">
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

        {isSavingSuccess && (
          <motion.div
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            role="status"
            className="flex items-center gap-2.5 rounded-xl border border-emerald-500/40 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200"
          >
            <CheckCircle2
              className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
              aria-hidden="true"
            />
            <span>Guardando ingreso en tu cuenta...</span>
          </motion.div>
        )}

        <div className="flex flex-col-reverse gap-3 pt-1 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onCancel}
            disabled={isSavingSuccess}
            className="rounded-xl bg-slate-200 px-5 py-2.5 text-sm font-medium text-slate-800 transition-all duration-150 hover:bg-slate-300 disabled:opacity-50 dark:bg-slate-700 dark:text-slate-100 dark:hover:bg-slate-600"
          >
            Cancelar
          </button>

          <button
            type="submit"
            disabled={isSavingSuccess}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-violet-600 px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition-all duration-150 hover:bg-violet-500 disabled:opacity-70"
          >
            <Check className="h-4 w-4" aria-hidden="true" />
            <span>{isSavingSuccess ? 'Guardando...' : 'Guardar ingreso'}</span>
          </button>
        </div>
      </form>
    </motion.div>
  );
}
