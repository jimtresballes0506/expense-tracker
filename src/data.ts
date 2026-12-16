/** Spending categories (budgets and the Stats breakdown use these). */
export const CATEGORIES = ['food', 'travel', 'shopping', 'bills', 'fun', 'other'] as const;
export type Category = (typeof CATEGORIES)[number];

export const INCOME_CATEGORIES = ['salary', 'freelance', 'gift', 'other_income'] as const;
export type IncomeCategory = (typeof INCOME_CATEGORIES)[number];

export type AnyCategory = Category | IncomeCategory;
export type EntryKind = 'expense' | 'income';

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
};

export const categoriesFor = (kind: EntryKind): readonly AnyCategory[] =>
  kind === 'income' ? INCOME_CATEGORIES : CATEGORIES;

/** An expense or an income entry. Entries saved before income existed have no `kind` and are expenses. */
export type Expense = {
  id: string;
  kind?: EntryKind;
  amount: number;
  category: AnyCategory;
  note: string;
  /** Local calendar date, YYYY-MM-DD */
  date: string;
  createdAt: number;
};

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
  return `${MONTHS[d.getMonth()].slice(0, 3)} ${d.getDate()}`;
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
/** Only spending (excludes income entries). */
export const spendingOf = (list: Expense[]) => list.filter((e) => !isIncome(e));
export const incomeOf = (list: Expense[]) => list.filter(isIncome);

/** 0..1 normal, warning from 90%, over above 100%. */
export const budgetLevel = (spent: number, budget: number) =>
  spent > budget ? 'over' : spent >= budget * 0.9 ? 'warning' : 'ok';
