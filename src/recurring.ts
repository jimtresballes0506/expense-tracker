import { dayLabel, parseDateKey, toDateKey, type Expense } from './data';

export const FREQUENCIES = ['weekly', 'monthly', 'yearly'] as const;
export type Frequency = (typeof FREQUENCIES)[number];
export const FREQUENCY_LABEL: Record<Frequency, string> = { weekly: 'Weekly', monthly: 'Monthly', yearly: 'Yearly' };

/** A template that adds the same entry every week, month or year. */
export type RecurringRule = {
  id: string;
  /** The entry to add each time (date and id are filled in per occurrence). */
  template: Omit<Expense, 'id' | 'createdAt' | 'date' | 'recurringId'>;
  frequency: Frequency;
  /** Day of month the rule was set up on (1–31); short months use their last day. */
  anchorDay: number;
  /** Next date to add an entry on, YYYY-MM-DD. */
  nextDate: string;
  paused: boolean;
  createdAt: number;
};

/** The occurrence after `date`. Monthly/yearly keep `anchorDay`, clamped to the month's length (31 → Feb 28/29). */
export function nextOccurrence(date: string, frequency: Frequency, anchorDay: number): string {
  const d = parseDateKey(date);
  if (frequency === 'weekly') {
    d.setDate(d.getDate() + 7);
    return toDateKey(d);
  }
  const year = d.getFullYear() + (frequency === 'yearly' ? 1 : 0);
  const month = d.getMonth() + (frequency === 'monthly' ? 1 : 0);
  const lastDay = new Date(year, month + 1, 0).getDate();
  return toDateKey(new Date(year, month, Math.min(anchorDay, lastDay)));
}

/** Most occurrences added in one go, so a rule can't flood the app (e.g. a weekly rule left for years). */
const MAX_CATCH_UP = 120;

/**
 * Adds every occurrence that is due (date on or before `today`) and moves each rule's `nextDate` forward.
 * Occurrence ids are `<ruleId>@<date>`, so running this twice never adds the same occurrence twice.
 */
export function runDueRules(rules: RecurringRule[], existing: Expense[], today: string, now = Date.now()) {
  const have = new Set(existing.map((e) => e.id));
  const added: Expense[] = [];
  let changed = false;
  const updated = rules.map((rule) => {
    if (rule.paused || rule.nextDate > today) return rule;
    let next = rule.nextDate;
    for (let n = 0; next <= today && n < MAX_CATCH_UP; n++) {
      const id = `${rule.id}@${next}`;
      if (!have.has(id)) {
        added.push({ ...rule.template, id, date: next, createdAt: now, recurringId: rule.id });
        have.add(id);
      }
      next = nextOccurrence(next, rule.frequency, rule.anchorDay);
    }
    changed = true;
    return { ...rule, nextDate: next };
  });
  return { rules: changed ? updated : rules, added };
}

const ordinal = (n: number) => {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] ?? s[v] ?? s[0]}`;
};

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** "Every month on the 15th" style description of when a rule adds entries. */
export function describeSchedule(frequency: Frequency, startDate: string, anchorDay = Number(startDate.slice(8, 10))) {
  const d = parseDateKey(startDate);
  if (frequency === 'weekly') return `Every ${WEEKDAYS[d.getDay()]}`;
  const day = anchorDay > 28 ? `${ordinal(anchorDay)} (or the month's last day)` : ordinal(anchorDay);
  return frequency === 'monthly' ? `Every month on the ${day}` : `Every year on ${MONTHS[d.getMonth()]} ${ordinal(anchorDay)}`;
}

/** Hint shown under the Repeat row on the Add screen. */
export function repeatHint(frequency: Frequency, startDate: string) {
  const next = nextOccurrence(startDate, frequency, Number(startDate.slice(8, 10)));
  return `${describeSchedule(frequency, startDate)}. Spendly adds it automatically; next one ${dayLabel(next)}.`;
}
