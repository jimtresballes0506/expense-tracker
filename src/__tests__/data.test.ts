import {
  accountBalance,
  budgetLevel,
  categoriesFor,
  categoryInfo,
  dayLabel,
  DEFAULT_CATEGORIES,
  daysLeftInMonth,
  effectOn,
  formatMoney,
  incomeOf,
  migrateAccounts,
  migrateCategories,
  nextCategoryColor,
  shiftMonth,
  spendingOf,
  sum,
  type Account,
  type CategoryDef,
  type Expense,
} from '../data';

const accounts: Account[] = [
  { id: 'cash', name: 'Cash', type: 'cash', startingBalance: 1000, createdAt: 1 },
  { id: 'bdo', name: 'BDO', type: 'bank', startingBalance: 20000, createdAt: 2 },
  { id: 'gc', name: 'GCash', type: 'ewallet', startingBalance: 0, createdAt: 3 },
];

const entries: Expense[] = [
  { id: '1', kind: 'income', amount: 25000, category: 'salary', note: 'Pay', date: '2026-12-15', createdAt: 1, accountId: 'bdo' },
  { id: '2', kind: 'transfer', amount: 2000, category: 'transfer', note: 'ATM', date: '2026-12-16', createdAt: 2, accountId: 'bdo', toAccountId: 'cash' },
  { id: '3', amount: 150, category: 'food', note: 'Lunch', date: '2026-12-16', createdAt: 3, accountId: 'cash' },
  { id: '4', kind: 'expense', amount: 300, category: 'bills', note: '', date: '2026-12-17', createdAt: 4, accountId: 'gc' },
  { id: '5', kind: 'adjustment', amount: -37.5, category: 'adjustment', note: '', date: '2026-12-20', createdAt: 5, accountId: 'cash' },
];

describe('balances', () => {
  it('adds income, subtracts expenses, moves transfers and applies adjustments', () => {
    expect(accounts.map((a) => accountBalance(a, entries))).toEqual([2812.5, 43000, -300]);
  });

  it('effectOn agrees with accountBalance for every account', () => {
    for (const a of accounts) {
      expect(entries.reduce((t, e) => t + effectOn(e, a.id), a.startingBalance)).toBe(accountBalance(a, entries));
    }
    expect(effectOn(entries[1], 'bdo')).toBe(-2000);
    expect(effectOn(entries[1], 'cash')).toBe(2000);
    expect(effectOn(entries[2], 'bdo')).toBe(0);
  });

  it('counts only real spending and income (no transfers or adjustments)', () => {
    expect(sum(spendingOf(entries))).toBe(450);
    expect(sum(incomeOf(entries))).toBe(25000);
  });
});

describe('migrateAccounts', () => {
  const old: Expense[] = [
    { id: 'a', amount: 100, category: 'food', note: '', date: '2026-12-01', createdAt: 1 },
    { id: 'b', kind: 'income', amount: 500, category: 'salary', note: '', date: '2026-12-02', createdAt: 2 },
  ];

  it('creates a Cash account and moves pre-accounts entries into it', () => {
    const m = migrateAccounts(old, undefined);
    expect(m.accounts.map((a) => a.name)).toEqual(['Cash']);
    expect(m.expenses.every((e) => e.accountId === 'cash')).toBe(true);
    expect(accountBalance(m.accounts[0], m.expenses)).toBe(400);
  });

  it('leaves already-migrated data alone', () => {
    const m = migrateAccounts(old, undefined);
    expect(migrateAccounts(m.expenses, m.accounts).expenses).toEqual(m.expenses);
  });

  it('moves entries pointing at a missing account to the first account', () => {
    const m = migrateAccounts([{ ...old[0], accountId: 'gone' }], accounts);
    expect(m.expenses[0].accountId).toBe('cash');
  });
});

describe('formatting', () => {
  it('formats money with grouping, decimals and sign', () => {
    expect(formatMoney(842.3, '₱')).toBe('₱842.30');
    expect(formatMoney(1234567.891, '₱')).toBe('₱1,234,567.89');
    expect(formatMoney(-37.5, '₱')).toBe('-₱37.50');
    expect(formatMoney(1200, '₱', true)).toBe('₱1,200');
    expect(formatMoney(1200.5, '₱', true)).toBe('₱1,200.50');
  });

  it('labels days relative to today and adds the year for other years', () => {
    const today = new Date(2026, 11, 21);
    expect(dayLabel('2026-12-21', today)).toBe('Today');
    expect(dayLabel('2026-12-20', today)).toBe('Yesterday');
    expect(dayLabel('2026-03-03', today)).toBe('Mar 3');
    expect(dayLabel('2025-03-03', today)).toBe('Mar 3, 2025');
  });

  it('shifts months across years and counts days left', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(daysLeftInMonth(new Date(2026, 11, 15))).toBe(16);
  });
});

describe('budgetLevel', () => {
  it('warns from 90% and flags over 100%', () => {
    expect(budgetLevel(100, 300)).toBe('ok');
    expect(budgetLevel(270, 300)).toBe('warning');
    expect(budgetLevel(300, 300)).toBe('warning');
    expect(budgetLevel(301, 300)).toBe('over');
  });
});

describe('categories', () => {
  const mine: CategoryDef[] = [...DEFAULT_CATEGORIES, { id: 'pets', kind: 'expense', label: 'Pets', emoji: '🐶', color: '#16A34A' }];

  it('lists the categories for each entry type with Other last', () => {
    expect(categoriesFor('expense', mine)).toEqual(['food', 'travel', 'shopping', 'bills', 'fun', 'pets', 'other']);
    expect(categoriesFor('income', mine)).toEqual(['salary', 'freelance', 'gift', 'other_income']);
    expect(categoriesFor('transfer', mine)).toEqual(['transfer']);
  });

  it('describes fixed, custom and unknown categories', () => {
    expect(categoryInfo('pets', mine)).toMatchObject({ label: 'Pets', emoji: '🐶' });
    expect(categoryInfo('transfer', mine).label).toBe('Transfer');
    expect(categoryInfo('ghost', mine).label).toBe('Other');
  });

  it('gives data from before custom categories the built-in ones and leaves valid entries alone', () => {
    const old: Expense[] = [
      { id: 'a', amount: 1, category: 'food', note: '', date: '2026-12-01', createdAt: 1 },
      { id: 'b', kind: 'income', amount: 2, category: 'salary', note: '', date: '2026-12-01', createdAt: 2 },
    ];
    const m = migrateCategories(old, undefined);
    expect(m.categories).toEqual(DEFAULT_CATEGORIES);
    expect(m.entries).toBe(old);
  });

  it('moves entries in a missing category to the Other of their type', () => {
    const m = migrateCategories(
      [
        { kind: 'expense' as const, category: 'gone' },
        { kind: 'income' as const, category: 'gone' },
        { kind: 'transfer' as const, category: 'food' },
      ],
      mine,
    );
    expect(m.entries.map((e) => e.category)).toEqual(['other', 'other_income', 'transfer']);
  });

  it('picks an unused color for a new category', () => {
    const used = new Set(mine.filter((c) => c.kind === 'expense').map((c) => c.color));
    expect(used.has(nextCategoryColor('expense', mine))).toBe(false);
  });
});
