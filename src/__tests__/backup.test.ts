import { parseBackup, serializeBackup, type SpendlyData } from '../backup';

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
  categoryBudgets: { food: 3000, bills: 5000 },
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
    expect(summary).toEqual({ exportedAt: '2026-12-21T07:00:00.000Z', entries: 4, accounts: 2, recurring: 1 });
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
