import {
  Check,
  ChevronRight,
  Pencil,
  Plus,
  Receipt,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  ExpenseEntry,
  formatCOP,
  MonthBudgetDataset,
  MovementRecord,
} from '../data/budgetData';
import { CategoryIcon } from './CategoryIcon';
import { ExpenseEditInlineForm } from './ExpenseEditInlineForm';

interface HistoryModalProps {
  isOpen: boolean;
  monthLabel: string;
  dataset: MonthBudgetDataset;
  movements: MovementRecord[];
  hasExpenses: boolean;
  onClose: () => void;
  onSelectMovement: (movement: MovementRecord) => void;
  onRegisterExpense: () => void;
  onEditExpense: (updated: ExpenseEntry) => Promise<void> | void;
  onDeleteExpense: (expenseId: string) => Promise<void> | void;
}

type TypeFilter = 'todos' | 'gastos' | 'ingresos';

export function HistoryModal({
  isOpen,
  monthLabel,
  dataset,
  movements,
  hasExpenses,
  onClose,
  onSelectMovement,
  onRegisterExpense,
  onEditExpense,
  onDeleteExpense,
}: HistoryModalProps) {
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('todos');
  const [query, setQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setEditingId(null);
      setConfirmDeleteId(null);
      setDeletingId(null);
      setDeleteError(null);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const filteredMovements = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return movements.filter((item) => {
      const matchesType =
        typeFilter === 'todos' ||
        (typeFilter === 'ingresos' && item.type === 'income') ||
        (typeFilter === 'gastos' && item.type === 'expense');

      const matchesQuery =
        normalized.length === 0 ||
        item.description.toLowerCase().includes(normalized) ||
        item.category.toLowerCase().includes(normalized) ||
        item.fullDateLabel.toLowerCase().includes(normalized);

      return matchesType && matchesQuery;
    });
  }, [movements, typeFilter, query]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="historial-modal-title"
      onClick={onClose}
    >
      <div
        className="flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-white/[0.1] dark:bg-[#0E141D]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4 dark:border-white/[0.08] sm:px-6">
          <div>
            <h2
              id="historial-modal-title"
              className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white sm:text-xl"
            >
              Movimientos · {monthLabel}
            </h2>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400 sm:text-sm">
              {movements.length === 0
                ? 'Aún no hay movimientos registrados este mes'
                : `${movements.length} movimientos registrados en orden cronológico`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar historial"
            className="rounded-lg border border-slate-200 bg-slate-100 p-2 text-slate-600 transition-colors hover:bg-slate-200 hover:text-slate-900 dark:border-white/[0.08] dark:bg-[#141C27] dark:text-slate-300 dark:hover:bg-white/[0.08] dark:hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Empty state when no expenses exist */}
        {!hasExpenses && movements.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <div
              className="flex h-12 w-12 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 text-slate-600 dark:border-white/[0.08] dark:bg-[#090D14] dark:text-slate-300"
              aria-hidden="true"
            >
              <Receipt className="h-5 w-5" />
            </div>
            <h3 className="mt-4 font-display text-lg font-bold text-slate-900 dark:text-white">
              Tus gastos van a vivir aquí
            </h3>
            <p className="mt-1 max-w-sm text-sm text-slate-600 dark:text-slate-400">
              Cada vez que pagues algo, lo registras y aparece en esta lista
            </p>
            <button
              type="button"
              onClick={onRegisterExpense}
              className="mt-6 inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-violet-600 px-5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-violet-500"
            >
              <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Registrar gasto</span>
            </button>
          </div>
        ) : (
          <>
            {/* Filter & Search Bar */}
            <div className="flex flex-col gap-3 border-b border-slate-200 bg-slate-50 px-5 py-3.5 dark:border-white/[0.06] dark:bg-[#0B1018] sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <div
                className="inline-flex self-start rounded-lg border border-slate-200 bg-white p-1 dark:border-white/[0.08] dark:bg-[#141C27]"
                role="group"
                aria-label="Filtrar por tipo de movimiento"
              >
                {(
                  [
                    { id: 'todos', label: 'Todos' },
                    { id: 'gastos', label: 'Gastos' },
                    { id: 'ingresos', label: 'Ingresos' },
                  ] as const
                ).map((tab) => {
                  const active = typeFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setTypeFilter(tab.id)}
                      aria-pressed={active}
                      className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-slate-950'
                          : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              <div className="relative w-full sm:w-64">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Buscar descripción o fecha..."
                  aria-label="Buscar en el historial"
                  className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-amber-500/60 focus:outline-none dark:border-white/[0.08] dark:bg-[#090D14] dark:text-white dark:placeholder:text-slate-500"
                />
              </div>
            </div>

            {deleteError && (
              <div
                role="alert"
                className="mx-5 mt-3 flex items-center justify-between gap-2 rounded-xl border border-rose-500/35 bg-rose-50 px-3.5 py-2 text-xs text-rose-700 dark:bg-rose-950/50 dark:text-rose-200 sm:mx-6"
              >
                <span>{deleteError}</span>
                <button
                  type="button"
                  onClick={() => setDeleteError(null)}
                  aria-label="Cerrar error"
                  className="rounded p-0.5 hover:bg-rose-500/15"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            )}

            {/* Scrollable List */}
            <div className="flex-1 overflow-y-auto px-5 py-2 sm:px-6">
              {filteredMovements.length > 0 ? (
                <ul className="divide-y divide-slate-200 dark:divide-white/[0.06]">
                  {filteredMovements.map((item) => {
                    const isIncome = item.type === 'income';
                    const isEditing = !isIncome && editingId === item.id;
                    const isConfirming = !isIncome && confirmDeleteId === item.id;

                    return (
                      <li key={item.id} className="py-1.5">
                        <div className="group flex items-center justify-between gap-3 rounded-xl px-2 py-2.5 transition-colors hover:bg-slate-100/80 dark:hover:bg-white/[0.04]">
                          <button
                            type="button"
                            onClick={() => onSelectMovement(item)}
                            className="flex min-w-0 flex-1 items-center gap-3.5 text-left"
                          >
                            {isIncome ? (
                              <CategoryIcon type="income" />
                            ) : (
                              <CategoryIcon
                                type="expense"
                                category={item.category}
                              />
                            )}

                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                                {item.description}
                              </p>
                              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-500 dark:text-slate-400">
                                <span
                                  className={
                                    isIncome
                                      ? 'font-medium text-emerald-600 dark:text-emerald-400'
                                      : ''
                                  }
                                >
                                  {isIncome
                                    ? `Ingreso · ${item.category}`
                                    : item.category}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>{item.fullDateLabel}</span>
                              </div>
                            </div>
                          </button>

                          <div className="flex items-center gap-2 whitespace-nowrap shrink-0">
                            <span
                              className={`font-mono text-sm font-semibold tabular-nums sm:text-base ${
                                isIncome
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-slate-900 dark:text-white'
                              }`}
                            >
                              {isIncome
                                ? `+${formatCOP(item.amount)}`
                                : formatCOP(item.amount)}
                            </span>

                            {!isIncome && (
                              <div className="flex items-center gap-1">
                                {!isConfirming ? (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setConfirmDeleteId(null);
                                        setEditingId((prev) =>
                                          prev === item.id ? null : item.id
                                        );
                                      }}
                                      aria-label={`Editar ${item.description}`}
                                      className="rounded-md p-1.5 text-slate-500 hover:bg-amber-500/15 hover:text-amber-600 dark:text-slate-400 dark:hover:text-amber-400"
                                    >
                                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingId(null);
                                        setConfirmDeleteId(item.id);
                                      }}
                                      aria-label={`Eliminar ${item.description}`}
                                      className="rounded-md p-1.5 text-slate-500 hover:bg-rose-500/15 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                    </button>
                                  </>
                                ) : (
                                  <div className="flex items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-50 px-1.5 py-0.5 dark:bg-rose-950/50">
                                    <button
                                      type="button"
                                      disabled={deletingId === item.id}
                                      onClick={async () => {
                                        setDeletingId(item.id);
                                        setDeleteError(null);
                                        try {
                                          await onDeleteExpense(item.id);
                                          setConfirmDeleteId(null);
                                        } catch (err) {
                                          setDeleteError(
                                            err instanceof Error
                                              ? err.message
                                              : 'No se pudo eliminar el gasto.'
                                          );
                                        } finally {
                                          setDeletingId(null);
                                        }
                                      }}
                                      className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-500/20 disabled:opacity-50 dark:text-rose-200"
                                    >
                                      <Check className="h-3 w-3" aria-hidden="true" />
                                      <span>{deletingId === item.id ? '...' : 'Borrar'}</span>
                                    </button>
                                    <button
                                      type="button"
                                      disabled={deletingId === item.id}
                                      onClick={() => setConfirmDeleteId(null)}
                                      aria-label="Cancelar eliminación"
                                      className="rounded p-0.5 text-slate-500 hover:text-slate-900 disabled:opacity-50 dark:text-slate-300 dark:hover:text-white"
                                    >
                                      <X className="h-3 w-3" aria-hidden="true" />
                                    </button>
                                  </div>
                                )}
                              </div>
                            )}

                            <button
                              type="button"
                              onClick={() => onSelectMovement(item)}
                              aria-label="Ver detalle"
                              className="rounded p-1 text-slate-400 hover:text-amber-500"
                            >
                              <ChevronRight className="h-4 w-4" aria-hidden="true" />
                            </button>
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
              ) : (
                <div className="py-12 text-center">
                  <p className="text-sm text-slate-600 dark:text-slate-300">
                    No se encontraron movimientos con los filtros actuales.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setTypeFilter('todos');
                      setQuery('');
                    }}
                    className="mt-3 rounded-lg border border-slate-200 bg-slate-100 px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-200 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10"
                  >
                    Restablecer filtros
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
