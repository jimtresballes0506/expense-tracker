import { accountBalance, spendingOf, sum, type Expense } from '../data';
import { describeSchedule, nextOccurrence, runDueRules, type RecurringRule } from '../recurring';

const salary: RecurringRule = {
  id: 'r1',
  template: { kind: 'income', amount: 25000, category: 'salary', note: 'Salary', accountId: 'bdo' },
  frequency: 'monthly',
  anchorDay: 15,
  nextDate: '2026-10-15',
  paused: false,
  createdAt: 0,
};

describe('nextOccurrence', () => {
  it('keeps the anchor day through short months', () => {
    expect(nextOccurrence('2026-01-31', 'monthly', 31)).toBe('2026-02-28');
    expect(nextOccurrence('2026-02-28', 'monthly', 31)).toBe('2026-03-31');
    expect(nextOccurrence('2026-04-30', 'monthly', 31)).toBe('2026-05-31');
    expect(nextOccurrence('2027-12-15', 'monthly', 15)).toBe('2028-01-15');
  });

  it('handles leap days and weeks across years', () => {
    expect(nextOccurrence('2028-02-29', 'yearly', 29)).toBe('2029-02-28');
    expect(nextOccurrence('2029-02-28', 'yearly', 29)).toBe('2030-02-28');
    expect(nextOccurrence('2026-12-28', 'weekly', 28)).toBe('2027-01-04');
  });
});

describe('runDueRules', () => {
  it('catches up on missed months and advances nextDate', () => {
    const { rules, added } = runDueRules([salary], [], '2026-12-21', 1);
    expect(added.map((e) => e.date)).toEqual(['2026-10-15', '2026-11-15', '2026-12-15']);
    expect(added.every((e) => e.recurringId === 'r1' && e.accountId === 'bdo' && e.id === `r1@${e.date}`)).toBe(true);
    expect(rules[0].nextDate).toBe('2027-01-15');
  });

  it('never adds the same occurrence twice', () => {
    const first = runDueRules([salary], [], '2026-12-21');
    const again = runDueRules(first.rules, first.added, '2026-12-21');
    expect(again.added).toHaveLength(0);
    expect(again.rules).toBe(first.rules);
    // Even re-running from the old nextDate finds nothing new
    expect(runDueRules([salary], first.added, '2026-12-21').added).toHaveLength(0);
  });

  it('skips paused rules and rules not due yet', () => {
    expect(runDueRules([{ ...salary, paused: true }], [], '2026-12-21').added).toHaveLength(0);
    const notDue = [{ ...salary, nextDate: '2027-01-15' }];
    const r = runDueRules(notDue, [], '2027-01-14');
    expect(r.added).toHaveLength(0);
    expect(r.rules).toBe(notDue);
  });

  it('caps a long catch-up and continues on the next run', () => {
    const weekly: RecurringRule = { ...salary, id: 'w', frequency: 'weekly', nextDate: '2020-01-01' };
    const w1 = runDueRules([weekly], [], '2026-12-21');
    expect(w1.added).toHaveLength(120);
    const w2 = runDueRules(w1.rules, w1.added, '2026-12-21');
    expect(w2.added.length).toBeGreaterThan(0);
    expect(w2.added.some((e) => w1.added.some((x) => x.id === e.id))).toBe(false);
  });

  it('backfills a repeat that starts in the past, as the store does on save', () => {
    const rent = { kind: 'expense' as const, amount: 8000, category: 'bills' as const, note: 'Rent', accountId: 'bdo' };
    const first: Expense = { ...rent, id: 'r2@2026-10-01', date: '2026-10-01', createdAt: 1, recurringId: 'r2' };
    const rule: RecurringRule = {
      id: 'r2',
      template: rent,
      frequency: 'monthly',
      anchorDay: 1,
      nextDate: nextOccurrence('2026-10-01', 'monthly', 1),
      paused: false,
      createdAt: 1,
    };
    const { added } = runDueRules([rule], [first], '2026-12-21');
    expect(added.map((e) => e.date)).toEqual(['2026-11-01', '2026-12-01']);
    const all = [first, ...added];
    expect(sum(spendingOf(all))).toBe(24000);
    expect(accountBalance({ id: 'bdo', name: 'BDO', type: 'bank', startingBalance: 50000, createdAt: 0 }, all)).toBe(26000);
  });
});

describe('describeSchedule', () => {
  it('describes each frequency in plain words', () => {
    expect(describeSchedule('monthly', '2026-12-15')).toBe('Every month on the 15th');
    expect(describeSchedule('monthly', '2026-12-31')).toBe("Every month on the 31st (or the month's last day)");
    expect(describeSchedule('weekly', '2026-12-21')).toBe('Every Monday');
    expect(describeSchedule('yearly', '2026-03-03')).toBe('Every year on March 3rd');
    expect(describeSchedule('monthly', '2026-12-12')).toBe('Every month on the 12th');
    expect(describeSchedule('monthly', '2026-12-22')).toBe('Every month on the 22nd');
  });
});
