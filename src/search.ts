import { incomeOf, spendingOf, sum, toDateKey, type EntryKind, type Expense } from './data';

export const PERIODS = [
  { key: 'all', label: 'All time' },
  { key: 'this-month', label: 'This month' },
  { key: 'last-month', label: 'Last month' },
  { key: 'last-3-months', label: 'Last 3 months' },
  { key: 'this-year', label: 'This year' },
  { key: 'custom', label: 'Custom' },
] as const;
export type Period = (typeof PERIODS)[number]['key'];

export type SearchFilters = {
  query: string;
  /** Empty = every type. */
  kinds: EntryKind[];
  /** Empty = every category. */
  categoryIds: string[];
  /** Empty = every account. A transfer matches if either side is picked. */
  accountIds: string[];
  period: Period;
  /** Inclusive YYYY-MM-DD bounds, used when `period` is custom. */
  from: string;
  to: string;
};

export const emptyFilters = (today = new Date()): SearchFilters => ({
  query: '',
  kinds: [],
  categoryIds: [],
  accountIds: [],
  period: 'all',
  from: toDateKey(new Date(today.getFullYear(), today.getMonth(), 1)),
  to: toDateKey(today),
});

/** First and last day (inclusive) a period covers; null = no limit. */
export function periodRange(f: Pick<SearchFilters, 'period' | 'from' | 'to'>, today = new Date()): { from: string | null; to: string | null } {
  const y = today.getFullYear();
  const m = today.getMonth();
  const day = (yy: number, mm: number, dd: number) => toDateKey(new Date(yy, mm, dd));
  switch (f.period) {
    case 'this-month':
      return { from: day(y, m, 1), to: day(y, m + 1, 0) };
    case 'last-month':
      return { from: day(y, m - 1, 1), to: day(y, m, 0) };
    case 'last-3-months':
      return { from: day(y, m - 2, 1), to: day(y, m + 1, 0) };
    case 'this-year':
      return { from: `${y}-01-01`, to: `${y}-12-31` };
    case 'custom':
      return f.from <= f.to ? { from: f.from, to: f.to } : { from: f.to, to: f.from };
    default:
      return { from: null, to: null };
  }
}

export type SearchContext = { categoryLabel: (id: string) => string; accountName: (id?: string) => string };

/**
 * Every word of the query must match the note, category, an account name or the amount. A number matches
 * the amount exactly, or its whole part ("1500" finds ₱1,500.75); commas and currency signs are ignored.
 */
export function matchesQuery(e: Expense, query: string, ctx: SearchContext) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const text = [e.note, ctx.categoryLabel(e.category), ctx.accountName(e.accountId), e.kind === 'transfer' ? ctx.accountName(e.toAccountId) : '']
    .join('\n')
    .toLowerCase();
  const amount = Math.abs(e.amount);
  return words.every((word) => {
    if (text.includes(word)) return true;
    const digits = word.replace(/[,₱$€£¥]/g, '');
    if (!/^\d+(\.\d+)?$/.test(digits)) return false;
    const n = Number(digits);
    return digits.includes('.') ? Math.abs(amount - n) < 0.005 : Math.trunc(amount) === n;
  });
}

export function searchEntries(entries: Expense[], f: SearchFilters, ctx: SearchContext, today = new Date()) {
  const { from, to } = periodRange(f, today);
  return entries
    .filter(
      (e) =>
        (from == null || e.date >= from) &&
        (to == null || e.date <= to) &&
        (f.kinds.length === 0 || f.kinds.includes(e.kind ?? 'expense')) &&
        (f.categoryIds.length === 0 || f.categoryIds.includes(e.category)) &&
        (f.accountIds.length === 0 ||
          f.accountIds.includes(e.accountId ?? '') ||
          (e.kind === 'transfer' && f.accountIds.includes(e.toAccountId ?? ''))) &&
        matchesQuery(e, f.query, ctx),
    )
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
}

/** Spending and income in a list. Transfers and balance adjustments count toward neither. */
export const totalsOf = (list: Expense[]) => ({ count: list.length, spent: sum(spendingOf(list)), income: sum(incomeOf(list)) });

/** Entries grouped by day, newest first, with each day's totals. Expects a list sorted newest first. */
export function groupByDay(sorted: Expense[]) {
  const byDay = new Map<string, Expense[]>();
  for (const e of sorted) byDay.set(e.date, [...(byDay.get(e.date) ?? []), e]);
  return [...byDay].map(([date, data]) => ({ date, data, ...totalsOf(data) }));
}

/** How many filters (besides the text) are switched on. */
export const activeFilterCount = (f: SearchFilters) =>
  [f.kinds.length > 0, f.categoryIds.length > 0, f.accountIds.length > 0, f.period !== 'all'].filter(Boolean).length;
