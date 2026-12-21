import { formatMoney, parseDateKey, toDateKey, type Account, type Expense } from './data';
import { nextOccurrence, type RecurringRule } from './recurring';

export type ReminderSettings = {
  /** A notification the day before a recurring expense is due. */
  bills: boolean;
  /** A nudge to log spending, skipped on days something was already logged. */
  daily: boolean;
  /** Daily reminder time, local. */
  dailyHour: number;
  dailyMinute: number;
};

export const DEFAULT_REMINDERS: ReminderSettings = { bills: false, daily: false, dailyHour: 20, dailyMinute: 0 };

export const DAILY_TIMES = [
  { hour: 12, label: '12 PM' },
  { hour: 18, label: '6 PM' },
  { hour: 20, label: '8 PM' },
  { hour: 21, label: '9 PM' },
  { hour: 22, label: '10 PM' },
] as const;

/**
 * Reminders are scheduled as one-off notifications over the coming days and planned again whenever the app
 * is used, so the daily one can be skipped once you've logged something. Keeping the total small stays well
 * inside the phone's limit on scheduled notifications.
 */
export const DAILY_DAYS = 14;
export const BILL_DAYS = 45;
export const BILL_HOUR = 9;
export const MAX_REMINDERS = 50;

export type PlannedReminder = { id: string; date: Date; title: string; body: string; url: string };

type PlanInput = {
  settings: ReminderSettings;
  rules: RecurringRule[];
  entries: Expense[];
  accounts: Account[];
  categoryLabel: (id: string) => string;
  symbol: string;
  now: Date;
};

const atTime = (dateKey: string, hour: number, minute: number) => {
  const d = parseDateKey(dateKey);
  d.setHours(hour, minute, 0, 0);
  return d;
};
const addDays = (dateKey: string, n: number) => {
  const d = parseDateKey(dateKey);
  d.setDate(d.getDate() + n);
  return toDateKey(d);
};

/** True when something was entered by hand today (entries added by recurring rules don't count). */
export const loggedToday = (entries: Expense[], now: Date) => {
  const today = toDateKey(now);
  return entries.some((e) => !e.recurringId && toDateKey(new Date(e.createdAt)) === today);
};

/** Every reminder to schedule from `now`, soonest first. */
export function planReminders({ settings, rules, entries, accounts, categoryLabel, symbol, now }: PlanInput): PlannedReminder[] {
  const today = toDateKey(now);
  const planned: PlannedReminder[] = [];

  if (settings.bills) {
    // Bills due on the same day share one notification.
    const dueOn = new Map<string, { name: string; amount: number; account: string }[]>();
    const lastDue = addDays(today, BILL_DAYS);
    for (const rule of rules) {
      const kind = rule.template.kind ?? 'expense';
      if (rule.paused || kind !== 'expense') continue;
      const bill = {
        name: rule.template.note || categoryLabel(rule.template.category),
        amount: rule.template.amount,
        account: accounts.find((a) => a.id === rule.template.accountId)?.name ?? '',
      };
      for (let due = rule.nextDate; due <= lastDue; due = nextOccurrence(due, rule.frequency, rule.anchorDay)) {
        if (due <= today || atTime(addDays(due, -1), BILL_HOUR, 0) <= now) continue;
        dueOn.set(due, [...(dueOn.get(due) ?? []), bill]);
      }
    }
    for (const [due, bills] of dueOn) {
      const one = bills.length === 1;
      planned.push({
        id: `bill-${due}`,
        date: atTime(addDays(due, -1), BILL_HOUR, 0),
        title: one ? `${bills[0].name} is due tomorrow` : `${bills.length} bills are due tomorrow`,
        body: one
          ? `${formatMoney(bills[0].amount, symbol)}${bills[0].account ? ` from ${bills[0].account}` : ''}. Spendly adds it for you.`
          : bills.map((b) => `${b.name} ${formatMoney(b.amount, symbol)}`).join(' · '),
        url: '/recurring',
      });
    }
  }

  if (settings.daily) {
    const skipToday = loggedToday(entries, now);
    for (let i = 0; i < DAILY_DAYS; i++) {
      const day = addDays(today, i);
      const date = atTime(day, settings.dailyHour, settings.dailyMinute);
      if (date <= now || (i === 0 && skipToday)) continue;
      planned.push({
        id: `daily-${day}`,
        date,
        title: 'Log today’s spending',
        body: 'Spent anything today? Add it to Spendly in a few seconds.',
        url: '/add',
      });
    }
  }

  return planned.sort((a, b) => a.date.getTime() - b.date.getTime()).slice(0, MAX_REMINDERS);
}
