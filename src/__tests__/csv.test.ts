import { expenseKey, parseCsv, planImport, toCsv } from '../csv';
import { accountBalance, migrateAccounts, type Account, type Expense } from '../data';

const accounts: Account[] = [
  { id: 'cash', name: 'Cash', type: 'cash', startingBalance: 1000, createdAt: 1 },
  { id: 'bdo', name: 'BDO', type: 'bank', startingBalance: 20000, createdAt: 2 },
  { id: 'gc', name: 'GCash', type: 'ewallet', startingBalance: 0, createdAt: 3 },
];

const entries: Expense[] = [
  { id: '1', kind: 'income', amount: 25000, category: 'salary', note: 'Dec pay', date: '2026-12-15', createdAt: 1, accountId: 'bdo' },
  { id: '2', kind: 'transfer', amount: 2000, category: 'transfer', note: 'ATM', date: '2026-12-16', createdAt: 2, accountId: 'bdo', toAccountId: 'cash' },
  { id: '3', amount: 150, category: 'food', note: 'Lunch, "big"\nwith team', date: '2026-12-16', createdAt: 3, accountId: 'cash' },
  { id: '4', kind: 'expense', amount: 300, category: 'bills', note: '', date: '2026-12-17', createdAt: 4, accountId: 'gc' },
  { id: '5', kind: 'adjustment', amount: -37.5, category: 'adjustment', note: '', date: '2026-12-20', createdAt: 5, accountId: 'cash' },
];

describe('toCsv / parseCsv', () => {
  it('round-trips every entry type, including quotes, commas and line breaks', () => {
    const csv = toCsv(entries, accounts, 'PHP');
    expect(csv.split('\n')[0]).toBe('date,type,category,note,amount_PHP,account,to_account');
    expect(csv).toContain('adjustment,Balance adjustment,,-37.50,Cash');
    const { expenses, invalid } = parseCsv(csv);
    expect(invalid).toBe(0);
    expect(expenses).toHaveLength(entries.length);
    expect(expenses.find((e) => e.kind === 'transfer')).toMatchObject({ account: 'BDO', toAccount: 'Cash', amount: 2000 });
    expect(expenses.find((e) => e.category === 'food')?.note).toBe('Lunch, "big"\nwith team');
  });

  it('reads Excel-style files (BOM, CRLF) and maps categories by label or key', () => {
    const r = parseCsv('\uFEFFdate,category,note,amount_USD\r\n2026-11-02,Shopping,Shoes,61\r\n2026-11-03,fun,,₱5.25\r\n2026-11-05,Unknown,z,7\r\n');
    expect(r.invalid).toBe(0);
    expect(r.expenses.map((e) => [e.kind, e.category, e.amount])).toEqual([
      ['expense', 'shopping', 61],
      ['expense', 'fun', 5.25],
      ['expense', 'other', 7],
    ]);
  });

  it('treats files without a type column (older exports) as expenses', () => {
    const r = parseCsv('date,category,note,amount_PHP\n2026-12-01,Salary,oops,10\n');
    expect(r.expenses[0]).toMatchObject({ kind: 'expense', category: 'other', account: '' });
  });

  it('counts bad rows as invalid', () => {
    const r = parseCsv(
      'date,type,category,note,amount,account,to_account\n' +
        'bad,expense,Food,,3,,\n' + // bad date
        '2026-12-01,expense,Food,,-5,,\n' + // negative expense
        '2026-12-01,adjustment,,,0,Cash,\n' + // zero adjustment
        '2026-12-01,transfer,,,5,BDO,\n' + // transfer without destination
        '2026-12-01,transfer,,,5,BDO,bdo\n' + // transfer to itself
        '2026-12-01,expense,Food,,5,bdo,\n',
    );
    expect(r.invalid).toBe(5);
    expect(r.expenses).toHaveLength(1);
  });

  it('rejects files without date or amount columns', () => {
    expect(() => parseCsv('foo,bar\n1,2')).toThrow(/missing/);
  });
});

describe('planImport', () => {
  const parsed = parseCsv(toCsv(entries, accounts, 'PHP')).expenses;

  it('restores into a fresh install, recreating accounts by name', () => {
    const fresh = migrateAccounts([], undefined);
    const plan = planImport(parsed, fresh.expenses, fresh.accounts, 'cash');
    expect(plan.added).toHaveLength(5);
    expect(plan.newAccounts).toEqual(['BDO', 'GCash']);
    expect(plan.accounts.map((a) => [a.name, a.type])).toEqual([
      ['Cash', 'cash'],
      ['BDO', 'bank'],
      ['GCash', 'ewallet'],
    ]);
    const t = plan.added.find((e) => e.kind === 'transfer')!;
    expect(plan.accounts.find((a) => a.id === t.accountId)?.name).toBe('BDO');
    expect(plan.accounts.find((a) => a.id === t.toAccountId)?.name).toBe('Cash');
    expect(plan.added.every((e) => !('account' in e) && !('toAccount' in e))).toBe(true);
    // With the starting balance re-entered, the balance matches the original
    const bdo = plan.accounts.find((a) => a.name === 'BDO')!;
    expect(accountBalance({ ...bdo, startingBalance: 20000 }, plan.added)).toBe(accountBalance(accounts[1], entries));
  });

  it('skips everything when the same file is imported again', () => {
    const fresh = migrateAccounts([], undefined);
    const first = planImport(parsed, fresh.expenses, fresh.accounts, 'cash');
    const again = planImport(parsed, first.added, first.accounts, 'cash');
    expect(again.added).toHaveLength(0);
    expect(again.duplicates).toBe(5);
    expect(again.newAccounts).toEqual([]);
  });

  it('puts rows without an account into the fallback account and dedupes against migrated data', () => {
    const m = migrateAccounts([{ id: 'a', amount: 100, category: 'food', note: '', date: '2026-12-01', createdAt: 1 }], undefined);
    const old = parseCsv('date,category,note,amount_PHP\n2026-12-01,Food,,100.00\n').expenses;
    expect(planImport(old, m.expenses, m.accounts, 'cash').added).toHaveLength(0);
    const other = parseCsv('date,category,note,amount\n2026-12-03,Food,,7\n').expenses;
    expect(planImport(other, [], accounts, 'gc').added[0].accountId).toBe('gc');
  });

  it('matches account names case-insensitively', () => {
    const rows = parseCsv('date,type,category,note,amount,account\n2026-12-01,expense,Food,,5,bdo\n').expenses;
    expect(planImport(rows, [], accounts, 'cash').added[0].accountId).toBe('bdo');
  });

  it('does not treat an expense and an income with the same details as duplicates', () => {
    const base = { date: '2026-12-01', note: '', amount: 5, account: 'Cash', toAccount: '' };
    expect(expenseKey({ ...base, kind: 'income', category: 'other_income' })).not.toBe(
      expenseKey({ ...base, kind: 'expense', category: 'other' }),
    );
  });
});
