export type ExpenseCategory =
  | 'Alimentación'
  | 'Mercado y despensa'
  | 'Aseo y limpieza del hogar'
  | 'Servicios públicos'
  | 'Hogar y mantenimiento'
  | 'Salud y farmacia'
  | 'Educación e hijos'
  | 'Mascotas'
  | 'Transporte'
  | 'Ropa y compras personales'
  | 'Entretenimiento y ocio';

export type IncomeCategory =
  | 'Salario'
  | 'Trabajo independiente'
  | 'Negocio'
  | 'Inversiones'
  | 'Regalo'
  | 'Bonificación'
  | 'Reembolso'
  | 'Otro';

export type PaymentMethod =
  | 'Efectivo'
  | 'Cuenta bancaria'
  | 'Nequi'
  | 'Daviplata'
  | 'Tarjeta'
  | 'Otro';

export type InvestmentType =
  | 'Ahorro programado'
  | 'CDT'
  | 'Fondo de inversión'
  | 'Alcancía / Meta'
  | 'Otro';

export type InvestmentStatus = 'Activa' | 'Finalizada';

export type CreditCardBrand =
  | 'Visa'
  | 'Mastercard'
  | 'American Express'
  | 'Diners'
  | 'Otra';

export type CreditCardColorTheme =
  | 'violet'
  | 'amber'
  | 'emerald'
  | 'slate'
  | 'rose';

export interface CreditCardEntry {
  id: string;
  alias: string;
  bankName: string;
  brand: CreditCardBrand;
  last4: string;
  cardholderName: string;
  expiryLabel: string;
  creditLimit: number;
  currentDebt: number;
  cutoffDay: number;
  paymentDay: number;
  colorTheme: CreditCardColorTheme;
  createdAt: number;
}

export interface ExpenseEntry {
  id: string;
  type?: 'expense';
  monthId?: MonthId;
  day: number;
  isoDate?: string;
  dateLabel: string;
  fullDateLabel: string;
  category: ExpenseCategory;
  description: string;
  amount: number;
  createdAt?: number;
}

export interface IncomeEntry {
  id: string;
  type: 'income';
  monthId?: MonthId;
  isoDate: string;
  day: number;
  dateLabel: string;
  fullDateLabel: string;
  category: IncomeCategory;
  description: string;
  paymentMethod: PaymentMethod;
  notes?: string;
  amount: number;
  createdAt: number;
}

export interface InvestmentEntry {
  id: string;
  title: string;
  type: InvestmentType;
  investedAmount: number;
  monthlyContribution: number;
  expectedReturnAmount: number;
  startDate: string;
  returnDate: string;
  status: InvestmentStatus;
  notes?: string;
  createdAt: number;
}

export type MovementRecord =
  | (ExpenseEntry & { type: 'expense' })
  | IncomeEntry;

export type MonthId =
  | 'enero-2026'
  | 'febrero-2026'
  | 'marzo-2026'
  | 'abril-2026'
  | 'mayo-2026'
  | 'junio-2026'
  | 'julio-2026'
  | 'agosto-2026'
  | 'septiembre-2026'
  | 'octubre-2026'
  | 'noviembre-2026'
  | 'diciembre-2026';

export interface MonthBudgetDataset {
  id: MonthId;
  monthNumber: number;
  label: string;
  shortMonthName: string;
  fullMonthName: string;
  year: number;
  periodCaption: string;
  totalDays: number;
  currentDay: number;
  monthlyBudget: number;
  configured: boolean;
  expenses: ExpenseEntry[];
  incomes: IncomeEntry[];
}

export const ALL_CATEGORIES: ExpenseCategory[] = [
  'Alimentación',
  'Mercado y despensa',
  'Aseo y limpieza del hogar',
  'Servicios públicos',
  'Hogar y mantenimiento',
  'Salud y farmacia',
  'Educación e hijos',
  'Mascotas',
  'Transporte',
  'Ropa y compras personales',
  'Entretenimiento y ocio',
];

export const INCOME_CATEGORIES: IncomeCategory[] = [
  'Salario',
  'Trabajo independiente',
  'Negocio',
  'Inversiones',
  'Regalo',
  'Bonificación',
  'Reembolso',
  'Otro',
];

export const PAYMENT_METHODS: PaymentMethod[] = [
  'Efectivo',
  'Cuenta bancaria',
  'Nequi',
  'Daviplata',
  'Tarjeta',
  'Otro',
];

export const INVESTMENT_TYPES: InvestmentType[] = [
  'Ahorro programado',
  'CDT',
  'Fondo de inversión',
  'Alcancía / Meta',
  'Otro',
];

export const CREDIT_CARD_BRANDS: CreditCardBrand[] = [
  'Visa',
  'Mastercard',
  'American Express',
  'Diners',
  'Otra',
];

export const CREDIT_CARD_COLOR_THEMES: Array<{
  id: CreditCardColorTheme;
  label: string;
  gradientClass: string;
}> = [
  {
    id: 'violet',
    label: 'Morado',
    gradientClass: 'from-violet-600 via-purple-700 to-indigo-900',
  },
  {
    id: 'amber',
    label: 'Dorado',
    gradientClass: 'from-amber-500 via-orange-600 to-rose-700',
  },
  {
    id: 'emerald',
    label: 'Esmeralda',
    gradientClass: 'from-emerald-600 via-teal-700 to-slate-900',
  },
  {
    id: 'slate',
    label: 'Negro',
    gradientClass: 'from-slate-800 via-slate-900 to-black',
  },
  {
    id: 'rose',
    label: 'Rubí',
    gradientClass: 'from-rose-600 via-pink-700 to-slate-900',
  },
];

export const CATEGORY_META: Record<
  ExpenseCategory,
  {
    color: string;
    gradientFrom: string;
    gradientTo: string;
    iconBg: string;
    iconColor: string;
    tone: 'amber' | 'teal';
  }
> = {
  Alimentación: {
    color: '#F59E0B',
    gradientFrom: '#EA580C',
    gradientTo: '#FBBF24',
    iconBg: 'bg-amber-500/15',
    iconColor: 'text-amber-500 dark:text-amber-400',
    tone: 'amber',
  },
  'Mercado y despensa': {
    color: '#10B981',
    gradientFrom: '#059669',
    gradientTo: '#34D399',
    iconBg: 'bg-emerald-500/15',
    iconColor: 'text-emerald-600 dark:text-emerald-400',
    tone: 'teal',
  },
  'Aseo y limpieza del hogar': {
    color: '#06B6D4',
    gradientFrom: '#0891B2',
    gradientTo: '#22D3EE',
    iconBg: 'bg-cyan-500/15',
    iconColor: 'text-cyan-600 dark:text-cyan-400',
    tone: 'teal',
  },
  'Servicios públicos': {
    color: '#EAB308',
    gradientFrom: '#EA580C',
    gradientTo: '#FBBF24',
    iconBg: 'bg-yellow-500/15',
    iconColor: 'text-yellow-600 dark:text-yellow-400',
    tone: 'amber',
  },
  'Hogar y mantenimiento': {
    color: '#F97316',
    gradientFrom: '#C2410C',
    gradientTo: '#FB923C',
    iconBg: 'bg-orange-500/15',
    iconColor: 'text-orange-600 dark:text-orange-400',
    tone: 'amber',
  },
  'Salud y farmacia': {
    color: '#F43F5E',
    gradientFrom: '#E11D48',
    gradientTo: '#FB7185',
    iconBg: 'bg-rose-500/15',
    iconColor: 'text-rose-600 dark:text-rose-400',
    tone: 'amber',
  },
  'Educación e hijos': {
    color: '#8B5CF6',
    gradientFrom: '#7C3AED',
    gradientTo: '#A78BFA',
    iconBg: 'bg-violet-500/15',
    iconColor: 'text-violet-600 dark:text-violet-400',
    tone: 'teal',
  },
  Mascotas: {
    color: '#EC4899',
    gradientFrom: '#DB2777',
    gradientTo: '#F472B6',
    iconBg: 'bg-pink-500/15',
    iconColor: 'text-pink-600 dark:text-pink-400',
    tone: 'teal',
  },
  Transporte: {
    color: '#38BDF8',
    gradientFrom: '#EA580C',
    gradientTo: '#FB923C',
    iconBg: 'bg-sky-500/15',
    iconColor: 'text-sky-600 dark:text-sky-400',
    tone: 'amber',
  },
  'Ropa y compras personales': {
    color: '#2DD4BF',
    gradientFrom: '#0F766E',
    gradientTo: '#2DD4BF',
    iconBg: 'bg-teal-500/15',
    iconColor: 'text-teal-600 dark:text-teal-400',
    tone: 'teal',
  },
  'Entretenimiento y ocio': {
    color: '#FB923C',
    gradientFrom: '#0F766E',
    gradientTo: '#2DD4BF',
    iconBg: 'bg-orange-500/15',
    iconColor: 'text-orange-600 dark:text-orange-400',
    tone: 'teal',
  },
};

export const MONTH_DEFINITIONS: Array<{
  id: MonthId;
  monthNumber: number;
  label: string;
  shortMonthName: string;
  fullMonthName: string;
  year: number;
  totalDays: number;
  defaultCurrentDay: number;
}> = [
  { id: 'enero-2026', monthNumber: 1, label: 'Enero 2026', shortMonthName: 'Ene', fullMonthName: 'enero', year: 2026, totalDays: 31, defaultCurrentDay: 31 },
  { id: 'febrero-2026', monthNumber: 2, label: 'Febrero 2026', shortMonthName: 'Feb', fullMonthName: 'febrero', year: 2026, totalDays: 28, defaultCurrentDay: 28 },
  { id: 'marzo-2026', monthNumber: 3, label: 'Marzo 2026', shortMonthName: 'Mar', fullMonthName: 'marzo', year: 2026, totalDays: 31, defaultCurrentDay: 31 },
  { id: 'abril-2026', monthNumber: 4, label: 'Abril 2026', shortMonthName: 'Abr', fullMonthName: 'abril', year: 2026, totalDays: 30, defaultCurrentDay: 30 },
  { id: 'mayo-2026', monthNumber: 5, label: 'Mayo 2026', shortMonthName: 'May', fullMonthName: 'mayo', year: 2026, totalDays: 31, defaultCurrentDay: 31 },
  { id: 'junio-2026', monthNumber: 6, label: 'Junio 2026', shortMonthName: 'Jun', fullMonthName: 'junio', year: 2026, totalDays: 30, defaultCurrentDay: 30 },
  { id: 'julio-2026', monthNumber: 7, label: 'Julio 2026', shortMonthName: 'Jul', fullMonthName: 'julio', year: 2026, totalDays: 31, defaultCurrentDay: 31 },
  { id: 'agosto-2026', monthNumber: 8, label: 'Agosto 2026', shortMonthName: 'Ago', fullMonthName: 'agosto', year: 2026, totalDays: 31, defaultCurrentDay: 31 },
  { id: 'septiembre-2026', monthNumber: 9, label: 'Septiembre 2026', shortMonthName: 'Sep', fullMonthName: 'septiembre', year: 2026, totalDays: 30, defaultCurrentDay: 30 },
  { id: 'octubre-2026', monthNumber: 10, label: 'Octubre 2026', shortMonthName: 'Oct', fullMonthName: 'octubre', year: 2026, totalDays: 31, defaultCurrentDay: 31 },
  { id: 'noviembre-2026', monthNumber: 11, label: 'Noviembre 2026', shortMonthName: 'Nov', fullMonthName: 'noviembre', year: 2026, totalDays: 30, defaultCurrentDay: 30 },
  { id: 'diciembre-2026', monthNumber: 12, label: 'Diciembre 2026', shortMonthName: 'Dic', fullMonthName: 'diciembre', year: 2026, totalDays: 31, defaultCurrentDay: 7 },
];

export function getLocalTodayISO(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
    2,
    '0'
  )}-${String(now.getDate()).padStart(2, '0')}`;
}

export function createEmptyDatasets(): Record<MonthId, MonthBudgetDataset> {
  const now = new Date();
  const realYear = now.getFullYear();
  const realMonth = now.getMonth() + 1;
  const realDay = now.getDate();

  const result = {} as Record<MonthId, MonthBudgetDataset>;
  for (const def of MONTH_DEFINITIONS) {
    const isCurrentCalendarMonth =
      realYear === def.year && realMonth === def.monthNumber;
    const currentDay = isCurrentCalendarMonth
      ? Math.max(1, Math.min(def.totalDays, realDay))
      : def.defaultCurrentDay;

    result[def.id] = {
      id: def.id,
      monthNumber: def.monthNumber,
      label: def.label,
      shortMonthName: def.shortMonthName,
      fullMonthName: def.fullMonthName,
      year: def.year,
      periodCaption: isCurrentCalendarMonth
        ? `Corte al ${currentDay} de ${def.fullMonthName} · día ${currentDay} de ${def.totalDays}`
        : `Mes de ${def.fullMonthName} · ${def.totalDays} días`,
      totalDays: def.totalDays,
      currentDay,
      monthlyBudget: 0,
      configured: false,
      expenses: [],
      incomes: [],
    };
  }
  return result;
}

export function buildIsoDateForMonth(
  dataset: Pick<MonthBudgetDataset, 'year' | 'monthNumber' | 'totalDays'>,
  day: number
): string {
  const clampedDay = Math.max(1, Math.min(dataset.totalDays, Math.round(day || 1)));
  return `${dataset.year}-${String(dataset.monthNumber).padStart(2, '0')}-${String(
    clampedDay
  ).padStart(2, '0')}`;
}

export function getMonthIdFromIso(isoDate: string): MonthId | null {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
  const [, month] = parts;
  const match = MONTH_DEFINITIONS.find((m) => m.monthNumber === month);
  return match ? match.id : null;
}

export function formatCOP(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const sign = safe < 0 ? '-' : '';
  const rounded = Math.abs(Math.round(safe));
  const formatted = rounded.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${sign}$${formatted} COP`;
}

export function formatCOPCompact(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const sign = safe < 0 ? '-' : '';
  const rounded = Math.abs(Math.round(safe));
  return `${sign}$${rounded.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`;
}

export function formatThousandsDots(digits: string): string {
  const clean = digits.replace(/\D/g, '');
  if (!clean) return '';
  return clean.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function formatCOPAxis(amount: number): string {
  if (!Number.isFinite(amount) || amount === 0) return '$0';
  if (amount >= 1_000_000) {
    const millions = (amount / 1_000_000)
      .toFixed(1)
      .replace(/\.0$/, '')
      .replace('.', ',');
    return `$${millions}M`;
  }
  if (amount >= 1000) {
    const thousands = Math.round(amount / 1000);
    return `${thousands === 50 || thousands === 100 ? '$' : ''}${thousands}k`;
  }
  return `$${Math.round(amount)}`;
}

export function formatCOPShort(amount: number): string {
  if (!Number.isFinite(amount) || amount === 0) return '$0';
  if (amount >= 1_000_000) {
    const millions = (amount / 1_000_000)
      .toFixed(1)
      .replace(/\.0$/, '')
      .replace('.', ',');
    return `$${millions} M`;
  }
  if (amount >= 1000) {
    const thousands = Math.round(amount / 1000);
    return `$${thousands} mil`;
  }
  return `$${Math.round(amount)}`;
}

export function formatPercent(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return `${safe.toFixed(1).replace('.', ',')}%`;
}

const SPANISH_MONTHS = [
  { full: 'enero', short: 'Ene' },
  { full: 'febrero', short: 'Feb' },
  { full: 'marzo', short: 'Mar' },
  { full: 'abril', short: 'Abr' },
  { full: 'mayo', short: 'May' },
  { full: 'junio', short: 'Jun' },
  { full: 'julio', short: 'Jul' },
  { full: 'agosto', short: 'Ago' },
  { full: 'septiembre', short: 'Sep' },
  { full: 'octubre', short: 'Oct' },
  { full: 'noviembre', short: 'Nov' },
  { full: 'diciembre', short: 'Dic' },
];

export function formatDateFromISO(isoDate: string): {
  day: number;
  dateLabel: string;
  fullDateLabel: string;
} {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) {
    return {
      day: 1,
      dateLabel: 'Hoy',
      fullDateLabel: isoDate,
    };
  }
  const [year, month, day] = parts;
  const monthInfo = SPANISH_MONTHS[(month - 1 + 12) % 12];
  const now = new Date();
  const todayISO = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
    2,
    '0'
  )}-${String(now.getDate()).padStart(2, '0')}`;
  const isToday = isoDate === todayISO;

  return {
    day,
    dateLabel: isToday ? 'Hoy' : `${day} ${monthInfo.short}`,
    fullDateLabel: `${day} de ${monthInfo.full}, ${year}`,
  };
}

export interface DailyPoint {
  day: number;
  amount: number;
  fullDateLabel: string;
  isRecordedDay: boolean;
  entries: ExpenseEntry[];
  primaryEntry?: ExpenseEntry;
}

export interface CategorySummary {
  category: ExpenseCategory;
  total: number;
  percentageOfSpent: number;
  count: number;
}

export interface ComputedMonthSummary {
  baseBudget: number;
  totalIncome: number;
  monthlyBudget: number;
  totalSpent: number;
  availableBalance: number;
  spentPercentage: number;
  availablePercentage: number;
  dailyAverage: number;
  highestDay: DailyPoint | null;
  dailySeries: DailyPoint[];
  chronologicalMovements: MovementRecord[];
  recentMovements: MovementRecord[];
  categoryBreakdown: CategorySummary[];
}

export function computeMonthSummary(
  dataset: MonthBudgetDataset,
  highlightedCategory: ExpenseCategory | null
): ComputedMonthSummary {
  const totalSpent = dataset.expenses.reduce((sum, item) => sum + item.amount, 0);
  const totalIncome = dataset.incomes.reduce((sum, item) => sum + item.amount, 0);
  const effectiveBudget = dataset.monthlyBudget + totalIncome;
  const availableBalance = effectiveBudget - totalSpent;

  const rawSpentPct =
    effectiveBudget > 0
      ? (totalSpent / effectiveBudget) * 100
      : totalSpent > 0
        ? 100
        : 0;
  const spentPercentage = Math.min(
    100,
    Math.max(0, Number(rawSpentPct.toFixed(1)))
  );
  const availablePercentage = Number((100 - spentPercentage).toFixed(1));

  const byDay = new Map<number, ExpenseEntry[]>();
  for (const entry of dataset.expenses) {
    const list = byDay.get(entry.day) ?? [];
    list.push(entry);
    byDay.set(entry.day, list);
  }

  const effectiveCurrentDay = Math.min(
    dataset.totalDays,
    Math.max(dataset.currentDay, ...dataset.expenses.map((e) => e.day))
  );

  const dailySeries: DailyPoint[] = [];
  for (let d = 1; d <= dataset.totalDays; d++) {
    const dayEntries = byDay.get(d) ?? [];
    const matchingEntries = highlightedCategory
      ? dayEntries.filter((e) => e.category === highlightedCategory)
      : dayEntries;

    const amount = matchingEntries.reduce((sum, e) => sum + e.amount, 0);
    const primaryEntry =
      matchingEntries.length > 0
        ? [...matchingEntries].sort((a, b) => b.amount - a.amount)[0]
        : dayEntries[0];

    dailySeries.push({
      day: d,
      amount,
      fullDateLabel: `${d} de ${dataset.fullMonthName}, ${dataset.year}`,
      isRecordedDay: d <= effectiveCurrentDay,
      entries: matchingEntries,
      primaryEntry,
    });
  }

  const recordedTotals = dailySeries.filter((p) => p.isRecordedDay);
  const activeSeriesSum = recordedTotals.reduce((acc, p) => acc + p.amount, 0);
  const dailyAverage =
    effectiveCurrentDay > 0
      ? Math.round(activeSeriesSum / effectiveCurrentDay)
      : 0;

  let highestDay: DailyPoint | null = null;
  for (const point of recordedTotals) {
    if (!highestDay || point.amount > highestDay.amount) {
      highestDay = point;
    }
  }

  const normalizedExpenses: MovementRecord[] = dataset.expenses.map((e) => ({
    ...e,
    type: 'expense' as const,
  }));

  const combinedMovements: MovementRecord[] = [
    ...dataset.incomes,
    ...normalizedExpenses,
  ];

  const chronologicalMovements = combinedMovements
    .map((entry, idx) => ({ entry, idx }))
    .sort((a, b) => {
      const aCreated = a.entry.createdAt ?? 0;
      const bCreated = b.entry.createdAt ?? 0;
      if (aCreated !== bCreated) {
        return bCreated - aCreated;
      }
      if (b.entry.day !== a.entry.day) {
        return b.entry.day - a.entry.day;
      }
      return a.idx - b.idx;
    })
    .map(({ entry }) => entry);

  const recentMovements = chronologicalMovements.slice(0, 5);

  const categoryMap = new Map<ExpenseCategory, { total: number; count: number }>();
  for (const cat of ALL_CATEGORIES) {
    categoryMap.set(cat, { total: 0, count: 0 });
  }

  for (const entry of dataset.expenses) {
    const current = categoryMap.get(entry.category);
    if (current) {
      current.total += entry.amount;
      current.count += 1;
    }
  }

  const sortedCategories = Array.from(categoryMap.entries())
    .map(([category, stats]) => ({
      category,
      total: stats.total,
      percentageOfSpent: totalSpent > 0 ? (stats.total / totalSpent) * 100 : 0,
      count: stats.count,
    }))
    .sort((a, b) => b.total - a.total);

  const activeCategories = sortedCategories.filter((c) => c.total > 0);
  const categoryBreakdown =
    activeCategories.length > 0 ? activeCategories : sortedCategories.slice(0, 5);

  return {
    baseBudget: dataset.monthlyBudget,
    totalIncome,
    monthlyBudget: effectiveBudget,
    totalSpent,
    availableBalance,
    spentPercentage,
    availablePercentage,
    dailyAverage,
    highestDay,
    dailySeries,
    chronologicalMovements,
    recentMovements,
    categoryBreakdown,
  };
}
