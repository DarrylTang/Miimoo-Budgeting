'use client';

import { useState, useEffect, useCallback, useMemo, createContext, useContext, useRef } from 'react';
import { Transaction, Account, RecurringRule, CategoryItem, CreditCard, CardColorTheme, MonthlyBudget } from '@/types';
import { ConvexError } from 'convex/values';
import { getConvexClient } from '@/lib/convexClient';
import { api } from '../../convex/_generated/api';
import { mergeSnapshots } from '../../convex/syncMerge';
import { EMPTY_BUDGET, setBudgetFrom } from '@/lib/budget';
import { DEFAULT_INPUTS, EMPTY_PLANNER, sanitizePlanner, type PlannerInputs, type PlannerState } from '@/lib/planner';

/**
 * Returns current date formatted as YYYY-MM-DD in user's local timezone.
 */
export function getLocalDateString(d: Date = new Date()): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Accurately advances a date string (YYYY-MM-DD) across recurrence intervals,
 * preserving specific days of month (e.g. 31st or 1st) across variable-length months without drifting.
 */
export function advanceNextDateString(
  dateStr: string,
  frequency: 'daily' | 'weekly' | 'monthly' | 'yearly',
  dayOfMonth?: number
): string {
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  const year = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10); // 1-12
  const day = parseInt(parts[2], 10);

  if (frequency === 'daily') {
    const d = new Date(year, month - 1, day);
    d.setDate(d.getDate() + 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  if (frequency === 'weekly') {
    const d = new Date(year, month - 1, day);
    d.setDate(d.getDate() + 7);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  if (frequency === 'monthly') {
    const targetDay = dayOfMonth ?? day;
    let nextYear = year;
    let nextMonth = month + 1;
    if (nextMonth > 12) {
      nextMonth = 1;
      nextYear += 1;
    }
    const maxDays = new Date(nextYear, nextMonth, 0).getDate();
    const actualDay = Math.min(targetDay, maxDays);
    return `${nextYear}-${String(nextMonth).padStart(2, '0')}-${String(actualDay).padStart(2, '0')}`;
  }

  if (frequency === 'yearly') {
    const targetDay = dayOfMonth ?? day;
    const nextYear = year + 1;
    const maxDays = new Date(nextYear, month, 0).getDate();
    const actualDay = Math.min(targetDay, maxDays);
    return `${nextYear}-${String(month).padStart(2, '0')}-${String(actualDay).padStart(2, '0')}`;
  }

  return dateStr;
}

export const DEFAULT_CATEGORIES: CategoryItem[] = [
  { id: 'cat-food', name: 'Food', icon: 'UtensilsCrossed', color: '#F46C6C', bgColor: '#FFF0F0', type: 'expense' },
  { id: 'cat-entertainment', name: 'Entertainment', icon: 'Sparkles', color: '#8B5CF6', bgColor: '#F5F3FF', type: 'expense' },
  { id: 'cat-transport', name: 'Transportation', icon: 'Car', color: '#10B981', bgColor: '#ECFDF5', type: 'expense' },
  { id: 'cat-groceries', name: 'Groceries', icon: 'ShoppingCart', color: '#58B5A7', bgColor: '#E8F8F5', type: 'expense' },
  { id: 'cat-clothing', name: 'Clothing', icon: 'Shirt', color: '#F97316', bgColor: '#FFF7ED', type: 'expense' },
  { id: 'cat-utilities', name: 'Utilities', icon: 'Zap', color: '#E89E38', bgColor: '#FFF7ED', type: 'expense' },
  { id: 'cat-health', name: 'Health', icon: 'HeartPulse', color: '#EC4899', bgColor: '#FDF2F8', type: 'expense' },
  { id: 'cat-insurance', name: 'Insurance', icon: 'ShieldCheck', color: '#6366F1', bgColor: '#EEF2FF', type: 'expense' },
  { id: 'cat-shopping', name: 'Shopping', icon: 'ShoppingBag', color: '#06B6D4', bgColor: '#ECFEFF', type: 'expense' },
  { id: 'cat-salary', name: 'Salary', icon: 'BadgeDollarSign', color: '#10B981', bgColor: '#ECFDF5', type: 'income' },
  { id: 'cat-freelance', name: 'Side Income', icon: 'Coins', color: '#14B8A6', bgColor: '#F0FDFA', type: 'income' },
  { id: 'cat-transfer', name: 'Transfer', icon: 'ArrowRightLeft', color: '#64748B', bgColor: '#F1F5F9', type: 'both' },
];

export const DEMO_ACCOUNTS: Account[] = [
  { id: 'acc-main', name: 'Main Account (Local)', type: 'local', currency: 'SGD', balance: 4850.50, isDefault: true, color: '#F46C6C' },
  { id: 'acc-overseas', name: 'Overseas Card', type: 'overseas', currency: 'SGD', balance: 620.00, color: '#58B5A7' },
];

export const CLEAN_ACCOUNTS: Account[] = [
  { id: 'acc-main', name: 'Main Account (Local)', type: 'local', currency: 'SGD', balance: 0.00, openingBalance: 0, isDefault: true, color: '#F46C6C' },
  { id: 'acc-overseas', name: 'Overseas Card', type: 'overseas', currency: 'SGD', balance: 0.00, openingBalance: 0, color: '#58B5A7' },
];

export const DEFAULT_ACCOUNTS: Account[] = CLEAN_ACCOUNTS;

export const DEFAULT_CREDIT_CARDS: CreditCard[] = [
  {
    id: 'card-dbs',
    name: 'DBS Live Fresh',
    cardColor: 'from-[#FF5E62] to-[#FF9966]',
    maxSpendLimit: 2500,
    minSpendRequirement: 600,
    billingCycleStartDay: 1,
    rewardCategories: ['Food', 'Shopping', 'Entertainment'],
    isDefault: true,
    colorTheme: 'coral',
    maxLimit: 2500,
    minSpend: 600,
    billingCycleDay: 1,
  },
  {
    id: 'card-citi',
    name: 'Citi Cash Back',
    cardColor: 'from-[#0F2027] via-[#203A43] to-[#2C5364]',
    maxSpendLimit: 3500,
    minSpendRequirement: 800,
    billingCycleStartDay: 1,
    rewardCategories: ['Groceries', 'Utilities', 'Transportation'],
    isDefault: false,
    colorTheme: 'ocean',
    maxLimit: 3500,
    minSpend: 800,
    billingCycleDay: 1,
  },
];

export const DEFAULT_CARDS = DEFAULT_CREDIT_CARDS;

export const DEFAULT_RECURRING: RecurringRule[] = [
  { id: 'rec-1', title: 'Monthly Salary', amount: 1185.00, type: 'income', category: 'Salary', accountId: 'acc-main', frequency: 'monthly', nextDate: '2026-10-01', startDate: '2026-09-01', dayOfMonth: 1, isActive: true },
  { id: 'rec-2', title: 'House maintenance', amount: 100.00, type: 'expense', category: 'Housing', accountId: 'acc-main', frequency: 'monthly', nextDate: '2026-10-01', startDate: '2026-09-01', dayOfMonth: 1, isActive: true },
  { id: 'rec-3', title: 'SP Services Utilities', amount: 115.40, type: 'expense', category: 'Utilities', accountId: 'acc-main', frequency: 'monthly', nextDate: '2026-10-12', startDate: '2026-09-12', dayOfMonth: 12, isActive: true },
  { id: 'rec-4', title: 'Gym & Club membership', amount: 45.00, type: 'expense', category: 'Health', accountId: 'acc-main', frequency: 'monthly', nextDate: '2026-10-15', startDate: '2026-09-15', dayOfMonth: 15, isActive: true },
];

export const DEFAULT_QUICK_TAGS = [
  'for fam dinner',
  'Dinner for fam',
  'Malaysia spenditure',
  'JB food',
  'yakiniku',
  'Didi birthday cake',
  'premium soup',
  'pizza',
  'Liquor',
  'tori q',
  'Grab ride',
  'FairPrice groceries',
  'Kopi & toast',
  'Gas petrol',
];

export const DEMO_TRANSACTIONS: Transaction[] = [
  // 2026-09-19
  { id: 'tx-1', type: 'expense', amount: 34.44, category: 'Food', accountId: 'acc-main', cardId: 'card-dbs', date: '2026-09-19', memo: 'Dinner for fam', createdAt: 1789800000000 },
  { id: 'tx-2', type: 'expense', amount: 18.20, category: 'Food', accountId: 'acc-overseas', date: '2026-09-19', memo: 'Malaysia spenditure', createdAt: 1789799000000 },
  { id: 'tx-3', type: 'expense', amount: 12.50, category: 'Food', accountId: 'acc-overseas', date: '2026-09-19', memo: 'JB food', createdAt: 1789798000000 },
  
  // 2026-09-18
  { id: 'tx-4', type: 'expense', amount: 45.80, category: 'Food', accountId: 'acc-main', cardId: 'card-dbs', date: '2026-09-18', memo: 'yakiniku', createdAt: 1789700000000 },
  { id: 'tx-5', type: 'expense', amount: 8.90, category: 'Food', accountId: 'acc-main', cardId: 'card-dbs', date: '2026-09-18', memo: 'tori q', createdAt: 1789699000000 },
  { id: 'tx-6', type: 'expense', amount: 62.30, category: 'Groceries', accountId: 'acc-main', cardId: 'card-citi', date: '2026-09-18', memo: 'FairPrice groceries', createdAt: 1789698000000 },
  
  // 2026-09-15
  { id: 'tx-7', type: 'expense', amount: 198.44, category: 'Entertainment', accountId: 'acc-main', cardId: 'card-dbs', date: '2026-09-15', memo: 'Didi birthday party', createdAt: 1789400000000 },
  { id: 'tx-8', type: 'expense', amount: 3.20, category: 'Transportation', accountId: 'acc-main', cardId: 'card-citi', date: '2026-09-15', memo: 'MRT transport', createdAt: 1789399000000 },
  { id: 'tx-9', type: 'expense', amount: 14.50, category: 'Food', accountId: 'acc-main', cardId: 'card-dbs', date: '2026-09-15', memo: 'premium soup', createdAt: 1789398000000 },

  // 2026-09-12
  { id: 'tx-10', type: 'expense', amount: 28.00, category: 'Food', accountId: 'acc-main', cardId: 'card-dbs', date: '2026-09-12', memo: 'pizza', createdAt: 1789100000000 },
  { id: 'tx-11', type: 'expense', amount: 42.00, category: 'Entertainment', accountId: 'acc-main', cardId: 'card-dbs', date: '2026-09-12', memo: 'Liquor', createdAt: 1789099000000 },
  { id: 'tx-12', type: 'expense', amount: 115.40, category: 'Utilities', accountId: 'acc-main', cardId: 'card-citi', date: '2026-09-12', memo: 'SP Services Utilities', createdAt: 1789098000000 },

  // 2026-09-08
  { id: 'tx-13', type: 'expense', amount: 48.00, category: 'Food', accountId: 'acc-main', cardId: 'card-dbs', date: '2026-09-08', memo: 'for fam dinner', createdAt: 1788750000000 },
  { id: 'tx-14', type: 'expense', amount: 16.50, category: 'Transportation', accountId: 'acc-main', cardId: 'card-citi', date: '2026-09-08', memo: 'Grab ride', createdAt: 1788749000000 },

  // 2026-09-05
  { id: 'tx-15', type: 'expense', amount: 29.90, category: 'Clothing', accountId: 'acc-main', cardId: 'card-dbs', date: '2026-09-05', memo: 'Uniqlo T-shirt', createdAt: 1788500000000 },
  { id: 'tx-16', type: 'expense', amount: 10.32, category: 'Health', accountId: 'acc-main', cardId: 'card-dbs', date: '2026-09-05', memo: 'Pharmacy vitamins', createdAt: 1788499000000 },

  // 2026-09-01
  { id: 'tx-17', type: 'income', amount: 1185.00, category: 'Salary', accountId: 'acc-main', date: '2026-09-01', memo: 'Monthly Salary', createdAt: 1788100000000 },
  { id: 'tx-18', type: 'expense', amount: 100.00, category: 'Housing', accountId: 'acc-main', date: '2026-09-01', memo: 'House maintenance', createdAt: 1788099000000 },

  // Prior months in 2026 for rich analytics bar charts
  // Jan 2026
  { id: 'tx-jan-inc', type: 'income', amount: 2400.00, category: 'Salary', accountId: 'acc-main', date: '2026-01-01', memo: 'Salary Jan', createdAt: 1767225600000 },
  { id: 'tx-jan-1', type: 'expense', amount: 1332.17, category: 'Food', accountId: 'acc-main', date: '2026-01-15', memo: 'Jan expenses', createdAt: 1768435200000 },

  // Feb 2026
  { id: 'tx-feb-inc', type: 'income', amount: 2400.00, category: 'Salary', accountId: 'acc-main', date: '2026-02-01', memo: 'Salary Feb', createdAt: 1769904000000 },
  { id: 'tx-feb-1', type: 'expense', amount: 1641.07, category: 'Entertainment', accountId: 'acc-main', date: '2026-02-14', memo: 'Feb expenses & CNY', createdAt: 1771027200000 },

  // Mar 2026
  { id: 'tx-mar-inc', type: 'income', amount: 2400.00, category: 'Salary', accountId: 'acc-main', date: '2026-03-01', memo: 'Salary Mar', createdAt: 1772323200000 },
  { id: 'tx-mar-1', type: 'expense', amount: 1120.50, category: 'Groceries', accountId: 'acc-main', date: '2026-03-20', memo: 'Mar living expenses', createdAt: 1773964800000 },

  // Apr 2026
  { id: 'tx-apr-inc', type: 'income', amount: 2400.00, category: 'Salary', accountId: 'acc-main', date: '2026-04-01', memo: 'Salary Apr', createdAt: 1775001600000 },
  { id: 'tx-apr-1', type: 'expense', amount: 980.20, category: 'Housing', accountId: 'acc-main', date: '2026-04-10', memo: 'Apr bills', createdAt: 1775779200000 },

  // May 2026
  { id: 'tx-may-inc', type: 'income', amount: 2400.00, category: 'Salary', accountId: 'acc-main', date: '2026-05-01', memo: 'Salary May', createdAt: 1777593600000 },
  { id: 'tx-may-1', type: 'expense', amount: 1450.00, category: 'Food', accountId: 'acc-main', date: '2026-05-22', memo: 'May food & outings', createdAt: 1779408000000 },

  // Jun 2026
  { id: 'tx-jun-inc', type: 'income', amount: 2600.00, category: 'Salary', accountId: 'acc-main', date: '2026-06-01', memo: 'Salary Jun + bonus', createdAt: 1780272000000 },
  { id: 'tx-jun-1', type: 'expense', amount: 1280.90, category: 'Clothing', accountId: 'acc-main', date: '2026-06-18', memo: 'Jun shopping & mid-year', createdAt: 1781740800000 },

  // Jul 2026
  { id: 'tx-jul-inc', type: 'income', amount: 2400.00, category: 'Salary', accountId: 'acc-main', date: '2026-07-01', memo: 'Salary Jul', createdAt: 1782864000000 },
  { id: 'tx-jul-1', type: 'expense', amount: 1510.40, category: 'Entertainment', accountId: 'acc-main', date: '2026-07-25', memo: 'Jul travel & dining', createdAt: 1784937600000 },

  // Aug 2026
  { id: 'tx-aug-inc', type: 'income', amount: 2400.00, category: 'Salary', accountId: 'acc-main', date: '2026-08-01', memo: 'Salary Aug', createdAt: 1785542400000 },
  { id: 'tx-aug-1', type: 'expense', amount: 1390.00, category: 'Utilities', accountId: 'acc-main', date: '2026-08-16', memo: 'Aug living expenses', createdAt: 1786838400000 },
];

export const INITIAL_TRANSACTIONS: Transaction[] = [];

const AUTH_TOKEN_KEY = 'miimoo_auth_session_v2';
export const LAST_SYNCED_KEY = 'miimoo_last_synced_at';
export const DELETED_IDS_KEY = 'miimoo_deleted_ids_v1';

const STORAGE_KEY = 'miimoo_budget_data_v1';

function getSessionToken(): string | null {
  try {
    return localStorage.getItem(AUTH_TOKEN_KEY);
  } catch {
    return null;
  }
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Net effect of transactions on each account (income +, expense/transfer-out -, transfer-in +). */
function netByAccount(transactions: Transaction[]): Record<string, number> {
  const net: Record<string, number> = {};
  for (const t of transactions) {
    const amt = Number(t.amount) || 0;
    net[t.accountId] = (net[t.accountId] || 0) + (t.type === 'income' ? amt : -amt);
    if (t.type === 'transfer' && t.toAccountId) net[t.toAccountId] = (net[t.toAccountId] || 0) + amt;
  }
  return net;
}

/**
 * Legacy accounts stored a running balance. Convert to an opening balance that reproduces the
 * balance shown today; balance is then always derived from transactions so devices can't drift.
 */
function withOpeningBalances(accounts: Account[], transactions: Transaction[]): Account[] {
  if (accounts.every((a) => typeof a.openingBalance === 'number')) return accounts;
  const net = netByAccount(transactions);
  return accounts.map((a) =>
    typeof a.openingBalance === 'number'
      ? a
      : { ...a, openingBalance: round2((Number(a.balance) || 0) - (net[a.id] || 0)), updatedAt: a.updatedAt ?? 1 }
  );
}

/**
 * Pre-timestamp data gets a weak updatedAt of 1: it beats nothing-stamped cloud data on the first
 * push after upgrade (keeping unsynced local edits), and ties resolve to the cloud copy afterwards.
 */
function stampLegacy<T extends { updatedAt?: number }>(list: T[]): T[] {
  return list.map((x) => (x.updatedAt ? x : { ...x, updatedAt: 1 }));
}

interface BudgetState {
  transactions: Transaction[];
  accounts: Account[];
  cards: CreditCard[];
  categories: CategoryItem[];
  recurring: RecurringRule[];
  quickTags: string[];
  isBalanceHidden: boolean;
  selectedAccountId: string; // 'all' or specific account id
  userName: string;
  monthlyBudget: MonthlyBudget;
  planner: PlannerState;
  deletedIds?: string[];
}

interface BudgetContextType extends BudgetState {
  isUnlocked: boolean;
  unlockApp: (pin: string) => Promise<{ ok: boolean; message: string }>;
  lockApp: () => void;
  loadDemoData: () => void;
  resetToCleanState: () => void;
  addTransaction: (tx: Omit<Transaction, 'id' | 'createdAt'>) => void;
  updateTransaction: (id: string, tx: Partial<Transaction>) => void;
  deleteTransaction: (id: string) => void;
  addAccount: (acc: Omit<Account, 'id'>) => void;
  updateAccount: (id: string, acc: Partial<Account>) => void;
  deleteAccount: (id: string) => void;
  transferMoney: (fromId: string, toId: string, amount: number, memo?: string, date?: string) => void;
  addCard: (card: Omit<CreditCard, 'id'>) => void;
  updateCard: (id: string, card: Partial<CreditCard>) => void;
  deleteCard: (id: string) => void;
  setDefaultCard: (id: string) => void;
  addRecurringRule: (rule: Omit<RecurringRule, 'id'>) => void;
  updateRecurringRule: (id: string, rule: Partial<RecurringRule>) => void;
  toggleRecurringRule: (id: string) => void;
  deleteRecurringRule: (id: string) => void;
  processDueRecurringRules: (currentDateOverride?: string, rulesOverride?: RecurringRule[]) => { appliedCount: number; appliedTitles: string[] };
  addCategory: (cat: Omit<CategoryItem, 'id'>) => void;
  updateCategory: (id: string, cat: Partial<CategoryItem>) => void;
  deleteCategory: (id: string) => void;
  resetCategoriesToDefault: () => void;
  toggleBalanceHidden: () => void;
  setSelectedAccountId: (id: string) => void;
  setUserName: (name: string) => void;
  setBudget: (month: string, amount: number) => void;
  updatePlanner: (changes: Partial<PlannerInputs>) => void;
  exportJSON: () => void;
  exportCSV: () => void;
  importJSON: (jsonData: string) => boolean;
  resetToSampleData: () => void;

  // Cloud Sync state & triggers
  isSyncing: boolean;
  lastSyncedAt: number | null;
  syncStatus: 'idle' | 'syncing' | 'synced' | 'offline' | 'error';
  syncError: string | null;
  syncNow: () => Promise<{ success: boolean; message: string }>;
}

const BudgetContext = createContext<BudgetContextType | null>(null);

export function BudgetProvider({ children }: { children: React.ReactNode }) {
  const [isLoaded, setIsLoaded] = useState(false);
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [userName, setUserName] = useState('Darryl');
  const [monthlyBudget, setMonthlyBudget] = useState<MonthlyBudget>(EMPTY_BUDGET);
  const [planner, setPlanner] = useState<PlannerState>(EMPTY_PLANNER);
  const [isBalanceHidden, setIsBalanceHidden] = useState(false);
  const [selectedAccountId, setSelectedAccountId] = useState('acc-main');
  const [transactions, setTransactions] = useState<Transaction[]>(INITIAL_TRANSACTIONS);
  const [accounts, setAccounts] = useState<Account[]>(DEFAULT_ACCOUNTS);
  const [cards, setCards] = useState<CreditCard[]>(DEFAULT_CARDS);
  const [categories, setCategories] = useState<CategoryItem[]>(DEFAULT_CATEGORIES);
  const [recurring, setRecurring] = useState<RecurringRule[]>([]);
  const [quickTags, setQuickTags] = useState<string[]>(DEFAULT_QUICK_TAGS);
  const [deletedIds, setDeletedIds] = useState<string[]>([]);

  // Cloud Sync state
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncStatus, setSyncStatus] = useState<'idle' | 'syncing' | 'synced' | 'offline' | 'error'>('idle');
  const [syncError, setSyncError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);

  // Ref tracking current state for async sync calls avoiding stale closure
  const stateRef = useRef<BudgetState & { deletedIds: string[] }>({
    transactions,
    accounts,
    cards,
    categories,
    recurring,
    quickTags,
    isBalanceHidden,
    selectedAccountId,
    userName,
    monthlyBudget,
    planner,
    deletedIds,
  });

  stateRef.current = {
    transactions,
    accounts,
    cards,
    categories,
    recurring,
    quickTags,
    isBalanceHidden,
    selectedAccountId,
    userName,
    monthlyBudget,
    planner,
    deletedIds,
  };

  // Online / Offline listener
  useEffect(() => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setSyncStatus('offline');
    }
    const handleOnline = () => {
      setSyncStatus((prev) => (prev === 'offline' ? 'idle' : prev));
    };
    const handleOffline = () => {
      setSyncStatus('offline');
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Check persistent auth session on mount
  useEffect(() => {
    try {
      // Earlier versions kept the PIN itself on the device
      localStorage.removeItem('miimoo_master_pin_v1');
      localStorage.removeItem('miimoo_auth_session_v1');
      if (getSessionToken()) setIsUnlocked(true);
      const storedLastSync = localStorage.getItem(LAST_SYNCED_KEY);
      if (storedLastSync) {
        const parsed = parseInt(storedLastSync, 10);
        if (!isNaN(parsed)) {
          setLastSyncedAt(parsed);
        }
      }
    } catch (e) {
      console.error('Error checking auth session:', e);
    }
  }, []);

  // Load from localStorage on mount
  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      let parsed: any = null;
      if (stored) {
        parsed = JSON.parse(stored);
      }
      if (parsed) {
        // Stored (user) data only; untouched defaults stay unstamped so they lose to the cloud copy
        const txs: Transaction[] = Array.isArray(parsed.transactions) ? stampLegacy(parsed.transactions) : [];
        setTransactions(txs);
        if (Array.isArray(parsed.accounts)) setAccounts(stampLegacy(withOpeningBalances(parsed.accounts, txs)));
        if (Array.isArray(parsed.cards)) setCards(stampLegacy(parsed.cards));
        if (Array.isArray(parsed.categories)) setCategories(stampLegacy(parsed.categories));
        if (Array.isArray(parsed.recurring)) setRecurring(stampLegacy(parsed.recurring));
        if (parsed.quickTags) setQuickTags(parsed.quickTags);
        if (parsed.userName) setUserName(parsed.userName);
        if (parsed.monthlyBudget?.amounts) setMonthlyBudget(parsed.monthlyBudget);
        const storedPlanner = sanitizePlanner(parsed.planner);
        if (storedPlanner) setPlanner(storedPlanner);
        if (typeof parsed.isBalanceHidden === 'boolean') setIsBalanceHidden(parsed.isBalanceHidden);
        if (parsed.selectedAccountId) setSelectedAccountId(parsed.selectedAccountId);
      }

      // Load deletedIds & automatically register user's deleted cards
      let currentDeleted: string[] = [];
      try {
        const storedDel = localStorage.getItem(DELETED_IDS_KEY);
        if (storedDel) currentDeleted = JSON.parse(storedDel);
      } catch (e) {}

      // If user's stored cards array does not have 'card-dbs', record 'card-dbs' as deleted
      if (parsed && Array.isArray(parsed.cards) && !parsed.cards.some((c: any) => c.id === 'card-dbs')) {
        if (!currentDeleted.includes('card-dbs')) {
          currentDeleted.push('card-dbs');
        }
      }
      setDeletedIds(currentDeleted);
      try {
        localStorage.setItem(DELETED_IDS_KEY, JSON.stringify(currentDeleted));
      } catch (e) {}
    } catch (e) {
      console.error('Error loading budget data from localStorage:', e);
    } finally {
      setIsLoaded(true);
    }
  }, []);

  // Save to localStorage on state changes
  useEffect(() => {
    if (!isLoaded) return;
    try {
      const dataToSave: BudgetState = {
        transactions,
        accounts,
        cards,
        categories,
        recurring,
        quickTags,
        isBalanceHidden,
        selectedAccountId,
        userName,
        monthlyBudget,
        planner,
        deletedIds,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(dataToSave));
    } catch (e) {
      console.error('Error saving budget data to localStorage:', e);
    }
  }, [isLoaded, transactions, accounts, cards, categories, recurring, quickTags, isBalanceHidden, selectedAccountId, userName, monthlyBudget, planner, deletedIds]);

  const processDueRecurringRules = useCallback((currentDateOverride?: string, rulesOverride?: RecurringRule[]): { appliedCount: number; appliedTitles: string[] } => {
    const todayStr = currentDateOverride || getLocalDateString();
    let appliedCount = 0;
    const appliedTitles: string[] = [];

    const currentRecurring = rulesOverride || stateRef.current.recurring;
    const currentTransactions = stateRef.current.transactions;

    if (!Array.isArray(currentRecurring) || currentRecurring.length === 0) {
      return { appliedCount: 0, appliedTitles: [] };
    }

    const newTransactions: Transaction[] = [];
    let anyRuleUpdated = false;

    const updatedRecurring = currentRecurring.map((rule) => {
      if (!rule.isActive) return rule;

      const ruleNextDate = rule.nextDate || rule.startDate;
      if (!ruleNextDate || ruleNextDate > todayStr) return rule;

      let curDate = ruleNextDate;
      let loopCount = 0;
      let ruleAdvanced = false;

      while (curDate <= todayStr && loopCount < 365) {
        loopCount++;
        const txDate = curDate;

        // Prevent duplicate transaction: check existing transactions and newTransactions
        const alreadyExists =
          currentTransactions.some(
            (t) =>
              ((t as any).recurringRuleId === rule.id && t.date === txDate) ||
              (t.memo === rule.title &&
                Math.abs(t.amount - rule.amount) < 0.001 &&
                t.type === rule.type &&
                t.accountId === rule.accountId &&
                t.date === txDate)
          ) ||
          newTransactions.some(
            (t) =>
              ((t as any).recurringRuleId === rule.id && t.date === txDate) ||
              (t.memo === rule.title &&
                Math.abs(t.amount - rule.amount) < 0.001 &&
                t.type === rule.type &&
                t.accountId === rule.accountId &&
                t.date === txDate)
          );

        if (!alreadyExists) {
          const newTx: Transaction = {
            id: `tx-rec-${rule.id}-${txDate}`,
            type: rule.type,
            amount: rule.amount,
            category: rule.category,
            accountId: rule.accountId,
            date: txDate,
            memo: rule.title,
            createdAt: Date.now(),
          };
          (newTx as any).recurringRuleId = rule.id;
          newTransactions.push(newTx);

          appliedCount++;
          if (!appliedTitles.includes(rule.title)) {
            appliedTitles.push(rule.title);
          }
        }

        curDate = advanceNextDateString(curDate, rule.frequency, rule.dayOfMonth);
        ruleAdvanced = true;
      }

      if (ruleAdvanced && curDate !== rule.nextDate) {
        anyRuleUpdated = true;
        return { ...rule, nextDate: curDate };
      }

      return rule;
    });

    if (newTransactions.length > 0 || anyRuleUpdated) {
      // Update the ref immediately so a second call before the next render (StrictMode, focus + interval,
      // opening the Recurring modal) sees these results instead of re-applying the same rules.
      stateRef.current = {
        ...stateRef.current,
        recurring: updatedRecurring,
        transactions: [...newTransactions, ...currentTransactions],
      };

      if (anyRuleUpdated) {
        setRecurring(updatedRecurring);
      }

      if (newTransactions.length > 0) {
        setTransactions((prev) => [...newTransactions, ...prev]);
      }
    }

    return { appliedCount, appliedTitles };
  }, []);

  // Automatically check and process any due recurring rules on initial load, periodically, and when tab regains focus
  useEffect(() => {
    if (!isLoaded) return;
    processDueRecurringRules();

    const interval = setInterval(() => {
      processDueRecurringRules();
    }, 60 * 1000);

    const handleVisibility = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        processDueRecurringRules();
      }
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibility);
    }

    return () => {
      clearInterval(interval);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibility);
      }
    };
  }, [isLoaded, processDueRecurringRules]);

  const recordDeletedId = useCallback((id: string) => {
    setDeletedIds((prev) => {
      if (prev.includes(id)) return prev;
      const next = [...prev, id];
      try {
        localStorage.setItem(DELETED_IDS_KEY, JSON.stringify(next));
      } catch (e) {}
      return next;
    });
  }, []);

  const syncWithCloudRef = useRef<((direction?: 'push' | 'pull' | 'both') => Promise<any>) | null>(null);

  /** Verify the PIN on the server and register a random session token for this device. */
  const unlockApp = useCallback(async (pin: string): Promise<{ ok: boolean; message: string }> => {
    const client = getConvexClient();
    if (!client) return { ok: false, message: 'Cloud is not configured (NEXT_PUBLIC_CONVEX_URL).' };
    // Convex queues mutations while offline, which would leave the lock screen waiting
    if (!navigator.onLine) return { ok: false, message: 'Unlocking needs an internet connection.' };

    const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, '0')).join('');
    const { status } = await client.mutation(api.sync.unlock, { pin, token });
    if (status === 'OK') {
      localStorage.setItem(AUTH_TOKEN_KEY, token);
      setIsUnlocked(true);
      return { ok: true, message: '' };
    }
    return {
      ok: false,
      message:
        status === 'LOCKED'
          ? 'Too many wrong attempts. Try again in 15 minutes.'
          : status === 'NOT_CONFIGURED'
            ? 'Set a 6-digit MASTER_PIN in your Convex dashboard.'
            : 'Incorrect Master Passcode.',
    };
  }, []);

  const lockApp = useCallback(() => {
    const token = getSessionToken();
    localStorage.removeItem(AUTH_TOKEN_KEY);
    setIsUnlocked(false);
    if (token) getConvexClient()?.mutation(api.sync.lock, { token }).catch(() => {});
  }, []);

  const loadDemoData = useCallback(() => {
    setTransactions(DEMO_TRANSACTIONS);
    setAccounts(withOpeningBalances(DEMO_ACCOUNTS, DEMO_TRANSACTIONS));
    setCards(DEFAULT_CARDS);
    setCategories(DEFAULT_CATEGORIES);
    setRecurring(DEFAULT_RECURRING);
    setQuickTags(DEFAULT_QUICK_TAGS);
    setUserName('Darryl');
    setIsBalanceHidden(false);
    setSelectedAccountId('acc-main');
  }, []);

  const resetToCleanState = useCallback(() => {
    setTransactions([]);
    setAccounts(CLEAN_ACCOUNTS);
    setCards(DEFAULT_CARDS);
    setCategories(DEFAULT_CATEGORIES);
    setRecurring([]);
    setQuickTags(DEFAULT_QUICK_TAGS);
    setUserName('Darryl');
    setIsBalanceHidden(false);
    setSelectedAccountId('acc-main');
    setPlanner({ inputs: DEFAULT_INPUTS, updatedAt: Date.now() });
    localStorage.removeItem(STORAGE_KEY);
  }, []);

  const addTransaction = useCallback((txData: Omit<Transaction, 'id' | 'createdAt'>) => {
    const id = 'tx-' + Date.now() + '-' + Math.random().toString(36).substring(2, 7);
    const newTx: Transaction = {
      ...txData,
      id,
      createdAt: Date.now(),
    };

    // Account balances are derived from transactions (see accountsWithBalance)
    setTransactions(prev => [newTx, ...prev]);

    // If memo exists and is not already in quick tags, add it
    if (txData.memo && txData.memo.trim().length > 1) {
      const cleanMemo = txData.memo.trim();
      setQuickTags(prev => {
        if (prev.includes(cleanMemo)) return prev;
        return [cleanMemo, ...prev].slice(0, 30);
      });
    }
  }, []);

  const updateTransaction = useCallback((id: string, updates: Partial<Transaction>) => {
    setTransactions(prev => prev.map(tx => {
      if (tx.id !== id) return tx;
      return { ...tx, ...updates, updatedAt: Date.now() };
    }));
  }, []);

  const deleteTransaction = useCallback((id: string) => {
    recordDeletedId(id);
    setTransactions(prev => prev.filter(t => t.id !== id));
  }, [recordDeletedId]);

  const addAccount = useCallback((accData: Omit<Account, 'id'>) => {
    const id = 'acc-' + Date.now();
    const newAcc: Account = { ...accData, openingBalance: accData.balance || 0, id, updatedAt: Date.now() };
    setAccounts(prev => [...prev, newAcc]);
  }, []);

  const updateAccount = useCallback((id: string, updates: Partial<Account>) => {
    setAccounts(prev => prev.map(acc => {
      if (acc.id !== id) return acc;
      const { balance, ...rest } = updates;
      const next: Account = { ...acc, ...rest, updatedAt: Date.now() };
      // "Adjust balance" sets the opening balance so the derived balance lands on the requested value
      if (typeof balance === 'number') {
        next.openingBalance = round2(balance - (netByAccount(stateRef.current.transactions)[id] || 0));
      }
      return next;
    }));
  }, []);

  const deleteAccount = useCallback((id: string) => {
    recordDeletedId(id);
    setAccounts(prev => prev.filter(acc => acc.id !== id));
  }, [recordDeletedId]);

  const transferMoney = useCallback((fromId: string, toId: string, amount: number, memo?: string, date?: string) => {
    const txDate = date || getLocalDateString();
    const toAcc = stateRef.current.accounts.find(a => a.id === toId);

    const fromTx: Transaction = {
      id: 'tx-tr-out-' + Date.now() + '-' + Math.random().toString(36).substring(2, 7),
      type: 'transfer',
      amount: amount,
      category: 'Transfer',
      accountId: fromId,
      toAccountId: toId,
      date: txDate,
      memo: memo || `Transfer to ${toAcc?.name || 'Account'}`,
      createdAt: Date.now(),
    };

    setTransactions(prev => [fromTx, ...prev]);
  }, []);

  const addRecurringRule = useCallback((rule: Omit<RecurringRule, 'id'>) => {
    const id = 'rec-' + Date.now();
    const newRule: RecurringRule = { ...rule, id, updatedAt: Date.now() };
    setRecurring(prev => {
      const nextList = [...prev, newRule];
      setTimeout(() => processDueRecurringRules(undefined, nextList), 10);
      return nextList;
    });
  }, [processDueRecurringRules]);

  const updateRecurringRule = useCallback((id: string, updates: Partial<RecurringRule>) => {
    setRecurring(prev => {
      const nextList = prev.map(r => r.id === id ? { ...r, ...updates, updatedAt: Date.now() } : r);
      setTimeout(() => processDueRecurringRules(undefined, nextList), 10);
      return nextList;
    });
  }, [processDueRecurringRules]);

  const toggleRecurringRule = useCallback((id: string) => {
    setRecurring(prev => {
      const nextList = prev.map(r => r.id === id ? { ...r, isActive: !r.isActive, updatedAt: Date.now() } : r);
      setTimeout(() => processDueRecurringRules(undefined, nextList), 10);
      return nextList;
    });
  }, [processDueRecurringRules]);

  const deleteRecurringRule = useCallback((id: string) => {
    recordDeletedId(id);
    setRecurring(prev => prev.filter(r => r.id !== id));
  }, [recordDeletedId]);

  const addCard = useCallback((cardData: Omit<CreditCard, 'id'>) => {
    const id = 'card-' + Date.now();
    const now = Date.now();
    setCards(prev => {
      if (cardData.isDefault || prev.length === 0) {
        return [
          ...prev.map(c => (c.isDefault ? { ...c, isDefault: false, updatedAt: now } : c)),
          { ...cardData, isDefault: true, id, updatedAt: now },
        ];
      }
      return [...prev, { ...cardData, id, updatedAt: now }];
    });
  }, []);

  const updateCard = useCallback((id: string, updates: Partial<CreditCard>) => {
    const now = Date.now();
    setCards(prev => prev.map(c => {
      if (c.id === id) {
        return { ...c, ...updates, updatedAt: now };
      }
      if (updates.isDefault && c.isDefault) {
        return { ...c, isDefault: false, updatedAt: now };
      }
      return c;
    }));
  }, []);

  const deleteCard = useCallback((id: string) => {
    recordDeletedId(id);
    setCards(prev => {
      const filtered = prev.filter(c => c.id !== id);
      const deletedWasDefault = prev.find(c => c.id === id)?.isDefault;
      if (deletedWasDefault && filtered.length > 0) {
        filtered[0] = { ...filtered[0], isDefault: true, updatedAt: Date.now() };
      }
      return filtered;
    });
  }, [recordDeletedId]);

  const setDefaultCard = useCallback((id: string) => {
    const now = Date.now();
    setCards(prev => prev.map(c => (c.isDefault === (c.id === id) ? c : { ...c, isDefault: c.id === id, updatedAt: now })));
  }, []);

  const addCategory = useCallback((cat: Omit<CategoryItem, 'id'>) => {
    const id = 'cat-' + Date.now();
    setCategories(prev => [...prev, { ...cat, id, updatedAt: Date.now() }]);
  }, []);

  const updateCategory = useCallback((id: string, updates: Partial<CategoryItem>) => {
    setCategories(prev => {
      const oldCat = prev.find(c => c.id === id);
      const newName = updates.name?.trim();
      const oldName = oldCat?.name;

      // If category name changed, cascade to transactions, recurring rules, and cards
      // (stamped so the rename isn't reverted by another device's older copy)
      const now = Date.now();
      if (oldName && newName && oldName !== newName) {
        setTransactions(txs => txs.map(tx => tx.category === oldName ? { ...tx, category: newName, updatedAt: now } : tx));
        setRecurring(recs => recs.map(rec => rec.category === oldName ? { ...rec, category: newName, updatedAt: now } : rec));
        setCards(crds => crds.map(crd =>
          crd.rewardCategories.includes(oldName)
            ? { ...crd, rewardCategories: crd.rewardCategories.map(rCat => rCat === oldName ? newName : rCat), updatedAt: now }
            : crd
        ));
      }

      return prev.map(c => c.id === id ? { ...c, ...updates, ...(newName ? { name: newName } : {}), updatedAt: now } : c);
    });
  }, []);

  const deleteCategory = useCallback((id: string) => {
    recordDeletedId(id);
    setCategories(prev => prev.filter(c => c.id !== id));
  }, [recordDeletedId]);

  const resetCategoriesToDefault = useCallback(() => {
    setCategories(DEFAULT_CATEGORIES);
  }, []);

  const setBudget = useCallback((month: string, amount: number) => {
    setMonthlyBudget(prev => setBudgetFrom(prev, month, amount));
  }, []);

  const toggleBalanceHidden = useCallback(() => {
    setIsBalanceHidden(prev => !prev);
  }, []);

  // Balance is always derived, so every device with the same transactions shows the same balance
  const accountsWithBalance = useMemo(() => {
    const net = netByAccount(transactions);
    return accounts.map((a) => ({ ...a, balance: round2((a.openingBalance ?? 0) + (net[a.id] || 0)) }));
  }, [accounts, transactions]);

  const updatePlanner = useCallback((changes: Partial<PlannerInputs>) => {
    setPlanner((prev) => ({ inputs: { ...prev.inputs, ...changes }, updatedAt: Date.now() }));
  }, []);

  const exportJSON = useCallback(() => {
    const dataToExport = {
      exportDate: new Date().toISOString(),
      userName,
      accounts: accountsWithBalance,
      cards,
      transactions,
      categories,
      recurring,
      quickTags,
      planner,
    };
    const jsonStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(dataToExport, null, 2));
    const downloadAnchor = document.createElement('a');
    const timestamp = new Date().toISOString().slice(0, 10);
    downloadAnchor.setAttribute('href', jsonStr);
    downloadAnchor.setAttribute('download', `miimoo-budget-backup-${timestamp}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  }, [userName, accountsWithBalance, cards, transactions, categories, recurring, quickTags, planner]);

  const exportCSV = useCallback(() => {
    const headers = ['ID', 'Date', 'Type', 'Amount', 'Category', 'Account', 'Card', 'Memo'];
    const rows = transactions.map(t => {
      const acc = accounts.find(a => a.id === t.accountId);
      const crd = cards.find(c => c.id === t.cardId);
      return [
        t.id,
        t.date,
        t.type,
        t.amount.toFixed(2),
        `"${t.category.replace(/"/g, '""')}"`,
        `"${(acc?.name || t.accountId).replace(/"/g, '""')}"`,
        `"${(crd?.name || '').replace(/"/g, '""')}"`,
        `"${(t.memo || '').replace(/"/g, '""')}"`,
      ].join(',');
    });

    const csvContent = 'data:text/csv;charset=utf-8,' + encodeURIComponent([headers.join(','), ...rows].join('\n'));
    const downloadAnchor = document.createElement('a');
    const timestamp = new Date().toISOString().slice(0, 10);
    downloadAnchor.setAttribute('href', csvContent);
    downloadAnchor.setAttribute('download', `miimoo-transactions-${timestamp}.csv`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  }, [transactions, accounts, cards]);

  const importJSON = useCallback((jsonData: string): boolean => {
    try {
      const parsed = JSON.parse(jsonData);
      // Restored items are stamped as fresh edits so they win over older cloud copies
      const now = Date.now();
      const stamp = <T extends object>(list: T[]): T[] => list.map((x) => ({ ...x, updatedAt: now }));
      const txs: Transaction[] = Array.isArray(parsed.transactions) ? stamp(parsed.transactions) : stateRef.current.transactions;
      if (Array.isArray(parsed.transactions)) setTransactions(txs);
      if (Array.isArray(parsed.accounts)) setAccounts(stamp(withOpeningBalances(parsed.accounts, txs)));
      if (Array.isArray(parsed.cards)) setCards(stamp(parsed.cards));
      if (Array.isArray(parsed.categories)) setCategories(stamp(parsed.categories));
      if (Array.isArray(parsed.recurring)) setRecurring(stamp(parsed.recurring));
      if (Array.isArray(parsed.quickTags)) setQuickTags(parsed.quickTags);
      if (parsed.userName) setUserName(parsed.userName);
      const backupPlanner = sanitizePlanner(parsed.planner);
      if (backupPlanner) setPlanner({ ...backupPlanner, updatedAt: now });
      return true;
    } catch (e) {
      console.error('Failed to import JSON data:', e);
      return false;
    }
  }, []);

  // Auto-push bookkeeping: local edits mark the store dirty; applying cloud data does not
  const dirtyRef = useRef(false);
  const changeCountRef = useRef(0);
  const suppressDirtyRef = useRef(false);

  /** Apply an already-merged snapshot (tombstones already purged by mergeSnapshots). */
  const applyMergedData = useCallback((data: any) => {
    if (!data || typeof data !== 'object') return;
    suppressDirtyRef.current = true;

    if (Array.isArray(data.deletedIds)) {
      setDeletedIds(data.deletedIds);
      try {
        localStorage.setItem(DELETED_IDS_KEY, JSON.stringify(data.deletedIds));
      } catch (e) {}
    }
    const txs: Transaction[] = Array.isArray(data.transactions) ? data.transactions : stateRef.current.transactions;
    setTransactions(txs);
    if (Array.isArray(data.accounts)) setAccounts(withOpeningBalances(data.accounts, txs));
    if (Array.isArray(data.cards)) setCards(data.cards);
    if (Array.isArray(data.categories)) setCategories(data.categories);
    if (Array.isArray(data.recurring)) {
      const activeRec: RecurringRule[] = data.recurring;
      setRecurring(activeRec);
      setTimeout(() => processDueRecurringRules(undefined, activeRec), 50);
    }
    if (Array.isArray(data.quickTags)) setQuickTags(data.quickTags);
    if (typeof data.userName === 'string' && data.userName) setUserName(data.userName);
    if (data.monthlyBudget?.amounts) setMonthlyBudget(data.monthlyBudget);
    const cloudPlanner = sanitizePlanner(data.planner);
    if (cloudPlanner) setPlanner(cloudPlanner);
    if (typeof data.isBalanceHidden === 'boolean') setIsBalanceHidden(data.isBalanceHidden);
    if (typeof data.selectedAccountId === 'string' && data.selectedAccountId) setSelectedAccountId(data.selectedAccountId);
  }, [processDueRecurringRules]);

  const isSyncingRef = useRef(false);

  const syncWithCloud = useCallback(async (direction: 'push' | 'pull' | 'both' = 'both'): Promise<{ success: boolean; message: string }> => {
    const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;
    const client = getConvexClient();

    if (isOffline || !client) {
      setSyncStatus('offline');
      setIsSyncing(false);
      isSyncingRef.current = false;
      return { success: false, message: isOffline ? 'Offline: Operating in local storage mode' : 'Convex client not configured' };
    }

    const token = getSessionToken();
    if (!token) return { success: false, message: 'Unlock the app to sync' };

    if (isSyncingRef.current) {
      return { success: true, message: 'Sync already in progress' };
    }

    isSyncingRef.current = true;
    setIsSyncing(true);
    setSyncStatus('syncing');
    setSyncError(null);

    try {
      if (direction === 'pull') {
        const res = await client.query(api.sync.pull, { token });
        if (res && res.found && res.data) {
          applyMergedData(mergeSnapshots(JSON.parse(res.data), stateRef.current));
          const syncTime = res.lastSyncedAt || Date.now();
          setLastSyncedAt(syncTime);
          try {
            localStorage.setItem(LAST_SYNCED_KEY, syncTime.toString());
          } catch (e) {}
        }
        setSyncStatus('synced');
        return { success: true, message: 'Cloud updates pulled successfully' };
      }

      // direction === 'push' or 'both'
      const sentChangeCount = changeCountRef.current;
      const res = await client.mutation(api.sync.push, {
        token,
        clientData: JSON.stringify(stateRef.current),
        clientTimestamp: Date.now(),
      });

      if (res && res.mergedData) {
        // Merge against the *current* local state: edits made while the push was in flight survive
        applyMergedData(mergeSnapshots(JSON.parse(res.mergedData), stateRef.current));
        if (changeCountRef.current === sentChangeCount) dirtyRef.current = false;
        const syncTime = res.serverTime || Date.now();
        setLastSyncedAt(syncTime);
        try {
          localStorage.setItem(LAST_SYNCED_KEY, syncTime.toString());
        } catch (e) {}
      }

      setSyncStatus('synced');
      return { success: true, message: 'Synced with cloud successfully' };
    } catch (err: any) {
      if (err instanceof ConvexError && err.data === 'UNAUTHORIZED') {
        // Session was ended on the server: ask for the PIN again. Local data stays and syncs after unlocking.
        localStorage.removeItem(AUTH_TOKEN_KEY);
        setIsUnlocked(false);
        setSyncStatus('idle');
        return { success: false, message: 'Session ended. Unlock again to sync.' };
      }
      console.error('Cloud sync error:', err);
      const msg = err?.message || 'Failed to sync with cloud';
      setSyncStatus('error');
      setSyncError(msg);
      return { success: false, message: msg };
    } finally {
      setIsSyncing(false);
      isSyncingRef.current = false;
    }
  }, [applyMergedData]);

  syncWithCloudRef.current = syncWithCloud;

  const syncNow = useCallback(async () => {
    return syncWithCloud('both');
  }, [syncWithCloud]);

  const lastPullTimeRef = useRef(0);

  // Smart pull on mount (when unlocked) and on window focus / visibility change
  useEffect(() => {
    if (!isLoaded || !isUnlocked) return;

    const triggerSmartPull = () => {
      const now = Date.now();
      if (now - lastPullTimeRef.current < 15000) return; // 15s throttle
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      lastPullTimeRef.current = now;
      syncWithCloud('pull');
    };

    triggerSmartPull();

    const handleFocus = () => {
      if (document.visibilityState === 'visible') {
        triggerSmartPull();
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        triggerSmartPull();
      }
    };

    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [isLoaded, isUnlocked, syncWithCloud]);

  // Auto-push: debounce 2s after any local change; retry every minute while dirty; flush on backgrounding
  useEffect(() => {
    if (!isLoaded) return;
    if (suppressDirtyRef.current) {
      suppressDirtyRef.current = false;
    } else {
      dirtyRef.current = true;
      changeCountRef.current++;
    }
    if (!isUnlocked || !dirtyRef.current) return;
    const timer = setTimeout(() => syncWithCloudRef.current?.('push'), 2000);
    return () => clearTimeout(timer);
  }, [isLoaded, isUnlocked, transactions, accounts, cards, categories, recurring, quickTags, userName, monthlyBudget, planner, deletedIds]);

  useEffect(() => {
    if (!isLoaded || !isUnlocked) return;
    const pushIfDirty = () => {
      if (dirtyRef.current) syncWithCloudRef.current?.('push');
    };
    const interval = setInterval(pushIfDirty, 60 * 1000);
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') pushIfDirty();
    };
    window.addEventListener('online', pushIfDirty);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      clearInterval(interval);
      window.removeEventListener('online', pushIfDirty);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [isLoaded, isUnlocked]);

  const resetToSampleData = loadDemoData;

  const value: BudgetContextType = {
    transactions,
    accounts: accountsWithBalance,
    cards,
    categories,
    recurring,
    quickTags,
    isBalanceHidden,
    selectedAccountId,
    userName,
    monthlyBudget,
    planner,
    isUnlocked,
    unlockApp,
    lockApp,
    loadDemoData,
    resetToCleanState,
    addTransaction,
    updateTransaction,
    deleteTransaction,
    addAccount,
    updateAccount,
    deleteAccount,
    transferMoney,
    addCard,
    updateCard,
    deleteCard,
    setDefaultCard,
    addRecurringRule,
    updateRecurringRule,
    toggleRecurringRule,
    deleteRecurringRule,
    processDueRecurringRules,
    addCategory,
    updateCategory,
    deleteCategory,
    resetCategoriesToDefault,
    toggleBalanceHidden,
    setSelectedAccountId,
    setUserName,
    setBudget,
    updatePlanner,
    exportJSON,
    exportCSV,
    importJSON,
    resetToSampleData,
    isSyncing,
    lastSyncedAt,
    syncStatus,
    syncError,
    syncNow,
  };

  return <BudgetContext.Provider value={value}>{children}</BudgetContext.Provider>;
}

export function useBudget() {
  const ctx = useContext(BudgetContext);
  if (!ctx) {
    throw new Error('useBudget must be used within a BudgetProvider');
  }
  return ctx;
}
