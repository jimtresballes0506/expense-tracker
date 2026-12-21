import { parseBackup, serializeBackup, type SpendlyData } from '../backup';
import { DEFAULT_CATEGORIES } from '../data';

const data: SpendlyData = {
  expenses: [
    { id: '1', kind: 'income', amount: 25000, category: 'salary', note: 'Pay', date: '2026-12-15', createdAt: 1, accountId: 'bdo' },
    { id: '2', kind: 'transfer', amount: 2000, category: 'transfer', note: '', date: '2026-12-16', createdAt: 2, accountId: 'bdo', toAccountId: 'cash' },
    { id: '3', amount: 150, category: 'food', note: 'Lunch', date: '2026-12-16', createdAt: 3, accountId: 'cash' },
    { id: '4', kind: 'adjustment', amount: -37.5, category: 'adjustment', note: '', date: '2026-12-20', createdAt: 4, accountId: 'cash' },
  ],
  accounts: [
    { id: 'cash', name: 'Cash', type: 'cash', startingBalance: 1000, createdAt: 1 },
    { id: 'bdo', name: 'BDO', type: 'bank', startingBalance: 20000, createdAt: 2 },
  ],
  lastAccountId: 'bdo',
  monthlyBudget: 12000,
  categoryBudgets: { food: 3000, bills: 5000, pets: 800 },
  categories: [...DEFAULT_CATEGORIES, { id: 'pets', kind: 'expense', label: 'Pets', emoji: '🐶', color: '#16A34A' }],
  goals: [
    {
      id: 'g1',
      name: 'Emergency fund',
      emoji: '🛡️',
      color: '#0F766E',
      target: 50000,
      deadline: '2027-06-30',
      deposits: [
        { id: 'd1', amount: 5000, date: '2026-12-01', note: 'Start', createdAt: 1 },
        { id: 'd2', amount: -500, date: '2026-12-10', note: '', createdAt: 2 },
      ],
      createdAt: 1,
    },
  ],
  currency: 'PHP',
  theme: 'dark',
  recurring: [
    {
      id: 'r1',
      template: { kind: 'income', amount: 25000, category: 'salary', note: 'Pay', accountId: 'bdo' },
      frequency: 'monthly',
      anchorDay: 15,
      nextDate: '2027-01-15',
      paused: false,
      createdAt: 1,
    },
  ],
};

const text = serializeBackup(data, new Date('2026-12-21T07:00:00Z'));

/** Applies a change to a parsed copy of the backup file and serializes it again. */
const mutate = (change: (file: any) => void) => {
  const file = JSON.parse(text);
  change(file);
  return JSON.stringify(file);
};

describe('full backup', () => {
  it('restores exactly what was saved', () => {
    const { data: restored, summary } = parseBackup(text);
    expect(restored).toEqual(data);
    expect(summary).toEqual({ exportedAt: '2026-12-21T07:00:00.000Z', entries: 4, accounts: 2, recurring: 1, goals: 1 });
  });

  it('restores custom categories and the entries and budgets that use them', () => {
    const withPet = mutate((f) => (f.data.expenses[2].category = 'pets'));
    const restored = parseBackup(withPet).data;
    expect(restored.expenses[2].category).toBe('pets');
    expect(restored.categories.find((c) => c.id === 'pets')?.label).toBe('Pets');
    expect(restored.categoryBudgets.pets).toBe(800);
  });

  it('accepts version 2 backups (before savings goals) with no goals', () => {
    const v2 = parseBackup(
      mutate((f) => {
        f.version = 2;
        delete f.data.goals;
      }),
    );
    expect(v2.data.goals).toEqual([]);
    expect(v2.summary.goals).toBe(0);
  });

  it('accepts version 1 backups (before custom categories) with the built-in categories', () => {
    const v1 = parseBackup(
      mutate((f) => {
        f.version = 1;
        delete f.data.categories;
      }),
    ).data;
    expect(v1.categories).toEqual(DEFAULT_CATEGORIES);
    expect(v1.expenses).toEqual(data.expenses);
    expect(v1.categoryBudgets).toEqual({ food: 3000, bills: 5000 });
  });

  it('moves entries with an unknown or wrong-type category to Other, keeping both Others', () => {
    const fixed = parseBackup(
      mutate((f) => {
        f.data.expenses[2].category = 'ghost';
        f.data.expenses[0].category = 'food'; // an income can't be in a spending category
        f.data.recurring[0].template.category = 'ghost';
        f.data.categories = f.data.categories.filter((c: { id: string }) => c.id !== 'other_income');
      }),
    ).data;
    expect(fixed.expenses[2].category).toBe('other');
    expect(fixed.expenses[0].category).toBe('other_income');
    expect(fixed.recurring[0].template.category).toBe('other_income');
    expect(fixed.categories.some((c) => c.id === 'other_income' && c.kind === 'income')).toBe(true);
  });

  it('accepts backups saved before recurring entries existed', () => {
    expect(parseBackup(mutate((f) => delete f.data.recurring)).data.recurring).toEqual([]);
  });

  it.each([
    ['not JSON at all', 'not json', /not valid JSON/],
    ['a CSV file', 'date,amount\n2026-12-01,5', /not valid JSON/],
    ['another app’s JSON', mutate((f) => (f.format = 'other')), /missing Spendly header/],
    ['a newer backup version', mutate((f) => (f.version = 99)), /newer version/],
    ['no accounts', mutate((f) => (f.data.accounts = [])), /accounts/],
    ['an entry in a missing account', mutate((f) => (f.data.expenses[2].accountId = 'ghost')), /entry 3: account/],
    ['a non-numeric amount', mutate((f) => (f.data.expenses[0].amount = 'lots')), /entry 1: amount/],
    ['a transfer without a destination', mutate((f) => delete f.data.expenses[1].toAccountId), /transfer account/],
    ['an unknown repeat frequency', mutate((f) => (f.data.recurring[0].frequency = 'daily')), /recurring 1: frequency/],
    ['a category with no name', mutate((f) => (f.data.categories[0].label = ' ')), /category 1/],
    ['two categories with the same id', mutate((f) => (f.data.categories[1].id = 'food')), /category 2/],
    ['a category of unknown type', mutate((f) => (f.data.categories[0].kind = 'transfer')), /category 1: type/],
    ['a goal without a target', mutate((f) => (f.data.goals[0].target = 0)), /goal 1: target/],
    ['a goal with a bad deadline', mutate((f) => (f.data.goals[0].deadline = 'soon')), /goal 1: deadline/],
    ['a goal deposit without an amount', mutate((f) => delete f.data.goals[0].deposits[1].amount), /goal 1: deposit 2/],
  ])('rejects %s', (_label, input, message) => {
    expect(() => parseBackup(input)).toThrow(message);
  });

  it('falls back to safe defaults for junk settings', () => {
    const junk = parseBackup(
      mutate((f) => {
        f.data.currency = 'XYZ';
        f.data.theme = 'neon';
        f.data.monthlyBudget = -3;
        f.data.lastAccountId = 'ghost';
        f.data.categoryBudgets = { food: 'lots', fun: 50 };
      }),
    ).data;
    expect([junk.currency, junk.theme, junk.monthlyBudget, junk.lastAccountId]).toEqual(['PHP', 'system', null, null]);
    expect(junk.categoryBudgets).toEqual({ fun: 50 });
  });
});
