import {
  AlertCircle,
  CalendarClock,
  Check,
  CheckCircle2,
  Pencil,
  PiggyBank,
  Plus,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import { FormEvent, useState } from 'react';
import {
  formatCOP,
  formatCOPCompact,
  formatThousandsDots,
  getLocalTodayISO,
  INVESTMENT_TYPES,
  InvestmentEntry,
  InvestmentType,
} from '../data/budgetData';

interface InvestmentsSectionProps {
  investments: InvestmentEntry[];
  onCreateInvestment: (entry: InvestmentEntry) => Promise<void> | void;
  onUpdateInvestment: (
    entry: InvestmentEntry,
    markFinalizedOnly?: boolean
  ) => Promise<void> | void;
  onDeleteInvestment: (investmentId: string) => Promise<void> | void;
}

function getDefaultDates(): { startDate: string; returnDate: string } {
  const now = new Date();
  const start = getLocalTodayISO();
  const sixMonths = new Date(now);
  sixMonths.setMonth(sixMonths.getMonth() + 6);
  const ret = `${sixMonths.getFullYear()}-${String(
    sixMonths.getMonth() + 1
  ).padStart(2, '0')}-${String(sixMonths.getDate()).padStart(2, '0')}`;
  return { startDate: start, returnDate: ret };
}

export function InvestmentsSection({
  investments,
  onCreateInvestment,
  onUpdateInvestment,
  onDeleteInvestment,
}: InvestmentsSectionProps) {
  const defaults = getDefaultDates();
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<InvestmentEntry | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmFinalizeId, setConfirmFinalizeId] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [type, setType] = useState<InvestmentType>('Ahorro programado');
  const [investedDigits, setInvestedDigits] = useState('');
  const [monthlyDigits, setMonthlyDigits] = useState('');
  const [returnDigits, setReturnDigits] = useState('');
  const [startDate, setStartDate] = useState(defaults.startDate);
  const [returnDate, setReturnDate] = useState(defaults.returnDate);
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const openCreateForm = () => {
    const freshDates = getDefaultDates();
    setEditingItem(null);
    setTitle('');
    setType('Ahorro programado');
    setInvestedDigits('');
    setMonthlyDigits('');
    setReturnDigits('');
    setStartDate(freshDates.startDate);
    setReturnDate(freshDates.returnDate);
    setNotes('');
    setFormError(null);
    setIsFormOpen(true);
  };

  const openEditForm = (item: InvestmentEntry) => {
    setEditingItem(item);
    setTitle(item.title);
    setType(item.type);
    setInvestedDigits(String(Math.round(item.investedAmount)));
    setMonthlyDigits(String(Math.round(item.monthlyContribution)));
    setReturnDigits(String(Math.round(item.expectedReturnAmount)));
    setStartDate(item.startDate);
    setReturnDate(item.returnDate);
    setNotes(item.notes ?? '');
    setFormError(null);
    setIsFormOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const trimmedTitle = title.trim();
    const investedAmount = Number(investedDigits || '0');
    const monthlyContribution = Number(monthlyDigits || '0');
    const expectedReturnAmount = Number(returnDigits || '0');

    if (trimmedTitle.length < 2) {
      setFormError('Escribe un nombre para tu inversión o ahorro programado.');
      return;
    }
    if (investedAmount <= 0 && monthlyContribution <= 0) {
      setFormError(
        'Ingresa un capital inicial o un aporte mensual mayor a $0 COP.'
      );
      return;
    }
    if (!startDate || !returnDate) {
      setFormError('Selecciona las fechas de inicio y retorno.');
      return;
    }
    if (returnDate < startDate) {
      setFormError('La fecha de retorno debe ser igual o posterior al inicio.');
      return;
    }

    setIsSaving(true);
    try {
      if (editingItem) {
        await onUpdateInvestment({
          ...editingItem,
          title: trimmedTitle,
          type,
          investedAmount,
          monthlyContribution,
          expectedReturnAmount,
          startDate,
          returnDate,
          notes: notes.trim() || undefined,
        });
      } else {
        await onCreateInvestment({
          id: `inv-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
          title: trimmedTitle,
          type,
          investedAmount,
          monthlyContribution,
          expectedReturnAmount,
          startDate,
          returnDate,
          status: 'Activa',
          notes: notes.trim() || undefined,
          createdAt: Date.now(),
        });
      }
      setIsFormOpen(false);
      setEditingItem(null);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'No se pudo guardar la inversión.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const activeInvestments = investments.filter((i) => i.status === 'Activa');
  const totalInvested = activeInvestments.reduce(
    (sum, i) => sum + i.investedAmount,
    0
  );
  const totalMonthlyContrib = activeInvestments.reduce(
    (sum, i) => sum + i.monthlyContribution,
    0
  );
  const totalExpectedGain = activeInvestments.reduce(
    (sum, i) => sum + i.expectedReturnAmount,
    0
  );

  return (
    <section
      aria-labelledby="inversiones-heading"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition-colors dark:border-white/[0.08] dark:bg-[#0E141D] dark:shadow-none sm:p-6"
    >
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-500/15 text-teal-600 dark:text-teal-400">
            <PiggyBank className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2
              id="inversiones-heading"
              className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white"
            >
              Inversiones y ahorros programados
            </h2>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400 sm:text-sm">
              Controla tus ahorros mensuales, fechas de retorno y ganancia esperada
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={openCreateForm}
          className="inline-flex h-10 items-center justify-center gap-2 self-start rounded-xl bg-teal-600 px-4 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-teal-500 sm:self-auto sm:text-sm"
        >
          <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Nueva inversión</span>
        </button>
      </div>

      {actionError && (
        <div
          role="alert"
          className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-rose-500/35 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 dark:bg-rose-950/50 dark:text-rose-200"
        >
          <span>{actionError}</span>
          <button
            type="button"
            onClick={() => setActionError(null)}
            aria-label="Cerrar error de inversión"
            className="rounded p-0.5 hover:bg-rose-500/15"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-white/[0.07] dark:bg-[#090D14]">
          <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
            Capital activo invertido
          </p>
          <p className="mt-1 font-mono text-lg font-bold text-slate-900 dark:text-white tabular-nums">
            {formatCOP(totalInvested)}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-white/[0.07] dark:bg-[#090D14]">
          <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
            Aporte mensual programado
          </p>
          <p className="mt-1 font-mono text-lg font-bold text-amber-600 dark:text-amber-400 tabular-nums">
            {formatCOP(totalMonthlyContrib)}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-white/[0.07] dark:bg-[#090D14]">
          <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
            Ganancia proyectada a obtener
          </p>
          <p className="mt-1 font-mono text-lg font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
            +{formatCOP(totalExpectedGain)}
          </p>
        </div>
      </div>

      {/* Create/Edit Investment Form */}
      {isFormOpen && (
        <form
          onSubmit={handleSubmit}
          className="mt-5 space-y-4 rounded-xl border border-teal-500/40 bg-slate-50 p-4 dark:bg-[#090D14] sm:p-5"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              {editingItem
                ? 'Editar inversión o ahorro'
                : 'Registrar nueva inversión / ahorro'}
            </h3>
            <button
              type="button"
              onClick={() => setIsFormOpen(false)}
              aria-label="Cerrar formulario de inversión"
              className="rounded-md p-1 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="inv-title"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Nombre o meta *
              </label>
              <input
                id="inv-title"
                type="text"
                maxLength={100}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ej. Ahorro programado hogar, CDT 6 meses"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-teal-500 focus:outline-none dark:border-white/[0.1] dark:bg-[#0E141D] dark:text-white"
              />
            </div>

            <div>
              <label
                htmlFor="inv-type"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Tipo
              </label>
              <select
                id="inv-type"
                value={type}
                onChange={(e) => setType(e.target.value as InvestmentType)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-teal-500 focus:outline-none dark:border-white/[0.1] dark:bg-[#0E141D] dark:text-white"
              >
                {INVESTMENT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="inv-initial"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Capital inicial (COP)
              </label>
              <input
                id="inv-initial"
                type="text"
                inputMode="numeric"
                value={formatThousandsDots(investedDigits)}
                onChange={(e) =>
                  setInvestedDigits(e.target.value.replace(/\D/g, '').slice(0, 10))
                }
                placeholder="500.000"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-teal-500 focus:outline-none dark:border-white/[0.1] dark:bg-[#0E141D] dark:text-white"
              />
            </div>

            <div>
              <label
                htmlFor="inv-monthly"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Aporte mensual programado (COP)
              </label>
              <input
                id="inv-monthly"
                type="text"
                inputMode="numeric"
                value={formatThousandsDots(monthlyDigits)}
                onChange={(e) =>
                  setMonthlyDigits(e.target.value.replace(/\D/g, '').slice(0, 9))
                }
                placeholder="200.000"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-teal-500 focus:outline-none dark:border-white/[0.1] dark:bg-[#0E141D] dark:text-white"
              />
            </div>

            <div>
              <label
                htmlFor="inv-gain"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Valor a ganar / rendimiento esperado (COP)
              </label>
              <input
                id="inv-gain"
                type="text"
                inputMode="numeric"
                value={formatThousandsDots(returnDigits)}
                onChange={(e) =>
                  setReturnDigits(e.target.value.replace(/\D/g, '').slice(0, 9))
                }
                placeholder="85.000"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-teal-500 focus:outline-none dark:border-white/[0.1] dark:bg-[#0E141D] dark:text-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label
                  htmlFor="inv-start"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  Fecha inicio *
                </label>
                <input
                  id="inv-start"
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-teal-500 focus:outline-none dark:border-white/[0.1] dark:bg-[#0E141D] dark:text-white dark:[color-scheme:dark]"
                />
              </div>
              <div>
                <label
                  htmlFor="inv-return"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  Fecha retorno *
                </label>
                <input
                  id="inv-return"
                  type="date"
                  value={returnDate}
                  onChange={(e) => setReturnDate(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-teal-500 focus:outline-none dark:border-white/[0.1] dark:bg-[#0E141D] dark:text-white dark:[color-scheme:dark]"
                />
              </div>
            </div>
          </div>

          <div>
            <label
              htmlFor="inv-notes"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
            >
              Notas o entidad (opcional)
            </label>
            <input
              id="inv-notes"
              type="text"
              maxLength={300}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ej. Tasa 11% EA en cuenta de ahorros o CDT"
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-teal-500 focus:outline-none dark:border-white/[0.1] dark:bg-[#0E141D] dark:text-white"
            />
          </div>

          {formError && (
            <p className="flex items-center gap-1.5 text-xs font-medium text-rose-600 dark:text-rose-400">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{formError}</span>
            </p>
          )}

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={isSaving}
              onClick={() => setIsFormOpen(false)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:bg-[#141C27] dark:text-slate-200"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-500 disabled:opacity-60"
            >
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {isSaving
                  ? 'Guardando...'
                  : editingItem
                    ? 'Guardar cambios'
                    : 'Guardar inversión'}
              </span>
            </button>
          </div>
        </form>
      )}

      {/* Investments List */}
      {investments.length === 0 ? (
        <div className="mt-5 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-5 py-7 text-center dark:border-white/[0.1] dark:bg-[#090D14]">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
            Aún no tienes inversiones ni ahorros programados
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Crea un ahorro mensual, CDT o meta financiera para hacer seguimiento a tu fecha de retorno y ganancia.
          </p>
        </div>
      ) : (
        <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-2">
          {investments.map((item) => {
            const isFinalized = item.status === 'Finalizada';
            return (
              <div
                key={item.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-white/[0.08] dark:bg-[#090D14]"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span
                        className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                          isFinalized
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'bg-teal-500/15 text-teal-700 dark:text-teal-300'
                        }`}
                      >
                        {isFinalized ? 'Finalizada' : item.type}
                      </span>
                      <h3 className="mt-1.5 font-display text-sm font-bold text-slate-900 dark:text-white">
                        {item.title}
                      </h3>
                    </div>

                    <div className="flex items-center gap-1">
                      {!isFinalized && (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditForm(item)}
                            aria-label={`Editar inversión ${item.title}`}
                            title="Editar inversión"
                            className="rounded-md p-1.5 text-slate-500 hover:bg-amber-500/15 hover:text-amber-600 dark:text-slate-400 dark:hover:text-amber-400"
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>

                          {confirmFinalizeId === item.id ? (
                            <div className="flex items-center gap-1 rounded-md border border-emerald-500/35 bg-emerald-50 px-1.5 py-0.5 dark:bg-emerald-950/50">
                              <button
                                type="button"
                                disabled={busyId === item.id}
                                onClick={async () => {
                                  setBusyId(item.id);
                                  setActionError(null);
                                  try {
                                    await onUpdateInvestment(item, true);
                                    setConfirmFinalizeId(null);
                                  } catch (err) {
                                    setActionError(
                                      err instanceof Error
                                        ? err.message
                                        : 'No se pudo finalizar la inversión.'
                                    );
                                  } finally {
                                    setBusyId(null);
                                  }
                                }}
                                className="text-[11px] font-semibold text-emerald-700 disabled:opacity-50 dark:text-emerald-300"
                              >
                                {busyId === item.id ? '...' : 'Finalizar'}
                              </button>
                              <button
                                type="button"
                                disabled={busyId === item.id}
                                onClick={() => setConfirmFinalizeId(null)}
                                aria-label="Cancelar finalización"
                                className="text-slate-500 disabled:opacity-50"
                              >
                                <X className="h-3 w-3" aria-hidden="true" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmDeleteId(null);
                                setConfirmFinalizeId(item.id);
                              }}
                              aria-label={`Marcar como finalizada ${item.title}`}
                              title="Marcar como finalizada"
                              className="rounded-md p-1.5 text-slate-500 hover:bg-emerald-500/15 hover:text-emerald-600 dark:text-slate-400 dark:hover:text-emerald-400"
                            >
                              <CheckCircle2
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                            </button>
                          )}
                        </>
                      )}

                      {confirmDeleteId === item.id ? (
                        <div className="flex items-center gap-1 rounded-md border border-rose-500/35 bg-rose-50 px-1.5 py-0.5 dark:bg-rose-950/50">
                          <button
                            type="button"
                            disabled={busyId === item.id}
                            onClick={async () => {
                              setBusyId(item.id);
                              setActionError(null);
                              try {
                                await onDeleteInvestment(item.id);
                                setConfirmDeleteId(null);
                              } catch (err) {
                                setActionError(
                                  err instanceof Error
                                    ? err.message
                                    : 'No se pudo eliminar la inversión.'
                                );
                              } finally {
                                setBusyId(null);
                              }
                            }}
                            className="text-[11px] font-semibold text-rose-700 disabled:opacity-50 dark:text-rose-200"
                          >
                            {busyId === item.id ? '...' : 'Borrar'}
                          </button>
                          <button
                            type="button"
                            disabled={busyId === item.id}
                            onClick={() => setConfirmDeleteId(null)}
                            aria-label="Cancelar eliminación"
                            className="text-slate-500 disabled:opacity-50"
                          >
                            <X className="h-3 w-3" aria-hidden="true" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmFinalizeId(null);
                            setConfirmDeleteId(item.id);
                          }}
                          aria-label={`Eliminar inversión ${item.title}`}
                          title="Eliminar inversión"
                          className="rounded-md p-1.5 text-slate-500 hover:bg-rose-500/15 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>

                  {item.notes && (
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {item.notes}
                    </p>
                  )}
                </div>

                <div className="mt-3 grid grid-cols-3 gap-2 border-t border-slate-200 pt-3 text-xs dark:border-white/[0.06]">
                  <div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Invertido
                    </p>
                    <p className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                      {formatCOPCompact(item.investedAmount)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Aporte/mes
                    </p>
                    <p className="font-mono font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
                      {formatCOPCompact(item.monthlyContribution)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      A ganar
                    </p>
                    <p className="inline-flex items-center gap-1 font-mono font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                      <TrendingUp className="h-3 w-3" aria-hidden="true" />
                      +{formatCOPCompact(item.expectedReturnAmount)}
                    </p>
                  </div>
                </div>

                <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                  <span>Inicio: {item.startDate}</span>
                  <span className="inline-flex items-center gap-1 font-medium text-slate-700 dark:text-slate-300">
                    <CalendarClock className="h-3 w-3 text-teal-500" aria-hidden="true" />
                    Retorno: {item.returnDate}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
