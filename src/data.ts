export type EntryKind = 'expense' | 'income' | 'transfer' | 'adjustment';
/** Entries of these kinds have a category you choose; transfers and adjustments have a fixed one. */
export type CategoryKind = 'expense' | 'income';

/** A category id. Built-in categories keep their original ids (food, salary, ...); new ones get a random id. */
export type AnyCategory = string;
/** Kept for readability where only spending categories are meant. */
export type Category = string;

export type CategoryDef = { id: string; kind: CategoryKind; label: string; emoji: string; color: string };
export type CategoryInfo = Pick<CategoryDef, 'label' | 'emoji' | 'color'>;

/** Colors offered for categories: used for the Stats chart and (faded) behind the emoji. */
export const CATEGORY_COLORS = [
  '#0F766E',
  '#479E96',
  '#80D5CB',
  '#16A34A',
  '#2563EB',
  '#4F46E5',
  '#9333EA',
  '#DB2777',
  '#DC2626',
  '#EA580C',
  '#F59E0B',
  '#64748B',
  '#CBD5E1',
] as const;

export const CATEGORY_EMOJIS = [
  '🍔', '☕', '🛒', '🍺', '🚌', '🚗', '⛽', '✈️', '🛍️', '👕', '💄', '🧾',
  '💡', '📱', '🏠', '🔧', '🎉', '🎮', '🎬', '🏋️', '💊', '🩺', '🎓', '📚',
  '👶', '🐶', '🎁', '❤️', '💼', '💻', '📈', '💰', '🏦', '🪙', '📦', '🏷️',
];

/** Every entry of a kind ends up here when its category is deleted, so these can't be deleted. */
export const OTHER_CATEGORY: Record<CategoryKind, string> = { expense: 'other', income: 'other_income' };

export const DEFAULT_CATEGORIES: CategoryDef[] = [
  { id: 'food', kind: 'expense', label: 'Food', emoji: '🍔', color: '#0F766E' },
  { id: 'travel', kind: 'expense', label: 'Travel', emoji: '🚌', color: '#64748B' },
  { id: 'shopping', kind: 'expense', label: 'Shopping', emoji: '🛍️', color: '#479E96' },
  { id: 'bills', kind: 'expense', label: 'Bills', emoji: '🧾', color: '#F59E0B' },
  { id: 'fun', kind: 'expense', label: 'Fun', emoji: '🎉', color: '#80D5CB' },
  { id: 'other', kind: 'expense', label: 'Other', emoji: '📦', color: '#CBD5E1' },
  { id: 'salary', kind: 'income', label: 'Salary', emoji: '💼', color: '#0F766E' },
  { id: 'freelance', kind: 'income', label: 'Freelance', emoji: '💻', color: '#479E96' },
  { id: 'gift', kind: 'income', label: 'Gift', emoji: '🎁', color: '#80D5CB' },
  { id: 'other_income', kind: 'income', label: 'Other', emoji: '📈', color: '#CBD5E1' },
];

const FIXED_INFO: Record<'transfer' | 'adjustment', CategoryInfo> = {
  transfer: { label: 'Transfer', emoji: '🔁', color: '#CBD5E1' },
  adjustment: { label: 'Balance adjustment', emoji: '⚖️', color: '#CBD5E1' },
};

export const categoryKindOf = (kind: EntryKind | undefined): CategoryKind => (kind === 'income' ? 'income' : 'expense');

/** Name, emoji and color for any entry's category. Unknown ids (shouldn't happen) show as Other. */
export function categoryInfo(id: string, categories: CategoryDef[]): CategoryInfo {
  if (id === 'transfer' || id === 'adjustment') return FIXED_INFO[id];
  return categories.find((c) => c.id === id) ?? { label: 'Other', emoji: '📦', color: '#CBD5E1' };
}

/** Categories to pick from for an entry kind, with Other last. */
export function categoriesFor(kind: EntryKind, categories: CategoryDef[]): AnyCategory[] {
  if (kind === 'transfer' || kind === 'adjustment') return [kind];
  const ck = categoryKindOf(kind);
  const own = categories.filter((c) => c.kind === ck).map((c) => c.id);
  return [...own.filter((id) => id !== OTHER_CATEGORY[ck]), OTHER_CATEGORY[ck]];
}

/** The category an entry of this kind gets when its own is missing or doesn't fit. */
export const fallbackCategory = (kind: EntryKind | undefined): AnyCategory =>
  kind === 'transfer' || kind === 'adjustment' ? kind : OTHER_CATEGORY[categoryKindOf(kind)];

/** Is this a valid category for an entry of that kind? */
export const categoryFits = (id: string, kind: EntryKind | undefined, categories: CategoryDef[]) =>
  kind === 'transfer' || kind === 'adjustment'
    ? id === kind
    : categories.some((c) => c.id === id && c.kind === categoryKindOf(kind));

/** A color not used yet by categories of this kind (or the least used one). */
export function nextCategoryColor(kind: CategoryKind, categories: CategoryDef[]) {
  const used = categories.filter((c) => c.kind === kind).map((c) => c.color);
  const count = (color: string) => used.filter((u) => u === color).length;
  return [...CATEGORY_COLORS].sort((a, b) => count(a) - count(b))[0];
}

/**
 * Data saved before custom categories existed has none: use the built-in ones. Always makes sure both
 * "Other" categories exist, and moves entries whose category is missing (or of the wrong kind) to Other.
 */
export function migrateCategories<T extends { kind?: EntryKind; category: string }>(entries: T[], categories: CategoryDef[] | undefined) {
  const list = categories?.length ? [...categories] : DEFAULT_CATEGORIES.map((c) => ({ ...c }));
  for (const kind of ['expense', 'income'] as const) {
    const id = OTHER_CATEGORY[kind];
    if (!list.some((c) => c.id === id)) list.push({ ...DEFAULT_CATEGORIES.find((c) => c.id === id)!, kind });
  }
  const fixed = entries.map((e) => (categoryFits(e.category, e.kind, list) ? e : { ...e, category: fallbackCategory(e.kind) }));
  const changed = fixed.some((e, i) => e !== entries[i]);
  return { categories: list, entries: changed ? fixed : entries };
}

/**
 * An expense, income or transfer entry. Entries saved before income existed have no `kind` and are
 * expenses; entries saved before accounts existed are moved to the default account on load.
 */
export type Expense = {
  id: string;
  kind?: EntryKind;
  amount: number;
  category: AnyCategory;
  note: string;
  /** Local calendar date, YYYY-MM-DD */
  date: string;
  createdAt: number;
  /** Account the money left (expense, transfer) or went into (income). */
  accountId?: string;
  /** Transfers only: account the money went into. */
  toAccountId?: string;
  /** Set on entries added by a recurring rule. */
  recurringId?: string;
};

export const ACCOUNT_TYPES = ['bank', 'ewallet', 'cash'] as const;
export type AccountType = (typeof ACCOUNT_TYPES)[number];
export const ACCOUNT_TYPE_INFO: Record<AccountType, { label: string; emoji: string }> = {
  bank: { label: 'Bank', emoji: '🏦' },
  ewallet: { label: 'E-wallet', emoji: '📱' },
  cash: { label: 'Cash', emoji: '💵' },
};

export type Account = {
  id: string;
  name: string;
  type: AccountType;
  /** What the account held when it was added to Spendly. */
  startingBalance: number;
  createdAt: number;
};

export const defaultAccount = (): Account => ({ id: 'cash', name: 'Cash', type: 'cash', startingBalance: 0, createdAt: Date.now() });

/**
 * Data saved before accounts existed has no accounts: create a Cash account. Any entry without a known
 * account (including all entries saved before accounts existed) is put in the first account.
 */
export function migrateAccounts(expenses: Expense[], accounts: Account[] | undefined) {
  const list = accounts?.length ? accounts : [defaultAccount()];
  const known = new Set(list.map((a) => a.id));
  const fallback = list[0].id;
  return {
    accounts: list,
    expenses: expenses.map((e) => (e.accountId && known.has(e.accountId) ? e : { ...e, accountId: fallback })),
  };
}

/** Starting balance + income − expenses ± transfers. */
export const accountBalance = (account: Account, entries: Expense[]) =>
  entries.reduce((bal, e) => {
    // Adjustments carry a signed amount: + when the real balance was higher than Spendly's.
    if (e.kind === 'adjustment') return e.accountId === account.id ? bal + e.amount : bal;
    if (e.kind === 'transfer') {
      if (e.accountId === account.id) bal -= e.amount;
      if (e.toAccountId === account.id) bal += e.amount;
      return bal;
    }
    if (e.accountId !== account.id) return bal;
    return e.kind === 'income' ? bal + e.amount : bal - e.amount;
  }, account.startingBalance);

export const CURRENCIES = [
  { code: 'PHP', symbol: '₱' },
  { code: 'USD', symbol: '$' },
  { code: 'EUR', symbol: '€' },
  { code: 'GBP', symbol: '£' },
  { code: 'JPY', symbol: '¥' },
] as const;
export type CurrencyCode = (typeof CURRENCIES)[number]['code'];

export type ThemePref = 'system' | 'light' | 'dark';

const pad = (n: number) => String(n).padStart(2, '0');

export const toDateKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const toMonthKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
export const parseDateKey = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d ?? 1);
};
export const shiftMonth = (monthKey: string, delta: number) => {
  const d = parseDateKey(`${monthKey}-01`);
  d.setMonth(d.getMonth() + delta);
  return toMonthKey(d);
};

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const monthName = (monthKey: string) => MONTHS[Number(monthKey.slice(5, 7)) - 1];
export const monthTitle = (monthKey: string) => `${monthName(monthKey)} ${monthKey.slice(0, 4)}`;

export const dayLabel = (dateKey: string, today = new Date()) => {
  if (dateKey === toDateKey(today)) return 'Today';
  const y = new Date(today);
  y.setDate(y.getDate() - 1);
  if (dateKey === toDateKey(y)) return 'Yesterday';
  const d = parseDateKey(dateKey);
  const label = `${MONTHS[d.getMonth()].slice(0, 3)} ${d.getDate()}`;
  return d.getFullYear() === today.getFullYear() ? label : `${label}, ${d.getFullYear()}`;
};

export const daysLeftInMonth = (today = new Date()) =>
  new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate() - today.getDate();

/** ₱1,234.50 — `whole` drops ".00" for round amounts (used for budgets). */
export const formatMoney = (amount: number, symbol: string, whole = false) => {
  const neg = amount < 0;
  const fixed = Math.abs(amount).toFixed(whole && Number.isInteger(Math.round(amount * 100) / 100) ? 0 : 2);
  const [int, dec] = fixed.split('.');
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${neg ? '-' : ''}${symbol}${grouped}${dec ? `.${dec}` : ''}`;
};

export const sum = (list: Expense[]) => list.reduce((t, e) => t + e.amount, 0);

export const isIncome = (e: Pick<Expense, 'kind'>) => e.kind === 'income';
export const isTransfer = (e: Pick<Expense, 'kind'>) => e.kind === 'transfer';
export const isAdjustment = (e: Pick<Expense, 'kind'>) => e.kind === 'adjustment';
export const isSpending = (e: Pick<Expense, 'kind'>) => !isIncome(e) && !isTransfer(e) && !isAdjustment(e);
/** Only spending (excludes income and transfers between your own accounts). */
export const spendingOf = (list: Expense[]) => list.filter(isSpending);
export const incomeOf = (list: Expense[]) => list.filter(isIncome);

/** 0..1 normal, warning from 90%, over above 100%. */
export const budgetLevel = (spent: number, budget: number) =>
  spent > budget ? 'over' : spent >= budget * 0.9 ? 'warning' : 'ok';

/** How an entry changes one account's balance: + money in, − money out, 0 if it doesn't touch the account. */
export function effectOn(e: Expense, accountId: string): number {
  if (e.kind === 'transfer') return (e.toAccountId === accountId ? e.amount : 0) - (e.accountId === accountId ? e.amount : 0);
  if (e.accountId !== accountId) return 0;
  if (e.kind === 'adjustment' || e.kind === 'income') return e.amount;
  return -e.amount;
}
