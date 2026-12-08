import { ArrowRight, Check, Pencil, Plus, Receipt, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import {
  ExpenseCategory,
  ExpenseEntry,
  formatCOPCompact,
  MonthBudgetDataset,
  MovementRecord,
} from '../data/budgetData';
import { CategoryIcon } from './CategoryIcon';
import { ExpenseEditInlineForm } from './ExpenseEditInlineForm';

interface RecentMovementsProps {
  movements: MovementRecord[];
  dataset: MonthBudgetDataset;
  hasExpenses: boolean;
  highlightedCategory: ExpenseCategory | null;
  onViewAll: () => void;
  onSelectMovement: (movement: MovementRecord) => void;
  onRegisterExpense: () => void;
  onEditExpense: (updated: ExpenseEntry) => Promise<void> | void;
  onDeleteExpense: (expenseId: string) => Promise<void> | void;
}

export function RecentMovements({
  movements,
  dataset,
  hasExpenses,
  highlightedCategory,
  onViewAll,
  onSelectMovement,
  onRegisterExpense,
  onEditExpense,
  onDeleteExpense,
}: RecentMovementsProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const handleConfirmDelete = async (expenseId: string) => {
    setDeletingId(expenseId);
    setDeleteError(null);
    try {
      await onDeleteExpense(expenseId);
      setConfirmDeleteId(null);
    } catch (err) {
      setDeleteError(
        err instanceof Error ? err.message : 'No se pudo eliminar el gasto.'
      );
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <section
      aria-labelledby="ultimos-movimientos-heading"
      className="flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition-colors dark:border-white/[0.08] dark:bg-[#0E141D] dark:shadow-none sm:p-6"
    >
      <div className="flex items-center justify-between gap-4">
        <h2
          id="ultimos-movimientos-heading"
          className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white"
        >
          {hasExpenses ? 'Últimos movimientos' : 'Movimientos'}
        </h2>

        <button
          type="button"
          onClick={onViewAll}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-600 transition-colors hover:text-amber-500 dark:text-amber-400 dark:hover:text-amber-300 whitespace-nowrap shrink-0"
        >
          <span>Ver todo</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      {deleteError && (
        <div
          role="alert"
          className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-rose-500/35 bg-rose-50 px-3.5 py-2 text-xs text-rose-700 dark:bg-rose-950/50 dark:text-rose-200"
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

      {!hasExpenses ? (
        <div className="flex flex-1 flex-col items-center justify-center py-8 text-center">
          <div
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 text-slate-600 dark:border-white/[0.08] dark:bg-[#090D14] dark:text-slate-300"
            aria-hidden="true"
          >
            <Receipt className="h-5 w-5" />
          </div>
          <h3 className="mt-3.5 font-display text-base font-bold text-slate-900 dark:text-white">
            Tus gastos van a vivir aquí
          </h3>
          <p className="mt-1 max-w-xs text-sm text-slate-600 dark:text-slate-400">
            Cada vez que pagues algo, lo registras y aparece en esta lista
          </p>
          <button
            type="button"
            onClick={onRegisterExpense}
            className="mt-5 inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-violet-500"
          >
            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Registrar gasto</span>
          </button>

          {movements.length > 0 && (
            <ul className="mt-6 w-full divide-y divide-slate-200 border-t border-slate-200 pt-2 text-left dark:divide-white/[0.06] dark:border-white/[0.06]">
              {movements.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => onSelectMovement(item)}
                    className="flex w-full items-center justify-between gap-3 rounded-lg px-2 py-2.5 text-left transition-colors hover:bg-slate-100/80 dark:hover:bg-white/[0.04]"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <CategoryIcon type="income" size="sm" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                          {item.category}
                        </p>
                        <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                          {item.dateLabel} · Ingreso · {item.description}
                        </p>
                      </div>
                    </div>
                    <span className="font-mono text-sm font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums whitespace-nowrap shrink-0">
                      +{formatCOPCompact(item.amount)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <ul className="mt-4 divide-y divide-slate-200 dark:divide-white/[0.06]">
          {movements.map((item) => {
            const isIncome = item.type === 'income';
            const isDimmed =
              highlightedCategory !== null &&
              (isIncome || item.category !== highlightedCategory);
            const isEditing = !isIncome && editingId === item.id;
            const isConfirmingDelete = !isIncome && confirmDeleteId === item.id;

            return (
              <li
                key={item.id}
                className={`py-1.5 transition-opacity duration-150 ${
                  isDimmed ? 'opacity-35' : 'opacity-100'
                }`}
              >
                <div className="flex items-center justify-between gap-2 rounded-lg px-2 py-2 transition-colors hover:bg-slate-100/80 dark:hover:bg-white/[0.04]">
                  <button
                    type="button"
                    onClick={() => onSelectMovement(item)}
                    className="flex min-w-0 flex-1 items-center gap-3.5 text-left"
                  >
                    {isIncome ? (
                      <CategoryIcon type="income" size="sm" />
                    ) : (
                      <CategoryIcon
                        type="expense"
                        category={item.category}
                        size="sm"
                      />
                    )}

                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                        {item.category}
                      </p>
                      <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                        {isIncome
                          ? `${item.dateLabel} · Ingreso · ${item.description}`
                          : item.description}
                      </p>
                    </div>
                  </button>

                  <div className="flex items-center gap-2 whitespace-nowrap shrink-0">
                    <span className="hidden text-xs text-slate-500 dark:text-slate-400 tabular-nums sm:inline">
                      {item.dateLabel}
                    </span>
                    <span
                      className={`text-right font-mono text-sm font-semibold tabular-nums ${
                        isIncome
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      {isIncome
                        ? `+${formatCOPCompact(item.amount)}`
                        : formatCOPCompact(item.amount)}
                    </span>

                    {!isIncome && (
                      <div className="flex items-center gap-1 pl-1">
                        {!isConfirmingDelete ? (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmDeleteId(null);
                                setEditingId((prev) =>
                                  prev === item.id ? null : item.id
                                );
                              }}
                              aria-label={`Editar gasto ${item.description}`}
                              title="Editar gasto"
                              className="rounded-md p-1.5 text-slate-500 transition-colors hover:bg-amber-500/15 hover:text-amber-600 dark:text-slate-400 dark:hover:text-amber-400"
                            >
                              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(null);
                                setConfirmDeleteId(item.id);
                              }}
                              aria-label={`Eliminar gasto ${item.description}`}
                              title="Eliminar gasto"
                              className="rounded-md p-1.5 text-slate-500 transition-colors hover:bg-rose-500/15 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </>
                        ) : (
                          <div className="flex items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-50 px-1.5 py-0.5 dark:bg-rose-950/50">
                            <button
                              type="button"
                              disabled={deletingId === item.id}
                              onClick={() => void handleConfirmDelete(item.id)}
                              aria-label="Confirmar eliminación"
                              className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-500/20 dark:text-rose-200"
                            >
                              <Check className="h-3 w-3" aria-hidden="true" />
                              <span>Borrar</span>
                            </button>
                            <button
                              type="button"
                              disabled={deletingId === item.id}
                              onClick={() => setConfirmDeleteId(null)}
                              aria-label="Cancelar eliminación"
                              className="rounded p-0.5 text-slate-500 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                            >
                              <X className="h-3 w-3" aria-hidden="true" />
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {isEditing && (
                  <ExpenseEditInlineForm
                    expense={item}
                    dataset={dataset}
                    onSave={async (updated) => {
                      await onEditExpense(updated);
                      setEditingId(null);
                    }}
                    onCancel={() => setEditingId(null)}
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
