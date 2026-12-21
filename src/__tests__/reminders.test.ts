import { categoryInfo, DEFAULT_CATEGORIES, type Account, type Expense } from '../data';
import type { RecurringRule } from '../recurring';
import { BILL_DAYS, DAILY_DAYS, DEFAULT_REMINDERS, loggedToday, MAX_REMINDERS, planReminders, type ReminderSettings } from '../reminderPlan';

const accounts: Account[] = [{ id: 'bdo', name: 'BDO', type: 'bank', startingBalance: 0, createdAt: 1 }];

const rule = (id: string, changes: Partial<RecurringRule> & { note?: string; amount?: number; kind?: Expense['kind'] }): RecurringRule => {
  const { note = '', amount = 100, kind = 'expense', ...rest } = changes;
  return {
    id,
    template: { kind, amount, category: 'bills', note, accountId: 'bdo' },
    frequency: 'monthly',
    anchorDay: 1,
    nextDate: '2027-01-01',
    paused: false,
    createdAt: 1,
    ...rest,
  };
};

// Monday 21 Dec 2026, 10:00 local time
const now = new Date(2026, 11, 21, 10, 0);

const plan = (settings: Partial<ReminderSettings>, rules: RecurringRule[] = [], entries: Expense[] = [], at = now) =>
  planReminders({
    settings: { ...DEFAULT_REMINDERS, ...settings },
    rules,
    entries,
    accounts,
    categoryLabel: (id) => categoryInfo(id, DEFAULT_CATEGORIES).label,
    symbol: '₱',
    now: at,
  });

const when = (d: Date) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;

describe('bill reminders', () => {
  it('reminds at 9 AM the day before each due date in the window', () => {
    const r = plan({ bills: true }, [rule('rent', { note: 'Rent', amount: 8000 })]);
    expect(r.map((x) => [x.id, when(x.date)])).toEqual([
      ['bill-2027-01-01', '2026-12-31 9:00'],
      ['bill-2027-02-01', '2027-1-31 9:00'],
    ]);
    expect(r[0]).toMatchObject({ title: 'Rent is due tomorrow', body: '₱8,000.00 from BDO. Spendly adds it for you.', url: '/recurring' });
  });

  it('combines bills due the same day and names unnamed ones by category', () => {
    const r = plan({ bills: true }, [rule('rent', { note: 'Rent', amount: 8000 }), rule('net', { amount: 1299 })]);
    expect(r[0]).toMatchObject({ title: '2 bills are due tomorrow', body: 'Rent ₱8,000.00 · Bills ₱1,299.00' });
  });

  it('skips paused rules, income and transfers, and bills due today or too far ahead', () => {
    const r = plan({ bills: true }, [
      rule('paused', { paused: true }),
      rule('salary', { kind: 'income' }),
      rule('move', { kind: 'transfer' }),
      rule('today', { nextDate: '2026-12-21', frequency: 'yearly', anchorDay: 21 }),
      rule('far', { nextDate: '2027-03-01', frequency: 'yearly' }),
    ]);
    expect(r).toEqual([]);
  });

  it('skips a reminder whose time has passed (due tomorrow, after 9 AM today)', () => {
    const r = plan({ bills: true }, [rule('tmr', { nextDate: '2026-12-22', frequency: 'yearly', anchorDay: 22 })]);
    expect(r).toEqual([]);
    const early = plan({ bills: true }, [rule('tmr', { nextDate: '2026-12-22', frequency: 'yearly', anchorDay: 22 })], [], new Date(2026, 11, 21, 8));
    expect(early.map((x) => when(x.date))).toEqual(['2026-12-21 9:00']);
  });

  it('covers weekly bills through the whole window', () => {
    const r = plan({ bills: true }, [rule('gym', { frequency: 'weekly', nextDate: '2026-12-23' })]);
    expect(r.length).toBe(Math.floor((BILL_DAYS - 2) / 7) + 1);
  });

  it('does nothing when switched off', () => {
    expect(plan({}, [rule('rent', {})])).toEqual([]);
  });
});

describe('daily reminder', () => {
  it('schedules the next days at the chosen time, starting today if the time is still ahead', () => {
    const r = plan({ daily: true, dailyHour: 20 });
    expect(r).toHaveLength(DAILY_DAYS);
    expect(when(r[0].date)).toBe('2026-12-21 20:00');
    expect(when(r[r.length - 1].date)).toBe('2027-1-3 20:00');
    expect(r[0]).toMatchObject({ id: 'daily-2026-12-21', url: '/add' });
  });

  it('starts tomorrow once today’s time has passed', () => {
    const r = plan({ daily: true, dailyHour: 9 });
    expect(when(r[0].date)).toBe('2026-12-22 9:00');
    expect(r).toHaveLength(DAILY_DAYS - 1);
  });

  it('skips today when something was entered by hand today, but not for recurring entries', () => {
    const typed: Expense = { id: 'a', amount: 1, category: 'food', note: '', date: '2026-12-20', createdAt: new Date(2026, 11, 21, 9).getTime() };
    const auto: Expense = { ...typed, id: 'b', recurringId: 'rent' };
    const yesterday: Expense = { ...typed, id: 'c', createdAt: new Date(2026, 11, 20, 23).getTime() };
    expect(loggedToday([typed], now)).toBe(true);
    expect(loggedToday([auto, yesterday], now)).toBe(false);
    expect(when(plan({ daily: true }, [], [typed])[0].date)).toBe('2026-12-22 20:00');
    expect(when(plan({ daily: true }, [], [auto])[0].date)).toBe('2026-12-21 20:00');
  });
});

describe('together', () => {
  it('sorts everything by time and stays under the limit', () => {
    const many = Array.from({ length: 10 }, (_, i) => rule(`r${i}`, { frequency: 'weekly', nextDate: `2026-12-${22 + (i % 7)}` }));
    const r = plan({ bills: true, daily: true }, many);
    expect(r.length).toBeLessThanOrEqual(MAX_REMINDERS);
    expect(r.every((x, i) => i === 0 || r[i - 1].date <= x.date)).toBe(true);
    expect(new Set(r.map((x) => x.id)).size).toBe(r.length);
  });
});
