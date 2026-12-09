import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  ALL_CATEGORIES,
  buildIsoDateForMonth,
  CREDIT_CARD_BRANDS,
  CREDIT_CARD_COLOR_THEMES,
  CreditCardBrand,
  CreditCardColorTheme,
  CreditCardEntry,
  ExpenseCategory,
  ExpenseEntry,
  getLocalTodayISO,
  IncomeCategory,
  IncomeEntry,
  INVESTMENT_TYPES,
  InvestmentEntry,
  InvestmentStatus,
  InvestmentType,
  MONTH_DEFINITIONS,
  MonthId,
  PAYMENT_METHODS,
  PaymentMethod,
} from '../data/budgetData';
import {
  checkFirestoreAvailable,
  db,
  disableFirestoreForSession,
  handleFirestoreError,
  isFirestoreDisabledForSession,
  OperationType,
} from '../firebase';

export interface UserProfileData {
  uid: string;
  displayName: string;
  email: string;
  themePreference: 'dark' | 'light';
}

export interface MonthConfigDoc {
  monthId: MonthId;
  monthlyBudget: number;
  configured: boolean;
}

interface LocalUserBudgetStore {
  profile: UserProfileData;
  monthConfigs: Record<string, MonthConfigDoc>;
  expenses: Record<string, ExpenseEntry>;
  incomes: Record<string, IncomeEntry>;
  investments: Record<string, InvestmentEntry>;
  creditCards: Record<string, CreditCardEntry>;
}

const LOCAL_STORE_PREFIX = 'mi_presupuesto_local_v1_';
const localListeners = new Map<string, Set<() => void>>();

function isFirestoreUnavailableError(err: unknown): boolean {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code).toLowerCase()
      : '';
  const msg =
    err instanceof Error
      ? err.message.toLowerCase()
      : typeof err === 'string'
        ? err.toLowerCase()
        : '';

  return (
    code === 'unavailable' ||
    code === 'not-found' ||
    code === 'failed-precondition' ||
    code === 'deadline-exceeded' ||
    code === 'cancelled' ||
    code === 'aborted' ||
    code === 'internal' ||
    code === 'unknown' ||
    code === 'permission-denied' ||
    msg.includes('client is offline') ||
    msg.includes('does not exist') ||
    msg.includes('not_found') ||
    msg.includes('could not reach cloud firestore') ||
    msg.includes('failed to get document') ||
    msg.includes('missing or insufficient permissions') ||
    msg.includes('network')
  );
}

function createEmptyLocalStore(
  uid: string,
  fallbackProfile?: Partial<UserProfileData>
): LocalUserBudgetStore {
  return {
    profile: {
      uid,
      displayName: fallbackProfile?.displayName || 'Usuario',
      email: fallbackProfile?.email || '',
      themePreference: fallbackProfile?.themePreference === 'light' ? 'light' : 'dark',
    },
    monthConfigs: {},
    expenses: {},
    incomes: {},
    investments: {},
    creditCards: {},
  };
}

function readLocalStore(uid: string): LocalUserBudgetStore | null {
  try {
    const raw = localStorage.getItem(`${LOCAL_STORE_PREFIX}${uid}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LocalUserBudgetStore>;
    if (!parsed || typeof parsed !== 'object') return null;
    const base = createEmptyLocalStore(uid, parsed.profile);
    return {
      profile: base.profile,
      monthConfigs: parsed.monthConfigs && typeof parsed.monthConfigs === 'object' ? parsed.monthConfigs : {},
      expenses: parsed.expenses && typeof parsed.expenses === 'object' ? parsed.expenses : {},
      incomes: parsed.incomes && typeof parsed.incomes === 'object' ? parsed.incomes : {},
      investments: parsed.investments && typeof parsed.investments === 'object' ? parsed.investments : {},
      creditCards: parsed.creditCards && typeof parsed.creditCards === 'object' ? parsed.creditCards : {},
    };
  } catch {
    return null;
  }
}

function writeLocalStore(uid: string, store: LocalUserBudgetStore): void {
  try {
    localStorage.setItem(`${LOCAL_STORE_PREFIX}${uid}`, JSON.stringify(store));
  } catch {
    // ignore storage quota errors silently
  }
  const listeners = localListeners.get(uid);
  if (listeners) {
    for (const cb of listeners) {
      cb();
    }
  }
}

function getOrCreateLocalStore(
  uid: string,
  fallbackProfile?: Partial<UserProfileData>
): { store: LocalUserBudgetStore; created: boolean } {
  const existing = readLocalStore(uid);
  if (existing) {
    return { store: existing, created: false };
  }
  const fresh = createEmptyLocalStore(uid, fallbackProfile);
  writeLocalStore(uid, fresh);
  return { store: fresh, created: true };
}

function toMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  return Date.now();
}

function finiteInt(
  val: unknown,
  fallback: number,
  min: number,
  max: number
): number {
  const num = typeof val === 'number' ? val : Number(val);
  const safe = Number.isFinite(num) ? Math.round(num) : fallback;
  return Math.max(min, Math.min(max, safe));
}

function resolveIsoForMonth(monthId: MonthId, day: number): string {
  const monthDef =
    MONTH_DEFINITIONS.find((m) => m.id === monthId) ?? MONTH_DEFINITIONS[11];
  return buildIsoDateForMonth(monthDef, day);
}

function sanitizeCategory(raw: unknown): ExpenseCategory {
  if (typeof raw === 'string') {
    const found = ALL_CATEGORIES.find((c) => c === raw);
    if (found) return found;
  }
  return 'Alimentación';
}

function sanitizeIncomeCategory(raw: unknown): IncomeCategory {
  if (typeof raw === 'string') {
    const found = (
      [
        'Salario',
        'Trabajo independiente',
        'Negocio',
        'Inversiones',
        'Regalo',
        'Bonificación',
        'Reembolso',
        'Otro',
      ] as IncomeCategory[]
    ).find((c) => c === raw);
    if (found) return found;
  }
  return 'Otro';
}

function sanitizePaymentMethod(raw: unknown): PaymentMethod {
  if (typeof raw === 'string') {
    const found = PAYMENT_METHODS.find((m) => m === raw);
    if (found) return found;
  }
  return 'Cuenta bancaria';
}

function sanitizeInvestmentType(raw: unknown): InvestmentType {
  if (typeof raw === 'string') {
    const found = INVESTMENT_TYPES.find((t) => t === raw);
    if (found) return found;
  }
  return 'Ahorro programado';
}

export async function ensureUserProfile(params: {
  uid: string;
  displayName: string;
  email: string;
  themePreference: 'dark' | 'light';
}): Promise<{ isNewUser: boolean; profile: UserProfileData; usingLocalFallback?: boolean }> {
  const path = `users/${params.uid}`;
  const safeName =
    params.displayName.trim().slice(0, 60) ||
    params.email.split('@')[0]?.slice(0, 40) ||
    'Usuario';

  const useLocalProfile = () => {
    const { store, created } = getOrCreateLocalStore(params.uid, {
      uid: params.uid,
      displayName: safeName,
      email: params.email.slice(0, 160),
      themePreference: params.themePreference,
    });
    return {
      isNewUser: created,
      profile: store.profile,
      usingLocalFallback: true,
    };
  };

  const firestoreAvailable = await checkFirestoreAvailable();
  if (!firestoreAvailable || !db) {
    return useLocalProfile();
  }

  const ref = doc(db, 'users', params.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data();
      return {
        isNewUser: false,
        profile: {
          uid: params.uid,
          displayName:
            typeof data.displayName === 'string' && data.displayName.trim()
              ? data.displayName
              : params.displayName,
          email: typeof data.email === 'string' ? data.email : params.email,
          themePreference:
            data.themePreference === 'light' ? 'light' : 'dark',
        },
      };
    }

    await setDoc(ref, {
      uid: params.uid,
      displayName: safeName,
      email: params.email.slice(0, 160),
      themePreference: params.themePreference,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return {
      isNewUser: true,
      profile: {
        uid: params.uid,
        displayName: safeName,
        email: params.email,
        themePreference: params.themePreference,
      },
    };
  } catch (error) {
    if (isFirestoreUnavailableError(error)) {
      disableFirestoreForSession();
      return useLocalProfile();
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveUserDisplayName(
  uid: string,
  displayName: string
): Promise<void> {
  const safeName = displayName.trim().slice(0, 60);
  if (!safeName) return;
  const saveLocal = () => {
    const { store } = getOrCreateLocalStore(uid);
    store.profile.displayName = safeName;
    writeLocalStore(uid, store);
  };
  const firestoreAvailable = await checkFirestoreAvailable();
  if (!firestoreAvailable || !db) {
    saveLocal();
    return;
  }
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: safeName,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    if (isFirestoreUnavailableError(error)) {
      disableFirestoreForSession();
      saveLocal();
      return;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveUserThemePreference(
  uid: string,
  themePreference: 'dark' | 'light'
): Promise<void> {
  const saveLocal = () => {
    const { store } = getOrCreateLocalStore(uid);
    store.profile.themePreference = themePreference;
    writeLocalStore(uid, store);
  };
  const firestoreAvailable = await checkFirestoreAvailable();
  if (!firestoreAvailable || !db) {
    saveLocal();
    return;
  }
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      themePreference,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    if (isFirestoreUnavailableError(error)) {
      disableFirestoreForSession();
      saveLocal();
      return;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveMonthConfig(
  uid: string,
  monthId: MonthId,
  monthlyBudget: number
): Promise<void> {
  const safeBudget = finiteInt(monthlyBudget, 0, 0, 1000000000);
  const saveLocal = () => {
    const { store } = getOrCreateLocalStore(uid);
    store.monthConfigs[monthId] = {
      monthId,
      monthlyBudget: safeBudget,
      configured: true,
    };
    writeLocalStore(uid, store);
  };
  const firestoreAvailable = await checkFirestoreAvailable();
  if (!firestoreAvailable || !db) {
    saveLocal();
    return;
  }
  const path = `users/${uid}/monthConfigs/${monthId}`;
  const ref = doc(db, 'users', uid, 'monthConfigs', monthId);
  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        monthlyBudget: safeBudget,
        configured: true,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        monthId,
        ownerId: uid,
        monthlyBudget: safeBudget,
        configured: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    if (isFirestoreUnavailableError(error)) {
      disableFirestoreForSession();
      saveLocal();
      return;
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function createExpenseDoc(
  uid: string,
  monthId: MonthId,
  entry: ExpenseEntry,
  fallbackIsoDate: string
): Promise<void> {
  const path = `users/${uid}/expenses/${entry.id}`;
  const safeDay = finiteInt(entry.day, 1, 1, 31);
  const safeFallback = /^\d{4}-\d{2}-\d{2}$/.test(fallbackIsoDate)
    ? fallbackIsoDate
    : resolveIsoForMonth(monthId, safeDay);
  const safeIso =
    entry.isoDate && /^\d{4}-\d{2}-\d{2}$/.test(entry.isoDate)
      ? entry.isoDate
      : safeFallback;
  const safeDateLabel = entry.dateLabel.trim().slice(0, 24) || safeIso;
  const safeFullDateLabel = entry.fullDateLabel.trim().slice(0, 48) || safeIso;
  const safeDesc = entry.description.trim().slice(0, 120) || 'Gasto';
  const normalizedEntry: ExpenseEntry = {
    id: entry.id,
    type: 'expense',
    monthId,
    day: safeDay,
    isoDate: safeIso,
    dateLabel: safeDateLabel,
    fullDateLabel: safeFullDateLabel,
    category: sanitizeCategory(entry.category),
    description: safeDesc,
    amount: finiteInt(entry.amount, 1, 1, 500000000),
    createdAt: entry.createdAt || Date.now(),
  };
  const saveLocal = () => {
    const { store } = getOrCreateLocalStore(uid);
    store.expenses[entry.id] = normalizedEntry;
    writeLocalStore(uid, store);
  };
  const firestoreAvailable = await checkFirestoreAvailable();
  if (!firestoreAvailable || !db) {
    saveLocal();
    return;
  }
  try {
    await setDoc(doc(db, 'users', uid, 'expenses', entry.id), {
      id: entry.id,
      ownerId: uid,
      monthId,
      day: safeDay,
      isoDate: safeIso,
      dateLabel: safeDateLabel,
      fullDateLabel: safeFullDateLabel,
      category: normalizedEntry.category,
      description: safeDesc,
      amount: normalizedEntry.amount,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    if (isFirestoreUnavailableError(error)) {
      disableFirestoreForSession();
      saveLocal();
      return;
    }
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateExpenseDoc(
  uid: string,
  monthId: MonthId,
  entry: ExpenseEntry
): Promise<void> {
  const path = `users/${uid}/expenses/${entry.id}`;
  const safeDay = finiteInt(entry.day, 1, 1, 31);
  const safeIso =
    entry.isoDate && /^\d{4}-\d{2}-\d{2}$/.test(entry.isoDate)
      ? entry.isoDate
      : resolveIsoForMonth(monthId, safeDay);
  const safeDateLabel = entry.dateLabel.trim().slice(0, 24) || safeIso;
  const safeFullDateLabel = entry.fullDateLabel.trim().slice(0, 48) || safeIso;
  const safeDesc = entry.description.trim().slice(0, 120) || 'Gasto';
  const normalizedCategory = sanitizeCategory(entry.category);
  const safeAmount = finiteInt(entry.amount, 1, 1, 500000000);
  const saveLocal = () => {
    const { store } = getOrCreateLocalStore(uid);
    const prev = store.expenses[entry.id];
    store.expenses[entry.id] = {
      id: entry.id,
      type: 'expense',
      monthId,
      day: safeDay,
      isoDate: safeIso,
      dateLabel: safeDateLabel,
      fullDateLabel: safeFullDateLabel,
      category: normalizedCategory,
      description: safeDesc,
      amount: safeAmount,
      createdAt: prev?.createdAt ?? entry.createdAt ?? Date.now(),
    };
    writeLocalStore(uid, store);
  };
  const firestoreAvailable = await checkFirestoreAvailable();
  if (!firestoreAvailable || !db) {
    saveLocal();
    return;
  }
  try {
    await updateDoc(doc(db, 'users', uid, 'expenses', entry.id), {
      monthId,
      day: safeDay,
      isoDate: safeIso,
      dateLabel: safeDateLabel,
      fullDateLabel: safeFullDateLabel,
      category: normalizedCategory,
      description: safeDesc,
      amount: safeAmount,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    if (isFirestoreUnavailableError(error)) {
      disableFirestoreForSession();
      saveLocal();
      return;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteExpenseDoc(
  uid: string,
  expenseId: string
): Promise<void> {
  const deleteLocal = () => {
    const { store } = getOrCreateLocalStore(uid);
    delete store.expenses[expenseId];
    writeLocalStore(uid, store);
  };
  const firestoreAvailable = await checkFirestoreAvailable();
  if (!firestoreAvailable || !db) {
    deleteLocal();
    return;
  }
  const path = `users/${uid}/expenses/${expenseId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'expenses', expenseId));
  } catch (error) {
    if (isFirestoreUnavailableError(error)) {
      disableFirestoreForSession();
      deleteLocal();
      return;
    }
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createIncomeDoc(
  uid: string,
  monthId: MonthId,
  entry: IncomeEntry
): Promise<void> {
  const path = `users/${uid}/incomes/${entry.id}`;
  const safeDay = finiteInt(entry.day, 1, 1, 31);
  const safeIso = /^\d{4}-\d{2}-\d{2}$/.test(entry.isoDate)
    ? entry.isoDate
    : resolveIsoForMonth(monthId, safeDay);
  const safeDateLabel = entry.dateLabel.trim().slice(0, 24) || safeIso;
  const safeFullDateLabel = entry.fullDateLabel.trim().slice(0, 48) || safeIso;
  const safeDesc = entry.description.trim().slice(0, 120) || 'Ingreso';
  const normalizedCategory = sanitizeIncomeCategory(entry.category);
  const normalizedMethod = sanitizePaymentMethod(entry.paymentMethod);
  const safeAmount = finiteInt(entry.amount, 1, 1, 500000000);
  const safeNotes = entry.notes && entry.notes.trim() ? entry.notes.trim().slice(0, 300) : undefined;
  const saveLocal = () => {
    const { store } = getOrCreateLocalStore(uid);
    store.incomes[entry.id] = {
      id: entry.id,
      type: 'income',
      monthId,
      day: safeDay,
      isoDate: safeIso,
      dateLabel: safeDateLabel,
      fullDateLabel: safeFullDateLabel,
      category: normalizedCategory,
      description: safeDesc,
      paymentMethod: normalizedMethod,
      notes: safeNotes,
      amount: safeAmount,
      createdAt: entry.createdAt || Date.now(),
    };
    writeLocalStore(uid, store);
  };
  const firestoreAvailable = await checkFirestoreAvailable();
  if (!firestoreAvailable || !db) {
    saveLocal();
    return;
  }
  try {
    const payload: Record<string, unknown> = {
      id: entry.id,
      ownerId: uid,
      monthId,
      day: safeDay,
      isoDate: safeIso,
      dateLabel: safeDateLabel,
      fullDateLabel: safeFullDateLabel,
      category: normalizedCategory,
      description: safeDesc,
      paymentMethod: normalizedMethod,
      amount: safeAmount,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (safeNotes) {
      payload.notes = safeNotes;
    }
    await setDoc(doc(db, 'users', uid, 'incomes', entry.id), payload);
  } catch (error) {
    if (isFirestoreUnavailableError(error)) {
      disableFirestoreForSession();
      saveLocal();
      return;
    }
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function createInvestmentDoc(
  uid: string,
  entry: InvestmentEntry
): Promise<void> {
  const path = `users/${uid}/investments/${entry.id}`;
  const todayIso = getLocalTodayISO();
  const safeStartDate = /^\d{4}-\d{2}-\d{2}$/.test(entry.startDate)
    ? entry.startDate
    : todayIso;
  const safeReturnDate = /^\d{4}-\d{2}-\d{2}$/.test(entry.returnDate)
    ? entry.returnDate
    : safeStartDate;
  const trimmedTitle = entry.title.trim().slice(0, 100);
  const safeTitle = trimmedTitle.length >= 2 ? trimmedTitle : 'Inversión';
  const normalizedType = sanitizeInvestmentType(entry.type);
  const safeInvested = finiteInt(entry.investedAmount, 0, 0, 1000000000);
  const safeMonthly = finiteInt(entry.monthlyContribution, 0, 0, 500000000);
  const safeReturn = finiteInt(entry.expectedReturnAmount, 0, 0, 1000000000);
  const safeStatus: InvestmentStatus = entry.status === 'Finalizada' ? 'Finalizada' : 'Activa';
  const safeNotes = entry.notes && entry.notes.trim() ? entry.notes.trim().slice(0, 300) : undefined;
  const saveLocal = () => {
    const { store } = getOrCreateLocalStore(uid);
    store.investments[entry.id] = {
      id: entry.id,
      title: safeTitle,
      type: normalizedType,
      investedAmount: safeInvested,
      monthlyContribution: safeMonthly,
      expectedReturnAmount: safeReturn,
      startDate: safeStartDate,
      returnDate: safeReturnDate,
      status: safeStatus,
      notes: safeNotes,
      createdAt: entry.createdAt || Date.now(),
    };
    writeLocalStore(uid, store);
  };
  const firestoreAvailable = await checkFirestoreAvailable();
  if (!firestoreAvailable || !db) {
    saveLocal();
    return;
  }
  try {
    const payload: Record<string, unknown> = {
      id: entry.id,
      ownerId: uid,
      title: safeTitle,
      type: normalizedType,
      investedAmount: safeInvested,
      monthlyContribution: safeMonthly,
      expectedReturnAmount: safeReturn,
      startDate: safeStartDate,
      returnDate: safeReturnDate,
      status: safeStatus,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (safeNotes) {
      payload.notes = safeNotes;
    }
    await setDoc(doc(db, 'users', uid, 'investments', entry.id), payload);
  } catch (error) {
    if (isFirestoreUnavailableError(error)) {
      disableFirestoreForSession();
      saveLocal();
      return;
    }
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateInvestmentDoc(
  uid: string,
  entry: InvestmentEntry,
  markFinalizedOnly = false
): Promise<void> {
  const path = `users/${uid}/investments/${entry.id}`;
  const todayIso = getLocalTodayISO();
  const safeStartDate = /^\d{4}-\d{2}-\d{2}$/.test(entry.startDate)
    ? entry.startDate
    : todayIso;
  const safeReturnDate = /^\d{4}-\d{2}-\d{2}$/.test(entry.returnDate)
    ? entry.returnDate
    : safeStartDate;
  const trimmedTitle = entry.title.trim().slice(0, 100);
  const safeTitle = trimmedTitle.length >= 2 ? trimmedTitle : 'Inversión';
  const normalizedType = sanitizeInvestmentType(entry.type);
  const safeInvested = finiteInt(entry.investedAmount, 0, 0, 1000000000);
  const safeMonthly = finiteInt(entry.monthlyContribution, 0, 0, 500000000);
  const safeReturn = finiteInt(entry.expectedReturnAmount, 0, 0, 1000000000);
  const safeNotes = entry.notes ? entry.notes.trim().slice(0, 300) : '';
  const saveLocal = () => {
    const { store } = getOrCreateLocalStore(uid);
    const prev = store.investments[entry.id];
    if (markFinalizedOnly && prev) {
      store.investments[entry.id] = { ...prev, status: 'Finalizada' };
    } else {
      store.investments[entry.id] = {
        id: entry.id,
        title: safeTitle,
        type: normalizedType,
        investedAmount: safeInvested,
        monthlyContribution: safeMonthly,
        expectedReturnAmount: safeReturn,
        startDate: safeStartDate,
        returnDate: safeReturnDate,
        status: markFinalizedOnly ? 'Finalizada' : prev?.status ?? entry.status,
        notes: safeNotes || undefined,
        createdAt: prev?.createdAt ?? entry.createdAt ?? Date.now(),
      };
    }
    writeLocalStore(uid, store);
  };
  const firestoreAvailable = await checkFirestoreAvailable();
  if (!firestoreAvailable || !db) {
    saveLocal();
    return;
  }
  try {
    if (markFinalizedOnly) {
      await updateDoc(doc(db, 'users', uid, 'investments', entry.id), {
        status: 'Finalizada',
        updatedAt: serverTimestamp(),
      });
      return;
    }

    const payload: Record<string, unknown> = {
      title: safeTitle,
      type: normalizedType,
      investedAmount: safeInvested,
      monthlyContribution: safeMonthly,
      expectedReturnAmount: safeReturn,
      startDate: safeStartDate,
      returnDate: safeReturnDate,
      notes: safeNotes,
      updatedAt: serverTimestamp(),
    };
    await updateDoc(doc(db, 'users', uid, 'investments', entry.id), payload);
  } catch (error) {
    if (isFirestoreUnavailableError(error)) {
      disableFirestoreForSession();
      saveLocal();
      return;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteInvestmentDoc(
  uid: string,
  investmentId: string
): Promise<void> {
  const deleteLocal = () => {
    const { store } = getOrCreateLocalStore(uid);
    delete store.investments[investmentId];
    writeLocalStore(uid, store);
  };
  const firestoreAvailable = await checkFirestoreAvailable();
  if (!firestoreAvailable || !db) {
    deleteLocal();
    return;
  }
  const path = `users/${uid}/investments/${investmentId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'investments', investmentId));
  } catch (error) {
    if (isFirestoreUnavailableError(error)) {
      disableFirestoreForSession();
      deleteLocal();
      return;
    }
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

function sanitizeCardBrand(raw: unknown): CreditCardBrand {
  if (typeof raw === 'string') {
    const found = CREDIT_CARD_BRANDS.find((b) => b === raw);
    if (found) return found;
  }
  return 'Visa';
}

function sanitizeCardTheme(raw: unknown): CreditCardColorTheme {
  if (typeof raw === 'string') {
    const found = CREDIT_CARD_COLOR_THEMES.find((t) => t.id === raw);
    if (found) return found.id;
  }
  return 'violet';
}

function sanitizeLast4(raw: unknown): string {
  const digits = String(raw ?? '')
    .replace(/\D/g, '')
    .slice(-4);
  return digits.padStart(4, '0');
}

function sanitizeExpiryLabel(raw: unknown): string {
  const val = typeof raw === 'string' ? raw.trim() : '';
  return /^(0[1-9]|1[0-2])\/\d{2}$/.test(val) ? val : '';
}

function sanitizeCardAlias(rawAlias: string, bankName: string, brand: CreditCardBrand): string {
  const trimmed = rawAlias.trim().slice(0, 60);
  if (trimmed.length >= 2) return trimmed;
  const fallback = `${bankName.trim() || 'Mi'} ${brand}`.trim().slice(0, 60);
  return fallback.length >= 2 ? fallback : 'Tarjeta';
}

export async function createCreditCardDoc(
  uid: string,
  entry: CreditCardEntry
): Promise<void> {
  const path = `users/${uid}/creditCards/${entry.id}`;
  const safeBrand = sanitizeCardBrand(entry.brand);
  const safeBank = entry.bankName.trim().slice(0, 60) || 'Banco';
  const normalizedCard: CreditCardEntry = {
    id: entry.id,
    alias: sanitizeCardAlias(entry.alias, safeBank, safeBrand),
    bankName: safeBank,
    brand: safeBrand,
    last4: sanitizeLast4(entry.last4),
    cardholderName: entry.cardholderName.trim().slice(0, 60),
    expiryLabel: sanitizeExpiryLabel(entry.expiryLabel),
    creditLimit: finiteInt(entry.creditLimit, 0, 0, 1000000000),
    currentDebt: finiteInt(entry.currentDebt, 0, 0, 1000000000),
    cutoffDay: finiteInt(entry.cutoffDay, 15, 1, 31),
    paymentDay: finiteInt(entry.paymentDay, 5, 1, 31),
    colorTheme: sanitizeCardTheme(entry.colorTheme),
    createdAt: entry.createdAt || Date.now(),
  };
  const saveLocal = () => {
    const { store } = getOrCreateLocalStore(uid);
    store.creditCards[entry.id] = normalizedCard;
    writeLocalStore(uid, store);
  };
  const firestoreAvailable = await checkFirestoreAvailable();
  if (!firestoreAvailable || !db) {
    saveLocal();
    return;
  }
  try {
    await setDoc(doc(db, 'users', uid, 'creditCards', entry.id), {
      id: normalizedCard.id,
      ownerId: uid,
      alias: normalizedCard.alias,
      bankName: normalizedCard.bankName,
      brand: normalizedCard.brand,
      last4: normalizedCard.last4,
      cardholderName: normalizedCard.cardholderName,
      expiryLabel: normalizedCard.expiryLabel,
      creditLimit: normalizedCard.creditLimit,
      currentDebt: normalizedCard.currentDebt,
      cutoffDay: normalizedCard.cutoffDay,
      paymentDay: normalizedCard.paymentDay,
      colorTheme: normalizedCard.colorTheme,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    if (isFirestoreUnavailableError(error)) {
      disableFirestoreForSession();
      saveLocal();
      return;
    }
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCreditCardDoc(
  uid: string,
  entry: CreditCardEntry
): Promise<void> {
  const path = `users/${uid}/creditCards/${entry.id}`;
  const safeBrand = sanitizeCardBrand(entry.brand);
  const safeBank = entry.bankName.trim().slice(0, 60) || 'Banco';
  const normalizedCard: CreditCardEntry = {
    id: entry.id,
    alias: sanitizeCardAlias(entry.alias, safeBank, safeBrand),
    bankName: safeBank,
    brand: safeBrand,
    last4: sanitizeLast4(entry.last4),
    cardholderName: entry.cardholderName.trim().slice(0, 60),
    expiryLabel: sanitizeExpiryLabel(entry.expiryLabel),
    creditLimit: finiteInt(entry.creditLimit, 0, 0, 1000000000),
    currentDebt: finiteInt(entry.currentDebt, 0, 0, 1000000000),
    cutoffDay: finiteInt(entry.cutoffDay, 15, 1, 31),
    paymentDay: finiteInt(entry.paymentDay, 5, 1, 31),
    colorTheme: sanitizeCardTheme(entry.colorTheme),
    createdAt: entry.createdAt || Date.now(),
  };
  const saveLocal = () => {
    const { store } = getOrCreateLocalStore(uid);
    const prev = store.creditCards[entry.id];
    store.creditCards[entry.id] = {
      ...normalizedCard,
      createdAt: prev?.createdAt ?? normalizedCard.createdAt,
    };
    writeLocalStore(uid, store);
  };
  const firestoreAvailable = await checkFirestoreAvailable();
  if (!firestoreAvailable || !db) {
    saveLocal();
    return;
  }
  try {
    await updateDoc(doc(db, 'users', uid, 'creditCards', entry.id), {
      alias: normalizedCard.alias,
      bankName: normalizedCard.bankName,
      brand: normalizedCard.brand,
      last4: normalizedCard.last4,
      cardholderName: normalizedCard.cardholderName,
      expiryLabel: normalizedCard.expiryLabel,
      creditLimit: normalizedCard.creditLimit,
      currentDebt: normalizedCard.currentDebt,
      cutoffDay: normalizedCard.cutoffDay,
      paymentDay: normalizedCard.paymentDay,
      colorTheme: normalizedCard.colorTheme,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    if (isFirestoreUnavailableError(error)) {
      disableFirestoreForSession();
      saveLocal();
      return;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCreditCardDoc(
  uid: string,
  cardId: string
): Promise<void> {
  const deleteLocal = () => {
    const { store } = getOrCreateLocalStore(uid);
    delete store.creditCards[cardId];
    writeLocalStore(uid, store);
  };
  const firestoreAvailable = await checkFirestoreAvailable();
  if (!firestoreAvailable || !db) {
    deleteLocal();
    return;
  }
  const path = `users/${uid}/creditCards/${cardId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'creditCards', cardId));
  } catch (error) {
    if (isFirestoreUnavailableError(error)) {
      disableFirestoreForSession();
      deleteLocal();
      return;
    }
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeToUserBudgetData(
  uid: string,
  callbacks: {
    onMonthConfigs: (configs: MonthConfigDoc[]) => void;
    onExpenses: (expenses: ExpenseEntry[]) => void;
    onIncomes: (incomes: IncomeEntry[]) => void;
    onInvestments: (investments: InvestmentEntry[]) => void;
    onCreditCards: (cards: CreditCardEntry[]) => void;
    onInitialReady: () => void;
    onFallbackActivated?: () => void;
    onError?: (err: Error) => void;
  }
): () => void {
  let loadedBits = 0;
  let fallbackActive = false;
  let disposed = false;
  const firestoreUnsubs: Array<() => void> = [];

  const stopFirestoreListeners = () => {
    while (firestoreUnsubs.length > 0) {
      const fn = firestoreUnsubs.pop();
      try {
        fn?.();
      } catch {
        // ignore unsubscribe errors
      }
    }
  };

  const emitLocalSnapshot = () => {
    if (disposed) return;
    const { store } = getOrCreateLocalStore(uid);
    callbacks.onMonthConfigs(Object.values(store.monthConfigs));
    callbacks.onExpenses(Object.values(store.expenses));
    callbacks.onIncomes(Object.values(store.incomes));
    callbacks.onInvestments(
      Object.values(store.investments).sort((a, b) => b.createdAt - a.createdAt)
    );
    callbacks.onCreditCards(
      Object.values(store.creditCards).sort((a, b) => b.createdAt - a.createdAt)
    );
  };

  let set = localListeners.get(uid);
  if (!set) {
    set = new Set();
    localListeners.set(uid, set);
  }
  const localListener = () => {
    if (!fallbackActive && isFirestoreDisabledForSession()) {
      activateFallback();
      return;
    }
    if (fallbackActive) {
      emitLocalSnapshot();
    }
  };
  set.add(localListener);

  const activateFallback = () => {
    if (fallbackActive || disposed) return;
    fallbackActive = true;
    stopFirestoreListeners();
    disableFirestoreForSession();
    emitLocalSnapshot();
    callbacks.onFallbackActivated?.();
    callbacks.onInitialReady();
  };

  const markLoaded = (bit: number) => {
    if (fallbackActive || disposed) return;
    loadedBits |= bit;
    if ((loadedBits & 31) === 31) {
      callbacks.onInitialReady();
    }
  };

  const reportSnapshotError = (error: unknown, path: string) => {
    if (disposed) return;
    if (isFirestoreUnavailableError(error)) {
      activateFallback();
      return;
    }
    try {
      handleFirestoreError(error, OperationType.LIST, path);
    } catch (wrapped) {
      if (callbacks.onError) {
        callbacks.onError(
          wrapped instanceof Error ? wrapped : new Error(String(wrapped))
        );
      } else {
        throw wrapped;
      }
    }
  };

  const startFirestoreListeners = () => {
    if (disposed || fallbackActive || !db) return;

    const monthConfigsPath = `users/${uid}/monthConfigs`;
    firestoreUnsubs.push(
      onSnapshot(
        query(
          collection(db, monthConfigsPath),
          where('ownerId', '==', uid),
          limit(36)
        ),
        (snapshot) => {
          if (fallbackActive || disposed) return;
          const list: MonthConfigDoc[] = snapshot.docs.map((d) => {
            const data = d.data();
            return {
              monthId: (data.monthId || d.id) as MonthId,
              monthlyBudget: Number(data.monthlyBudget ?? 0),
              configured: Boolean(data.configured),
            };
          });
          callbacks.onMonthConfigs(list);
          markLoaded(1);
        },
        (error) => {
          reportSnapshotError(error, monthConfigsPath);
        }
      )
    );

    const expensesPath = `users/${uid}/expenses`;
    firestoreUnsubs.push(
      onSnapshot(
        query(
          collection(db, expensesPath),
          where('ownerId', '==', uid),
          limit(300)
        ),
        (snapshot) => {
          if (fallbackActive || disposed) return;
          const list: ExpenseEntry[] = snapshot.docs.map((d) => {
            const data = d.data();
            const monthId = (data.monthId || 'diciembre-2026') as MonthId;
            const monthDef =
              MONTH_DEFINITIONS.find((m) => m.id === monthId) ??
              MONTH_DEFINITIONS[11];
            const day = Number(data.day ?? 1);
            const isoDate =
              typeof data.isoDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(data.isoDate)
                ? data.isoDate
                : buildIsoDateForMonth(monthDef, day);
            return {
              id: String(data.id || d.id),
              type: 'expense',
              monthId,
              day,
              isoDate,
              dateLabel: String(data.dateLabel || ''),
              fullDateLabel: String(data.fullDateLabel || ''),
              category: sanitizeCategory(data.category),
              description: String(data.description || ''),
              amount: Number(data.amount ?? 0),
              createdAt: toMillis(data.createdAt),
            };
          });
          callbacks.onExpenses(list);
          markLoaded(2);
        },
        (error) => {
          reportSnapshotError(error, expensesPath);
        }
      )
    );

    const incomesPath = `users/${uid}/incomes`;
    firestoreUnsubs.push(
      onSnapshot(
        query(
          collection(db, incomesPath),
          where('ownerId', '==', uid),
          limit(200)
        ),
        (snapshot) => {
          if (fallbackActive || disposed) return;
          const todayIso = getLocalTodayISO();
          const list: IncomeEntry[] = snapshot.docs.map((d) => {
            const data = d.data();
            return {
              id: String(data.id || d.id),
              type: 'income',
              monthId: (data.monthId || 'diciembre-2026') as MonthId,
              isoDate:
                typeof data.isoDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(data.isoDate)
                  ? data.isoDate
                  : todayIso,
              day: Number(data.day ?? 1),
              dateLabel: String(data.dateLabel || ''),
              fullDateLabel: String(data.fullDateLabel || ''),
              category: sanitizeIncomeCategory(data.category),
              description: String(data.description || ''),
              paymentMethod: sanitizePaymentMethod(data.paymentMethod),
              notes: typeof data.notes === 'string' ? data.notes : undefined,
              amount: Number(data.amount ?? 0),
              createdAt: toMillis(data.createdAt),
            };
          });
          callbacks.onIncomes(list);
          markLoaded(4);
        },
        (error) => {
          reportSnapshotError(error, incomesPath);
        }
      )
    );

    const investmentsPath = `users/${uid}/investments`;
    firestoreUnsubs.push(
      onSnapshot(
        query(
          collection(db, investmentsPath),
          where('ownerId', '==', uid),
          limit(100)
        ),
        (snapshot) => {
          if (fallbackActive || disposed) return;
          const todayIso = getLocalTodayISO();
          const list: InvestmentEntry[] = snapshot.docs
            .map((d) => {
              const data = d.data();
              return {
                id: String(data.id || d.id),
                title: String(data.title || ''),
                type: sanitizeInvestmentType(data.type),
                investedAmount: Number(data.investedAmount ?? 0),
                monthlyContribution: Number(data.monthlyContribution ?? 0),
                expectedReturnAmount: Number(data.expectedReturnAmount ?? 0),
                startDate:
                  typeof data.startDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(data.startDate)
                    ? data.startDate
                    : todayIso,
                returnDate:
                  typeof data.returnDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(data.returnDate)
                    ? data.returnDate
                    : todayIso,
                status: (data.status === 'Finalizada'
                  ? 'Finalizada'
                  : 'Activa') as InvestmentStatus,
                notes: typeof data.notes === 'string' ? data.notes : undefined,
                createdAt: toMillis(data.createdAt),
              };
            })
            .sort((a, b) => b.createdAt - a.createdAt);
          callbacks.onInvestments(list);
          markLoaded(8);
        },
        (error) => {
          reportSnapshotError(error, investmentsPath);
        }
      )
    );

    const creditCardsPath = `users/${uid}/creditCards`;
    firestoreUnsubs.push(
      onSnapshot(
        query(
          collection(db, creditCardsPath),
          where('ownerId', '==', uid),
          limit(40)
        ),
        (snapshot) => {
          if (fallbackActive || disposed) return;
          const list: CreditCardEntry[] = snapshot.docs
            .map((d) => {
              const data = d.data();
              return {
                id: String(data.id || d.id),
                alias: String(data.alias || 'Mi tarjeta'),
                bankName: String(data.bankName || 'Banco'),
                brand: sanitizeCardBrand(data.brand),
                last4: sanitizeLast4(data.last4),
                cardholderName: String(data.cardholderName || ''),
                expiryLabel: sanitizeExpiryLabel(data.expiryLabel),
                creditLimit: Number(data.creditLimit ?? 0),
                currentDebt: Number(data.currentDebt ?? 0),
                cutoffDay: Number(data.cutoffDay ?? 15),
                paymentDay: Number(data.paymentDay ?? 5),
                colorTheme: sanitizeCardTheme(data.colorTheme),
                createdAt: toMillis(data.createdAt),
              };
            })
            .sort((a, b) => b.createdAt - a.createdAt);
          callbacks.onCreditCards(list);
          markLoaded(16);
        },
        (error) => {
          reportSnapshotError(error, creditCardsPath);
        }
      )
    );
  };

  if (isFirestoreDisabledForSession() || !db) {
    activateFallback();
  } else {
    void checkFirestoreAvailable().then((available) => {
      if (disposed || fallbackActive) return;
      if (!available) {
        activateFallback();
      } else {
        startFirestoreListeners();
      }
    });
  }

  return () => {
    disposed = true;
    const listeners = localListeners.get(uid);
    if (listeners) {
      listeners.delete(localListener);
      if (listeners.size === 0) {
        localListeners.delete(uid);
      }
    }
    stopFirestoreListeners();
  };
}
