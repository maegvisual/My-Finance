import {
  ArrowLeft,
  Calendar,
  Check,
  CreditCard,
  FileText,
  Hash,
  Pencil,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  ExpenseEntry,
  formatCOP,
  formatPercent,
  MonthBudgetDataset,
  MovementRecord,
} from '../data/budgetData';
import { CategoryIcon } from './CategoryIcon';
import { ExpenseEditInlineForm } from './ExpenseEditInlineForm';

interface ExpenseDetailScreenProps {
  movement: MovementRecord | null;
  dataset: MonthBudgetDataset;
  monthLabel: string;
  totalDays: number;
  monthlyBudget: number;
  totalSpent: number;
  onBack: () => void;
  onEditExpense: (updated: ExpenseEntry) => Promise<void> | void;
  onDeleteExpense: (expenseId: string) => Promise<void> | void;
}

export function EmptyDetailCard() {
  return (
    <section
      aria-labelledby="detalle-vacio-heading"
      className="flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition-colors dark:border-white/[0.08] dark:bg-[#0E141D] dark:shadow-none sm:p-6"
    >
      <h2
        id="detalle-vacio-heading"
        className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white"
      >
        Detalle
      </h2>
      <div className="flex flex-1 items-center justify-center py-10 text-center">
        <p className="max-w-xs text-sm text-slate-500 dark:text-slate-400">
          Selecciona un gasto en Movimientos para ver el detalle
        </p>
      </div>
    </section>
  );
}

export function ExpenseDetailScreen({
  movement,
  dataset,
  monthLabel,
  totalDays,
  monthlyBudget,
  totalSpent,
  onBack,
  onEditExpense,
  onDeleteExpense,
}: ExpenseDetailScreenProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    setIsEditing(false);
    setConfirmDelete(false);
    setIsDeleting(false);
    setDeleteError(null);
  }, [movement?.id]);

  if (!movement) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-white/[0.08] dark:bg-[#0E141D] dark:text-slate-200 dark:hover:bg-white/[0.06]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Volver</span>
        </button>
        <EmptyDetailCard />
      </div>
    );
  }

  const isIncome = movement.type === 'income';
  const budgetShare =
    monthlyBudget > 0 ? (movement.amount / monthlyBudget) * 100 : 0;
  const spentShare =
    !isIncome && totalSpent > 0 ? (movement.amount / totalSpent) * 100 : 0;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      {/* Top action bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-white/[0.08] dark:bg-[#0E141D] dark:text-slate-200 dark:hover:bg-white/[0.06]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Volver</span>
        </button>

        {!isIncome && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setConfirmDelete(false);
                setIsEditing((prev) => !prev);
              }}
              className="inline-flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-2 text-sm font-semibold text-amber-700 transition-colors hover:bg-amber-500/20 dark:text-amber-300"
            >
              <Pencil className="h-4 w-4" aria-hidden="true" />
              <span>{isEditing ? 'Cerrar edición' : 'Editar'}</span>
            </button>

            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => {
                  setIsEditing(false);
                  setConfirmDelete(true);
                }}
                className="inline-flex items-center gap-2 rounded-lg border border-rose-500/35 bg-rose-500/10 px-4 py-2 text-sm font-semibold text-rose-700 transition-colors hover:bg-rose-500/20 dark:text-rose-300"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                <span>Eliminar</span>
              </button>
            ) : (
              <div className="flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-50 px-2.5 py-1 dark:bg-rose-950/60">
                <span className="text-xs font-medium text-rose-700 dark:text-rose-200">
                  ¿Eliminar?
                </span>
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={async () => {
                    if (isDeleting) return;
                    setIsDeleting(true);
                    setDeleteError(null);
                    try {
                      await onDeleteExpense(movement.id);
                      onBack();
                    } catch (err) {
                      setDeleteError(
                        err instanceof Error
                          ? err.message
                          : 'No se pudo eliminar el gasto.'
                      );
                    } finally {
                      setIsDeleting(false);
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded-md bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-60"
                >
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{isDeleting ? 'Borrando...' : 'Confirmar'}</span>
                </button>
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={() => setConfirmDelete(false)}
                  className="rounded-md p-1 text-slate-600 hover:text-slate-900 disabled:opacity-50 dark:text-slate-300 dark:hover:text-white"
                  aria-label="Cancelar"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {deleteError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-2 rounded-xl border border-rose-500/35 bg-rose-50 px-4 py-2.5 text-xs text-rose-700 dark:bg-rose-950/50 dark:text-rose-200"
        >
          <span>{deleteError}</span>
          <button
            type="button"
            onClick={() => setDeleteError(null)}
            aria-label="Cerrar error de eliminación"
            className="rounded p-0.5 hover:bg-rose-500/15"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Main detail card */}
      <section
        aria-labelledby="detalle-movimiento-heading"
        className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-white/[0.08] dark:bg-[#0E141D] dark:shadow-none sm:p-8"
      >
        <div className="flex items-start gap-4 border-b border-slate-200 pb-6 dark:border-white/[0.06]">
          {isIncome ? (
            <CategoryIcon type="income" size="lg" />
          ) : (
            <CategoryIcon
              type="expense"
              category={movement.category}
              size="lg"
            />
          )}

          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {isIncome
                ? 'Detalle del ingreso registrado'
                : 'Detalle del gasto registrado'}
            </p>
            <h2
              id="detalle-movimiento-heading"
              className="mt-1 font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-2xl"
            >
              {movement.description}
            </h2>
            <p
              className={`mt-3 font-mono text-3xl font-bold tracking-tight tabular-nums sm:text-4xl ${
                isIncome
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-amber-600 dark:text-amber-400'
              }`}
            >
              {isIncome
                ? `+${formatCOP(movement.amount)}`
                : formatCOP(movement.amount)}
            </p>
          </div>
        </div>

        {!isIncome && isEditing && (
          <div className="mt-4">
            <ExpenseEditInlineForm
              expense={movement}
              dataset={dataset}
              onSave={async (updated) => {
                await onEditExpense(updated);
                setIsEditing(false);
              }}
              onCancel={() => setIsEditing(false)}
            />
          </div>
        )}

        {/* Complete metadata fields */}
        <dl className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-white/[0.06] dark:bg-[#090D14]">
            <dt className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
              <Tag
                className={`h-3.5 w-3.5 ${
                  isIncome
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-amber-600 dark:text-amber-400'
                }`}
                aria-hidden="true"
              />
              <span>Categoría</span>
            </dt>
            <dd className="mt-1.5 text-sm font-semibold text-slate-900 dark:text-white">
              {movement.category}
            </dd>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-white/[0.06] dark:bg-[#090D14]">
            <dt className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
              <Calendar
                className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400"
                aria-hidden="true"
              />
              <span>Fecha</span>
            </dt>
            <dd className="mt-1.5 text-sm font-semibold text-slate-900 dark:text-white">
              {movement.fullDateLabel}
            </dd>
          </div>

          {isIncome && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-white/[0.06] dark:bg-[#090D14]">
              <dt className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                <CreditCard
                  className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400"
                  aria-hidden="true"
                />
                <span>Medio de pago</span>
              </dt>
              <dd className="mt-1.5 text-sm font-semibold text-slate-900 dark:text-white">
                {movement.paymentMethod}
              </dd>
            </div>
          )}

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-white/[0.06] dark:bg-[#090D14]">
            <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Periodo mensual
            </dt>
            <dd className="mt-1.5 text-sm font-semibold text-slate-900 dark:text-white">
              {monthLabel} · Día {movement.day} de {totalDays}
            </dd>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-white/[0.06] dark:bg-[#090D14]">
            <dt className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
              <Hash className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              <span>Referencia</span>
            </dt>
            <dd className="mt-1.5 font-mono text-sm font-semibold text-slate-700 dark:text-slate-200 uppercase">
              {movement.id}
            </dd>
          </div>
        </dl>

        {isIncome && movement.notes && (
          <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-white/[0.06] dark:bg-[#090D14]">
            <p className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
              <FileText className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              <span>Observaciones</span>
            </p>
            <p className="mt-1.5 whitespace-pre-line text-sm text-slate-700 dark:text-slate-200">
              {movement.notes}
            </p>
          </div>
        )}

        {/* Financial impact summary */}
        <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-white/[0.06] dark:bg-[#090D14]">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Impacto en el presupuesto mensual
          </p>
          <div className="mt-2 flex flex-col gap-2 text-sm text-slate-700 dark:text-slate-200 sm:flex-row sm:items-center sm:justify-between">
            <span>
              {isIncome ? 'Aporta un ' : 'Equivale al '}
              <strong
                className={`font-mono tabular-nums ${
                  isIncome
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-amber-600 dark:text-amber-400'
                }`}
              >
                {formatPercent(budgetShare)}
              </strong>{' '}
              del presupuesto disponible ({formatCOP(monthlyBudget)})
            </span>
            {!isIncome && (
              <span className="text-slate-500 dark:text-slate-400">
                {formatPercent(spentShare)} del total gastado
              </span>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
