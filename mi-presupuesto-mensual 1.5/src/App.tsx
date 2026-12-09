/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import {
  AlertTriangle,
  Bot,
  Calendar,
  CheckCircle2,
  ChevronDown,
  FileDown,
  KeyRound,
  LogOut,
  Moon,
  Sun,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AssistantActionBadge,
  AssistantBudgetContext,
  AssistantDrawer,
  DeletedExpenseCommand,
  RegisteredExpenseConfirmation,
  UpdatedExpenseCommand,
} from './components/AssistantDrawer';
import {
  AuthScreen,
  consumePendingRegistrationName,
} from './components/AuthScreen';
import { ChangePasswordModal } from './components/ChangePasswordModal';
import { CategoryBreakdown } from './components/CategoryBreakdown';
import { CreditCardsSection } from './components/CreditCardsSection';
import { DailyExpensesChart } from './components/DailyExpensesChart';
import {
  EmptyDetailCard,
  ExpenseDetailScreen,
} from './components/ExpenseDetailScreen';
import { HistoryModal } from './components/HistoryModal';
import { InvestmentsSection } from './components/InvestmentsSection';
import { MonthlySummary } from './components/MonthlySummary';
import { MonthSetupModal } from './components/MonthSetupModal';
import { NewExpenseScreen } from './components/NewExpenseScreen';
import { NewIncomeScreen } from './components/NewIncomeScreen';
import { RecentMovements } from './components/RecentMovements';
import {
  buildIsoDateForMonth,
  computeMonthSummary,
  createEmptyDatasets,
  CreditCardEntry,
  ExpenseCategory,
  ExpenseEntry,
  formatCOP,
  formatDateFromISO,
  getLocalTodayISO,
  getMonthIdFromIso,
  IncomeEntry,
  InvestmentEntry,
  MONTH_DEFINITIONS,
  MonthBudgetDataset,
  MonthId,
  MovementRecord,
} from './data/budgetData';
import { auth } from './firebase';
import {
  createCreditCardDoc,
  createExpenseDoc,
  createIncomeDoc,
  createInvestmentDoc,
  deleteCreditCardDoc,
  deleteExpenseDoc,
  deleteInvestmentDoc,
  ensureUserProfile,
  MonthConfigDoc,
  saveMonthConfig,
  saveUserDisplayName,
  saveUserThemePreference,
  subscribeToUserBudgetData,
  updateCreditCardDoc,
  updateExpenseDoc,
  updateInvestmentDoc,
} from './services/budgetFirestore';
import {
  exportAnnualReportPDF,
  exportMonthlyReportPDF,
} from './utils/pdfReports';

type ScreenView = 'dashboard' | 'detail' | 'create-expense' | 'create-income';
type ThemeMode = 'dark' | 'light';

const THEME_STORAGE_KEY = 'mi_presupuesto_theme';

function readStoredTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // ignore storage errors
  }
  return 'dark';
}

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(readStoredTheme);
  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [isDataReady, setIsDataReady] = useState(false);
  const [isFirstTimeAccount, setIsFirstTimeAccount] = useState(false);
  const [isSavingMonthSetup, setIsSavingMonthSetup] = useState(false);

  const [monthConfigs, setMonthConfigs] = useState<MonthConfigDoc[]>([]);
  const [allExpenses, setAllExpenses] = useState<ExpenseEntry[]>([]);
  const [allIncomes, setAllIncomes] = useState<IncomeEntry[]>([]);
  const [investments, setInvestments] = useState<InvestmentEntry[]>([]);
  const [creditCards, setCreditCards] = useState<CreditCardEntry[]>([]);

  const [selectedMonthId, setSelectedMonthId] =
    useState<MonthId>('diciembre-2026');
  const [highlightedCategory, setHighlightedCategory] =
    useState<ExpenseCategory | null>(null);

  const [screen, setScreen] = useState<ScreenView>('dashboard');
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isAssistantOpen, setIsAssistantOpen] = useState(false);
  const [isExportMenuOpen, setIsExportMenuOpen] = useState(false);
  const [isChangePasswordOpen, setIsChangePasswordOpen] = useState(false);
  const [userName, setUserName] = useState('Usuario');
  const [reopenHistoryOnBack, setReopenHistoryOnBack] = useState(false);
  const [selectedMovementId, setSelectedMovementId] = useState<string | null>(
    null
  );
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);
  const [monthSetupError, setMonthSetupError] = useState<string | null>(null);

  const exportMenuRef = useRef<HTMLDivElement | null>(null);
  const nameSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Apply Dark/Light class to <html> and persist in localStorage
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  // Close PDF export dropdown on outside click
  useEffect(() => {
    if (!isExportMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        exportMenuRef.current &&
        !exportMenuRef.current.contains(e.target as Node)
      ) {
        setIsExportMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    return () => window.removeEventListener('mousedown', onPointerDown);
  }, [isExportMenuOpen]);

  // Firebase Auth & Firestore per-user subscription
  useEffect(() => {
    let unsubData: (() => void) | null = null;

    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      if (unsubData) {
        unsubData();
        unsubData = null;
      }

      if (nameSaveTimerRef.current) {
        clearTimeout(nameSaveTimerRef.current);
        nameSaveTimerRef.current = null;
      }

      // Immediately clear previous account state to guarantee isolation
      setMonthConfigs([]);
      setAllExpenses([]);
      setAllIncomes([]);
      setInvestments([]);
      setCreditCards([]);
      setSelectedMovementId(null);
      setHighlightedCategory(null);
      setSavedNotice(null);
      setErrorNotice(null);
      setMonthSetupError(null);
      setIsHistoryOpen(false);
      setIsAssistantOpen(false);
      setIsChangePasswordOpen(false);
      setScreen('dashboard');

      if (!user) {
        setAuthUser(null);
        setIsDataReady(false);
        setIsFirstTimeAccount(false);
        setAuthReady(true);
        return;
      }

      setAuthUser(user);
      setIsDataReady(false);
      setAuthReady(true);

      const pendingRegName = consumePendingRegistrationName();
      const fallbackName =
        pendingRegName ||
        user.displayName?.trim() ||
        user.email?.split('@')[0] ||
        'Usuario';
      setUserName(fallbackName);

      try {
        const { isNewUser, profile } = await ensureUserProfile({
          uid: user.uid,
          displayName: fallbackName,
          email: user.email || '',
          themePreference: readStoredTheme(),
        });
        const resolvedName = pendingRegName || profile.displayName;
        setUserName(resolvedName);
        if (pendingRegName && profile.displayName !== pendingRegName) {
          saveUserDisplayName(user.uid, pendingRegName).catch(() => {});
        }
        if (profile.themePreference === 'light' || profile.themePreference === 'dark') {
          setTheme(profile.themePreference);
        }
        setIsFirstTimeAccount(isNewUser);
      } catch {
        setErrorNotice('No se pudo cargar tu perfil completo. Verifica tu conexión.');
      }

      unsubData = subscribeToUserBudgetData(user.uid, {
        onMonthConfigs: setMonthConfigs,
        onExpenses: setAllExpenses,
        onIncomes: setAllIncomes,
        onInvestments: setInvestments,
        onCreditCards: setCreditCards,
        onInitialReady: () => setIsDataReady(true),
        onError: () => {
          setErrorNotice(
            'Error al sincronizar datos con la nube. Verifica tus permisos o conexión.'
          );
          setIsDataReady(true);
        },
      });
    });

    return () => {
      unsubAuth();
      if (unsubData) unsubData();
      if (nameSaveTimerRef.current) {
        clearTimeout(nameSaveTimerRef.current);
        nameSaveTimerRef.current = null;
      }
    };
  }, []);

  // Build reactive per-month datasets from Firestore records (starts completely empty)
  const datasetsByMonth = useMemo(() => {
    const base = createEmptyDatasets();

    for (const cfg of monthConfigs) {
      if (base[cfg.monthId]) {
        base[cfg.monthId].monthlyBudget = cfg.monthlyBudget;
        base[cfg.monthId].configured = cfg.configured;
      }
    }

    for (const exp of allExpenses) {
      const mId =
        exp.monthId && base[exp.monthId]
          ? exp.monthId
          : getMonthIdFromIso(exp.isoDate || '') ?? 'diciembre-2026';
      base[mId].expenses.push(exp);
    }

    for (const inc of allIncomes) {
      const mId =
        inc.monthId && base[inc.monthId]
          ? inc.monthId
          : getMonthIdFromIso(inc.isoDate) ?? 'diciembre-2026';
      base[mId].incomes.push(inc);
    }

    return base;
  }, [monthConfigs, allExpenses, allIncomes]);

  const dataset = datasetsByMonth[selectedMonthId];
  const hasExpenses = dataset.expenses.length > 0;
  const needsMonthSetup =
    Boolean(authUser) && isDataReady && !dataset.configured;

  const summary = useMemo(
    () => computeMonthSummary(dataset, highlightedCategory),
    [dataset, highlightedCategory]
  );

  const selectedMovement = useMemo<MovementRecord | null>(() => {
    if (!selectedMovementId) return null;
    return (
      summary.chronologicalMovements.find((m) => m.id === selectedMovementId) ??
      null
    );
  }, [selectedMovementId, summary.chronologicalMovements]);

  const assistantBudgetContext = useMemo<AssistantBudgetContext>(() => {
    const todayISO = getLocalTodayISO();

    return {
      userName: userName.trim() || 'Usuario',
      monthLabel: dataset.label,
      todayISO,
      baseBudget: summary.baseBudget,
      totalIncome: summary.totalIncome,
      monthlyBudget: summary.monthlyBudget,
      totalSpent: summary.totalSpent,
      availableBalance: summary.availableBalance,
      spentPercentage: summary.spentPercentage,
      expenses: dataset.expenses.slice(0, 100).map((e) => ({
        id: e.id,
        date: e.isoDate || buildIsoDateForMonth(dataset, e.day),
        description: e.description,
        category: e.category,
        amount: e.amount,
      })),
    };
  }, [dataset, summary, userName]);

  const handleToggleTheme = () => {
    const nextTheme: ThemeMode = theme === 'dark' ? 'light' : 'dark';
    setTheme(nextTheme);
    if (authUser) {
      saveUserThemePreference(authUser.uid, nextTheme).catch(() => {});
    }
  };

  const handleChangeUserName = (nextName: string) => {
    setUserName(nextName);
    if (!authUser) return;
    const uid = authUser.uid;
    if (nameSaveTimerRef.current) clearTimeout(nameSaveTimerRef.current);
    nameSaveTimerRef.current = setTimeout(() => {
      if (nextName.trim()) {
        saveUserDisplayName(uid, nextName).catch(() => {});
      }
    }, 900);
  };

  const handleSignOut = async () => {
    if (nameSaveTimerRef.current) {
      clearTimeout(nameSaveTimerRef.current);
      nameSaveTimerRef.current = null;
    }
    await signOut(auth);
  };

  const handleSelectMonth = (monthId: MonthId) => {
    setSelectedMonthId(monthId);
    setHighlightedCategory(null);
    setSavedNotice(null);
    setErrorNotice(null);
    setIsHistoryOpen(false);
    if (screen === 'detail') {
      setScreen('dashboard');
      setSelectedMovementId(null);
    }
  };

  const handleConfirmMonthBudget = async (budget: number) => {
    if (!authUser) return;
    setIsSavingMonthSetup(true);
    setErrorNotice(null);
    setMonthSetupError(null);
    try {
      await saveMonthConfig(authUser.uid, selectedMonthId, budget);
      setIsFirstTimeAccount(false);
      setSavedNotice(
        `Presupuesto de ${dataset.label} configurado en ${formatCOP(budget)}`
      );
    } catch {
      const msg =
        'No se pudo guardar el presupuesto del mes. Verifica tu conexión o permisos e intenta de nuevo.';
      setMonthSetupError(msg);
      setErrorNotice(msg);
    } finally {
      setIsSavingMonthSetup(false);
    }
  };

  const handleUpdateBaseBudget = async (newBudget: number) => {
    if (!authUser) return;
    setErrorNotice(null);
    try {
      await saveMonthConfig(authUser.uid, selectedMonthId, newBudget);
      setSavedNotice(`Presupuesto mensual actualizado a ${formatCOP(newBudget)}`);
    } catch {
      setErrorNotice('No se pudo actualizar el presupuesto mensual.');
    }
  };

  const handleToggleCategory = (category: ExpenseCategory) => {
    setHighlightedCategory((prev) => (prev === category ? null : category));
  };

  const handleOpenDetail = (
    movement: MovementRecord,
    fromHistoryModal: boolean
  ) => {
    setSelectedMovementId(movement.id);
    setReopenHistoryOnBack(fromHistoryModal);
    setIsHistoryOpen(false);
    setScreen('detail');
  };

  const handleBackFromDetail = () => {
    setScreen('dashboard');
    if (reopenHistoryOnBack) {
      setIsHistoryOpen(true);
      setReopenHistoryOnBack(false);
    }
  };

  const handleSaveExpense = async (newEntry: ExpenseEntry) => {
    if (!authUser) return;
    const fallbackIso = buildIsoDateForMonth(dataset, newEntry.day);
    await createExpenseDoc(authUser.uid, selectedMonthId, newEntry, fallbackIso);
    setHighlightedCategory(null);
    setSavedNotice(
      `Gasto guardado: ${formatCOP(newEntry.amount)} en ${newEntry.category}`
    );
    setScreen('dashboard');
  };

  const handleEditExpense = async (updated: ExpenseEntry) => {
    if (!authUser) return;
    const targetMonth =
      (updated.isoDate && getMonthIdFromIso(updated.isoDate)) || selectedMonthId;
    await updateExpenseDoc(authUser.uid, targetMonth, updated);
    if (targetMonth !== selectedMonthId) {
      setSelectedMonthId(targetMonth);
      setHighlightedCategory(null);
    }
    setSavedNotice(
      `Gasto actualizado: "${updated.description}" por ${formatCOP(updated.amount)}`
    );
  };

  const handleDeleteExpense = async (expenseId: string) => {
    if (!authUser) return;
    const existing = allExpenses.find((e) => e.id === expenseId);
    await deleteExpenseDoc(authUser.uid, expenseId);
    if (selectedMovementId === expenseId) {
      setSelectedMovementId(null);
    }
    setSavedNotice(
      existing
        ? `Gasto eliminado: "${existing.description}" (${formatCOP(existing.amount)})`
        : 'Gasto eliminado correctamente.'
    );
  };

  const handleAssistantRegisterExpense = async (
    payload: RegisteredExpenseConfirmation
  ) => {
    if (!authUser) return;
    const isoDate = /^\d{4}-\d{2}-\d{2}$/.test(payload.date)
      ? payload.date
      : getLocalTodayISO();
    const targetMonthId = getMonthIdFromIso(isoDate) ?? selectedMonthId;
    const targetDataset = datasetsByMonth[targetMonthId] ?? dataset;
    const parsedDate = formatDateFromISO(isoDate);
    const clampedDay = Math.max(
      1,
      Math.min(targetDataset.totalDays, parsedDate.day || targetDataset.currentDay)
    );
    const prefix = targetDataset.shortMonthName.toLowerCase();
    const randSuffix = Math.random().toString(36).slice(2, 6);
    const newEntry: ExpenseEntry = {
      id: `${prefix}-${String(clampedDay).padStart(2, '0')}-${Date.now()
        .toString(36)
        .slice(-4)}-${randSuffix}`,
      type: 'expense',
      monthId: targetMonthId,
      day: clampedDay,
      isoDate,
      dateLabel: parsedDate.dateLabel,
      fullDateLabel: parsedDate.fullDateLabel,
      category: payload.category,
      description: payload.description,
      amount: payload.amount,
      createdAt: Date.now(),
    };

    await createExpenseDoc(authUser.uid, targetMonthId, newEntry, isoDate);
    setHighlightedCategory(null);
    if (targetMonthId !== selectedMonthId) {
      setSelectedMonthId(targetMonthId);
    }
    setSavedNotice(
      `Gasto registrado con el asistente en ${targetDataset.label}: ${formatCOP(
        newEntry.amount
      )} en ${newEntry.category}`
    );
  };

  const handleAssistantUpdateExpense = async (
    command: UpdatedExpenseCommand
  ): Promise<AssistantActionBadge | null> => {
    if (!authUser) return null;
    const target = dataset.expenses.find((e) => e.id === command.expenseId);
    if (!target) return null;

    const nextIso =
      command.date && /^\d{4}-\d{2}-\d{2}$/.test(command.date)
        ? command.date
        : target.isoDate || buildIsoDateForMonth(dataset, target.day);
    const formatted = formatDateFromISO(nextIso);
    const updated: ExpenseEntry = {
      ...target,
      amount:
        typeof command.amount === 'number' && command.amount > 0
          ? command.amount
          : target.amount,
      description: command.description ?? target.description,
      category: command.category ?? target.category,
      isoDate: nextIso,
      day: formatted.day,
      dateLabel: formatted.dateLabel,
      fullDateLabel: formatted.fullDateLabel,
    };

    await handleEditExpense(updated);
    return {
      actionType: 'updated',
      description: updated.description,
      category: updated.category,
      date: nextIso,
      amount: updated.amount,
    };
  };

  const handleAssistantDeleteExpense = async (
    command: DeletedExpenseCommand
  ): Promise<AssistantActionBadge | null> => {
    if (!authUser) return null;
    const target = dataset.expenses.find((e) => e.id === command.expenseId);
    if (!target) return null;

    await handleDeleteExpense(target.id);
    return {
      actionType: 'deleted',
      description: target.description,
      category: target.category,
      date: target.isoDate || buildIsoDateForMonth(dataset, target.day),
      amount: target.amount,
    };
  };

  const handleSaveIncome = async (newIncome: IncomeEntry) => {
    if (!authUser) return;
    const targetMonthId = getMonthIdFromIso(newIncome.isoDate) ?? selectedMonthId;
    const targetDataset = datasetsByMonth[targetMonthId] ?? dataset;
    const incomeToSave: IncomeEntry = {
      ...newIncome,
      monthId: targetMonthId,
    };
    await createIncomeDoc(authUser.uid, targetMonthId, incomeToSave);
    setHighlightedCategory(null);
    if (targetMonthId !== selectedMonthId) {
      setSelectedMonthId(targetMonthId);
    }
    setSavedNotice(
      `✅ Ingreso registrado en ${targetDataset.label} (+${formatCOP(
        incomeToSave.amount
      )}).`
    );
    setScreen('dashboard');
  };

  const handleCreateInvestment = async (entry: InvestmentEntry) => {
    if (!authUser) return;
    await createInvestmentDoc(authUser.uid, entry);
    setSavedNotice(`Inversión "${entry.title}" guardada correctamente.`);
  };

  const handleUpdateInvestment = async (
    entry: InvestmentEntry,
    markFinalizedOnly = false
  ) => {
    if (!authUser) return;
    await updateInvestmentDoc(authUser.uid, entry, markFinalizedOnly);
    setSavedNotice(
      markFinalizedOnly
        ? `Inversión "${entry.title}" marcada como finalizada.`
        : `Inversión "${entry.title}" actualizada correctamente.`
    );
  };

  const handleDeleteInvestment = async (investmentId: string) => {
    if (!authUser) return;
    await deleteInvestmentDoc(authUser.uid, investmentId);
    setSavedNotice('Inversión eliminada correctamente.');
  };

  const handleCreateCreditCard = async (entry: CreditCardEntry) => {
    if (!authUser) return;
    await createCreditCardDoc(authUser.uid, entry);
    setSavedNotice(
      `Tarjeta "${entry.alias}" (•••• ${entry.last4}) agregada correctamente.`
    );
  };

  const handleUpdateCreditCard = async (entry: CreditCardEntry) => {
    if (!authUser) return;
    await updateCreditCardDoc(authUser.uid, entry);
    setSavedNotice(
      `Tarjeta "${entry.alias}" (•••• ${entry.last4}) actualizada.`
    );
  };

  const handleDeleteCreditCard = async (cardId: string) => {
    if (!authUser) return;
    await deleteCreditCardDoc(authUser.uid, cardId);
    setSavedNotice('Tarjeta eliminada correctamente.');
  };

  if (!authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-slate-700 dark:bg-[#070B10] dark:text-slate-300">
        <p className="text-sm font-medium">Cargando tu presupuesto...</p>
      </div>
    );
  }

  if (!authUser) {
    return <AuthScreen theme={theme} onToggleTheme={handleToggleTheme} />;
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 transition-colors dark:bg-[#070B10] dark:text-slate-100">
      {/* Clean Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur-xs transition-colors dark:border-white/[0.08] dark:bg-[#0B1018]/90">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-3.5 lg:flex-row lg:items-center lg:justify-between lg:px-8">
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                setScreen('dashboard');
                setIsHistoryOpen(false);
              }}
              className="text-left font-display text-lg font-bold tracking-tight text-slate-900 transition-opacity hover:opacity-90 dark:text-white whitespace-nowrap shrink-0 sm:text-xl"
            >
              Mi Presupuesto Mensual
            </button>

            <span className="hidden truncate rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600 dark:border-white/[0.08] dark:bg-[#121923] dark:text-slate-300 sm:inline-block lg:hidden">
              {authUser.email || userName}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Month Selector (all 12 months) */}
            <div className="relative inline-flex items-center rounded-xl border border-slate-200 bg-slate-100 px-2.5 py-1.5 dark:border-white/[0.08] dark:bg-[#121923]">
              <Calendar
                className="mr-1.5 h-3.5 w-3.5 text-amber-600 dark:text-amber-400"
                aria-hidden="true"
              />
              <select
                aria-label="Seleccionar mes"
                value={selectedMonthId}
                onChange={(e) => handleSelectMonth(e.target.value as MonthId)}
                className="bg-transparent text-xs font-semibold text-slate-900 focus:outline-none dark:text-white sm:text-sm"
              >
                {MONTH_DEFINITIONS.map((m) => (
                  <option
                    key={m.id}
                    value={m.id}
                    className="bg-white text-slate-900 dark:bg-[#0E141D] dark:text-white"
                  >
                    {m.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Export PDF Menu */}
            <div ref={exportMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setIsExportMenuOpen((prev) => !prev)}
                aria-expanded={isExportMenuOpen}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-white/[0.08] dark:bg-[#121923] dark:text-slate-200 dark:hover:bg-white/[0.08]"
              >
                <FileDown
                  className="h-3.5 w-3.5 text-rose-500 dark:text-rose-400"
                  aria-hidden="true"
                />
                <span>PDF</span>
                <ChevronDown className="h-3 w-3" aria-hidden="true" />
              </button>

              {isExportMenuOpen && (
                <div className="absolute right-0 z-40 mt-2 w-52 overflow-hidden rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-white/[0.1] dark:bg-[#0E141D]">
                  <button
                    type="button"
                    onClick={() => {
                      exportMonthlyReportPDF({
                        dataset,
                        userName,
                        userEmail: authUser.email || '',
                        investments,
                      });
                      setIsExportMenuOpen(false);
                      setSavedNotice(
                        `Reporte mensual de ${dataset.label} descargado en PDF.`
                      );
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/[0.08]"
                  >
                    <FileDown className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                    <span>Reporte mensual ({dataset.shortMonthName})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      exportAnnualReportPDF({
                        datasetsByMonth,
                        year: dataset.year,
                        userName,
                        userEmail: authUser.email || '',
                        investments,
                      });
                      setIsExportMenuOpen(false);
                      setSavedNotice(
                        `Reporte anual ${dataset.year} descargado en PDF.`
                      );
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/[0.08]"
                  >
                    <FileDown className="h-3.5 w-3.5 text-teal-500" aria-hidden="true" />
                    <span>Reporte anual ({dataset.year})</span>
                  </button>
                </div>
              )}
            </div>

            {/* Dark Mode / Light Mode Toggle */}
            <button
              type="button"
              onClick={handleToggleTheme}
              aria-label={
                theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'
              }
              title={theme === 'dark' ? 'Modo oscuro' : 'Modo claro'}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-white/[0.08] dark:bg-[#121923] dark:text-slate-200 dark:hover:bg-white/[0.08]"
            >
              {theme === 'dark' ? (
                <Moon
                  className="h-4 w-4 text-amber-400"
                  aria-hidden="true"
                />
              ) : (
                <Sun
                  className="h-4 w-4 text-amber-500"
                  aria-hidden="true"
                />
              )}
              <span className="sr-only">
                {theme === 'dark' ? 'Modo oscuro' : 'Modo claro'}
              </span>
            </button>

            {/* User Email + Change Password + Sign Out */}
            <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-100 px-2 py-1 text-xs dark:border-white/[0.08] dark:bg-[#121923]">
              <span className="hidden max-w-[130px] truncate px-1 font-medium text-slate-700 dark:text-slate-300 md:inline">
                {authUser.email || userName}
              </span>
              <button
                type="button"
                onClick={() => setIsChangePasswordOpen(true)}
                aria-label="Cambiar contraseña"
                title="Cambiar contraseña"
                className="inline-flex items-center gap-1 rounded-lg px-1.5 py-1 font-semibold text-slate-600 transition-colors hover:bg-violet-500/15 hover:text-violet-700 dark:text-slate-300 dark:hover:text-violet-300"
              >
                <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Clave</span>
              </button>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                aria-label="Cerrar sesión"
                title="Cerrar sesión"
                className="inline-flex items-center gap-1 rounded-lg px-1.5 py-1 font-semibold text-slate-600 transition-colors hover:bg-rose-500/15 hover:text-rose-600 dark:text-slate-300 dark:hover:text-rose-400"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Salir</span>
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-7 lg:px-8">
        {!isDataReady ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center dark:border-white/[0.08] dark:bg-[#0E141D]">
            <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
              Sincronizando la información de tu cuenta...
            </p>
          </div>
        ) : (
          <>
            {screen === 'dashboard' && (
              <motion.div
                key={`dashboard-${selectedMonthId}`}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.18 }}
                className="space-y-5"
              >
                {errorNotice && (
                  <div
                    role="alert"
                    className="flex items-center justify-between gap-3 rounded-xl border border-rose-500/35 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-500/30 dark:bg-rose-950/50 dark:text-rose-200"
                  >
                    <div className="flex items-center gap-2.5">
                      <AlertTriangle
                        className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400"
                        aria-hidden="true"
                      />
                      <span>{errorNotice}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setErrorNotice(null)}
                      aria-label="Cerrar aviso de error"
                      className="rounded-md p-1 text-rose-700 transition-colors hover:bg-rose-500/15 dark:text-rose-300"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                )}

                {savedNotice && (
                  <div
                    role="status"
                    className="flex items-center justify-between gap-3 rounded-xl border border-emerald-500/35 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-950/50 dark:text-emerald-200"
                  >
                    <div className="flex items-center gap-2.5">
                      <CheckCircle2
                        className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                        aria-hidden="true"
                      />
                      <span>{savedNotice}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSavedNotice(null)}
                      aria-label="Cerrar aviso"
                      className="rounded-md p-1 text-emerald-700 transition-colors hover:bg-emerald-500/15 dark:text-emerald-300"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                )}

                <MonthlySummary
                  summary={summary}
                  periodCaption={dataset.periodCaption}
                  onUpdateBaseBudget={(b) => void handleUpdateBaseBudget(b)}
                  onOpenNewIncome={() => setScreen('create-income')}
                  onOpenNewExpense={() => setScreen('create-expense')}
                />

                <DailyExpensesChart
                  summary={summary}
                  monthLabel={dataset.label}
                  currentDay={dataset.currentDay}
                  hasExpenses={hasExpenses}
                  highlightedCategory={highlightedCategory}
                  theme={theme}
                  onClearHighlight={() => setHighlightedCategory(null)}
                  onRegisterFirstExpense={() => setScreen('create-expense')}
                />

                <div className="grid grid-cols-1 items-stretch gap-5 lg:grid-cols-12">
                  <div className="lg:col-span-6">
                    <RecentMovements
                      movements={summary.recentMovements}
                      dataset={dataset}
                      hasExpenses={hasExpenses}
                      highlightedCategory={highlightedCategory}
                      onViewAll={() => setIsHistoryOpen(true)}
                      onSelectMovement={(movement) =>
                        handleOpenDetail(movement, false)
                      }
                      onRegisterExpense={() => setScreen('create-expense')}
                      onEditExpense={handleEditExpense}
                      onDeleteExpense={handleDeleteExpense}
                    />
                  </div>
                  <div className="lg:col-span-6">
                    {hasExpenses ? (
                      <CategoryBreakdown
                        categories={summary.categoryBreakdown}
                        highlightedCategory={highlightedCategory}
                        onSelectCategory={handleToggleCategory}
                      />
                    ) : (
                      <EmptyDetailCard />
                    )}
                  </div>
                </div>

                {/* Monthly Investments & Scheduled Savings Section */}
                <InvestmentsSection
                  investments={investments}
                  onCreateInvestment={handleCreateInvestment}
                  onUpdateInvestment={handleUpdateInvestment}
                  onDeleteInvestment={handleDeleteInvestment}
                />

                {/* Credit Cards Section with Mobile Camera Scanner */}
                <CreditCardsSection
                  creditCards={creditCards}
                  onCreateCreditCard={handleCreateCreditCard}
                  onUpdateCreditCard={handleUpdateCreditCard}
                  onDeleteCreditCard={handleDeleteCreditCard}
                />
              </motion.div>
            )}

            {screen === 'detail' && (
              <ExpenseDetailScreen
                movement={selectedMovement}
                dataset={dataset}
                monthLabel={dataset.label}
                totalDays={dataset.totalDays}
                monthlyBudget={summary.monthlyBudget}
                totalSpent={summary.totalSpent}
                onBack={handleBackFromDetail}
                onEditExpense={handleEditExpense}
                onDeleteExpense={handleDeleteExpense}
              />
            )}

            {screen === 'create-expense' && (
              <NewExpenseScreen
                dataset={dataset}
                currentAvailableBalance={summary.availableBalance}
                onCancel={() => setScreen('dashboard')}
                onSaveExpense={handleSaveExpense}
              />
            )}

            {screen === 'create-income' && (
              <NewIncomeScreen
                dataset={dataset}
                currentAvailableBalance={summary.availableBalance}
                onCancel={() => setScreen('dashboard')}
                onSaveIncome={handleSaveIncome}
              />
            )}
          </>
        )}
      </main>

      {/* Historial Modal */}
      <HistoryModal
        isOpen={isHistoryOpen}
        monthLabel={dataset.label}
        dataset={dataset}
        movements={summary.chronologicalMovements}
        hasExpenses={hasExpenses}
        onClose={() => setIsHistoryOpen(false)}
        onSelectMovement={(movement) => handleOpenDetail(movement, true)}
        onRegisterExpense={() => {
          setIsHistoryOpen(false);
          setScreen('create-expense');
        }}
        onEditExpense={handleEditExpense}
        onDeleteExpense={handleDeleteExpense}
      />

      {/* First-Time & Per-Month Budget/Income Prompt */}
      <MonthSetupModal
        isOpen={needsMonthSetup}
        monthLabel={dataset.label}
        isFirstTimeAccount={isFirstTimeAccount}
        userName={userName}
        initialBudget={dataset.monthlyBudget}
        isSaving={isSavingMonthSetup}
        serverError={monthSetupError}
        onConfirmBudget={(budget) => void handleConfirmMonthBudget(budget)}
      />

      {/* Change Password Modal */}
      <ChangePasswordModal
        isOpen={isChangePasswordOpen}
        user={authUser}
        onClose={() => setIsChangePasswordOpen(false)}
        onSuccess={(msg) => setSavedNotice(msg)}
      />

      {/* Floating Assistant Drawer Trigger */}
      {!isAssistantOpen && (
        <button
          type="button"
          onClick={() => setIsAssistantOpen(true)}
          aria-label="Abrir asistente inteligente"
          className="fixed right-5 bottom-5 z-40 inline-flex h-11 items-center gap-2 rounded-full border border-violet-500/40 bg-white px-4 text-sm font-semibold text-slate-900 shadow-lg transition-all duration-150 hover:border-violet-400 hover:bg-violet-600 hover:text-white dark:bg-[#121923] dark:text-white dark:shadow-black/50"
        >
          <Bot
            className="h-4 w-4 text-violet-600 dark:text-violet-300"
            aria-hidden="true"
          />
          <span>Asistente</span>
        </button>
      )}

      <AssistantDrawer
        key={authUser.uid}
        isOpen={isAssistantOpen}
        onClose={() => setIsAssistantOpen(false)}
        userName={userName}
        onChangeUserName={handleChangeUserName}
        budgetContext={assistantBudgetContext}
        onRegisterExpense={handleAssistantRegisterExpense}
        onUpdateExpenseByAI={handleAssistantUpdateExpense}
        onDeleteExpenseByAI={handleAssistantDeleteExpense}
      />

      <footer className="mx-auto max-w-6xl px-4 pb-8 pt-2 text-center text-xs text-slate-500 sm:px-6 lg:px-8">
        Mi Presupuesto Mensual · Control personal de gastos, ingresos e inversiones en pesos colombianos (COP)
      </footer>
    </div>
  );
}
