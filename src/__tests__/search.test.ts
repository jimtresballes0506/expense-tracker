import { categoryInfo, DEFAULT_CATEGORIES, type Account, type Expense } from '../data';
import { activeFilterCount, emptyFilters, groupByDay, matchesQuery, periodRange, searchEntries, totalsOf, type SearchFilters } from '../search';

const accounts: Account[] = [
  { id: 'cash', name: 'Cash', type: 'cash', startingBalance: 0, createdAt: 1 },
  { id: 'bdo', name: 'BDO', type: 'bank', startingBalance: 0, createdAt: 2 },
  { id: 'gc', name: 'GCash', type: 'ewallet', startingBalance: 0, createdAt: 3 },
];
const ctx = {
  categoryLabel: (id: string) => categoryInfo(id, DEFAULT_CATEGORIES).label,
  accountName: (id?: string) => accounts.find((a) => a.id === id)?.name ?? '',
};

const entries: Expense[] = [
  { id: 'grab1', amount: 245, category: 'travel', note: 'Grab to office', date: '2026-12-02', createdAt: 1, accountId: 'gc' },
  { id: 'grab2', amount: 1500.75, category: 'travel', note: 'GRAB airport', date: '2026-11-20', createdAt: 2, accountId: 'bdo' },
  { id: 'lunch', kind: 'expense', amount: 150, category: 'food', note: 'Lunch', date: '2026-12-02', createdAt: 3, accountId: 'cash' },
  { id: 'pay', kind: 'income', amount: 25000, category: 'salary', note: 'Dec pay', date: '2026-12-15', createdAt: 4, accountId: 'bdo' },
  { id: 'atm', kind: 'transfer', amount: 2000, category: 'transfer', note: 'ATM', date: '2026-12-16', createdAt: 5, accountId: 'bdo', toAccountId: 'cash' },
  { id: 'fix', kind: 'adjustment', amount: -37.5, category: 'adjustment', note: '', date: '2026-12-20', createdAt: 6, accountId: 'cash' },
  { id: 'old', amount: 99, category: 'fun', note: 'Movie', date: '2025-06-01', createdAt: 7, accountId: 'cash' },
];

const today = new Date(2026, 11, 21); // 21 Dec 2026
const run = (changes: Partial<SearchFilters>) => searchEntries(entries, { ...emptyFilters(today), ...changes }, ctx, today).map((e) => e.id);

describe('matchesQuery', () => {
  const find = (q: string) => entries.filter((e) => matchesQuery(e, q, ctx)).map((e) => e.id);

  it('matches notes case-insensitively and needs every word', () => {
    expect(find('grab')).toEqual(['grab1', 'grab2']);
    expect(find('grab airport')).toEqual(['grab2']);
    expect(find('grab dinner')).toEqual([]);
  });

  it('matches category and account names, including both sides of a transfer', () => {
    expect(find('food')).toEqual(['lunch']);
    expect(find('gcash')).toEqual(['grab1']);
    expect(find('cash')).toEqual(['grab1', 'lunch', 'atm', 'fix', 'old']);
  });

  it('matches amounts by whole number or exact decimals, ignoring commas and currency signs', () => {
    expect(find('1500')).toEqual(['grab2']);
    expect(find('1,500.75')).toEqual(['grab2']);
    expect(find('₱25,000')).toEqual(['pay']);
    expect(find('1500.70')).toEqual([]);
    expect(find('37.5')).toEqual(['fix']); // adjustments match by size
    expect(find('15')).toEqual([]); // no partial number matches
  });

  it('matches everything for an empty query', () => {
    expect(find('   ')).toHaveLength(entries.length);
  });
});

describe('searchEntries', () => {
  it('returns everything newest first by default', () => {
    expect(run({})).toEqual(['fix', 'atm', 'pay', 'lunch', 'grab1', 'grab2', 'old']);
  });

  it('filters by type, category and account', () => {
    expect(run({ kinds: ['income', 'transfer'] })).toEqual(['atm', 'pay']);
    expect(run({ categoryIds: ['travel', 'fun'] })).toEqual(['grab1', 'grab2', 'old']);
    expect(run({ accountIds: ['cash'] })).toEqual(['fix', 'atm', 'lunch', 'old']); // the ATM transfer went into Cash
    expect(run({ kinds: ['expense'], accountIds: ['bdo'] })).toEqual(['grab2']);
  });

  it('treats entries saved before income existed as expenses', () => {
    expect(run({ kinds: ['expense'] })).toEqual(['lunch', 'grab1', 'grab2', 'old']);
  });

  it('filters by period, combined with the text', () => {
    expect(run({ period: 'this-month', query: 'grab' })).toEqual(['grab1']);
    expect(run({ period: 'last-month' })).toEqual(['grab2']);
    expect(run({ period: 'this-year' })).not.toContain('old');
    expect(run({ period: 'custom', from: '2026-12-15', to: '2026-12-02' })).toEqual(['pay', 'lunch', 'grab1']); // swapped bounds
  });
});

describe('periodRange', () => {
  it('covers whole months, across a year boundary', () => {
    const jan = new Date(2027, 0, 10);
    expect(periodRange({ period: 'last-month', from: '', to: '' }, jan)).toEqual({ from: '2026-12-01', to: '2026-12-31' });
    expect(periodRange({ period: 'last-3-months', from: '', to: '' }, jan)).toEqual({ from: '2026-11-01', to: '2027-01-31' });
    expect(periodRange({ period: 'this-month', from: '', to: '' }, new Date(2028, 1, 3))).toEqual({ from: '2028-02-01', to: '2028-02-29' });
    expect(periodRange({ period: 'all', from: '', to: '' }, jan)).toEqual({ from: null, to: null });
  });
});

describe('totals and grouping', () => {
  it('counts spending and income but not transfers or adjustments', () => {
    expect(totalsOf(entries)).toEqual({ count: 7, spent: 245 + 1500.75 + 150 + 99, income: 25000 });
  });

  it('groups a sorted list by day with day totals', () => {
    const days = groupByDay(searchEntries(entries, emptyFilters(today), ctx, today).filter((e) => e.date >= '2026-12-01'));
    expect(days.map((d) => [d.date, d.count, d.spent, d.income])).toEqual([
      ['2026-12-20', 1, 0, 0],
      ['2026-12-16', 1, 0, 0],
      ['2026-12-15', 1, 0, 25000],
      ['2026-12-02', 2, 395, 0],
    ]);
  });

  it('counts the filters that are switched on, not the text', () => {
    expect(activeFilterCount({ ...emptyFilters(today), query: 'grab' })).toBe(0);
    expect(activeFilterCount({ ...emptyFilters(today), kinds: ['income'], period: 'this-year' })).toBe(2);
  });
});
