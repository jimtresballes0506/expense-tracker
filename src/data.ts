/** Spending categories (budgets and the Stats breakdown use these). */
export const CATEGORIES = ['food', 'travel', 'shopping', 'bills', 'fun', 'other'] as const;
export type Category = (typeof CATEGORIES)[number];

export const INCOME_CATEGORIES = ['salary', 'freelance', 'gift', 'other_income'] as const;
export type IncomeCategory = (typeof INCOME_CATEGORIES)[number];

export type AnyCategory = Category | IncomeCategory | 'transfer' | 'adjustment';
export type EntryKind = 'expense' | 'income' | 'transfer' | 'adjustment';

export const CATEGORY_INFO: Record<AnyCategory, { label: string; emoji: string; chart: string }> = {
  food: { label: 'Food', emoji: '🍔', chart: '#0F766E' },
  travel: { label: 'Travel', emoji: '🚌', chart: '#64748B' },
  shopping: { label: 'Shopping', emoji: '🛍️', chart: '#479E96' },
  bills: { label: 'Bills', emoji: '🧾', chart: '#F59E0B' },
  fun: { label: 'Fun', emoji: '🎉', chart: '#80D5CB' },
  other: { label: 'Other', emoji: '📦', chart: '#CBD5E1' },
  salary: { label: 'Salary', emoji: '💼', chart: '#0F766E' },
  freelance: { label: 'Freelance', emoji: '💻', chart: '#479E96' },
  gift: { label: 'Gift', emoji: '🎁', chart: '#80D5CB' },
  other_income: { label: 'Other', emoji: '📈', chart: '#CBD5E1' },
  transfer: { label: 'Transfer', emoji: '🔁', chart: '#CBD5E1' },
  adjustment: { label: 'Balance adjustment', emoji: '⚖️', chart: '#CBD5E1' },
};

export const categoriesFor = (kind: EntryKind): readonly AnyCategory[] =>
  kind === 'income'
    ? INCOME_CATEGORIES
    : kind === 'transfer'
      ? ['transfer']
      : kind === 'adjustment'
        ? ['adjustment']
        : CATEGORIES;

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
