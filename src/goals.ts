import { dayLabel, formatMoney, parseDateKey, toDateKey } from './data';

/** Money set aside for a goal (positive) or taken back out (negative). Doesn't change any account balance. */
export type GoalDeposit = { id: string; amount: number; date: string; note: string; createdAt: number };

export type Goal = {
  id: string;
  name: string;
  emoji: string;
  color: string;
  target: number;
  /** YYYY-MM-DD, or null for no deadline. */
  deadline: string | null;
  deposits: GoalDeposit[];
  createdAt: number;
};

export const GOAL_EMOJIS = ['🎯', '🛡️', '🏖️', '✈️', '🚗', '🏠', '💍', '🎓', '💻', '📱', '🎁', '👶', '🏥', '🐷', '💰', '🎮'];

export const goalSaved = (goal: Goal) => Math.round(goal.deposits.reduce((t, d) => t + d.amount, 0) * 100) / 100;

/** 0..1 */
export const goalProgress = (goal: Goal) => (goal.target > 0 ? Math.min(Math.max(goalSaved(goal) / goal.target, 0), 1) : 0);

const DAY = 24 * 60 * 60 * 1000;
const AVG_MONTH_DAYS = 30.44;

export type GoalStatus =
  | { kind: 'reached' }
  | { kind: 'no-deadline'; remaining: number }
  | { kind: 'overdue'; remaining: number }
  /** `perMonth` to save from today to reach the target on the deadline (the last month counts in full). */
  | { kind: 'on-the-way'; remaining: number; perMonth: number; daysLeft: number };

export function goalStatus(goal: Goal, today = new Date()): GoalStatus {
  const remaining = Math.round((goal.target - goalSaved(goal)) * 100) / 100;
  if (remaining <= 0) return { kind: 'reached' };
  if (!goal.deadline) return { kind: 'no-deadline', remaining };
  const todayKey = toDateKey(today);
  if (goal.deadline < todayKey) return { kind: 'overdue', remaining };
  const daysLeft = Math.round((parseDateKey(goal.deadline).getTime() - parseDateKey(todayKey).getTime()) / DAY);
  const months = Math.max(1, Math.ceil(daysLeft / AVG_MONTH_DAYS));
  return { kind: 'on-the-way', remaining, perMonth: Math.ceil((remaining / months) * 100) / 100, daysLeft };
}

/** Goals in the order to show: unfinished first (soonest deadline first, then no deadline), reached last. */
export function sortGoals(goals: Goal[]) {
  const rank = (g: Goal) => (goalSaved(g) >= g.target ? 2 : g.deadline ? 0 : 1);
  return [...goals].sort(
    (a, b) => rank(a) - rank(b) || (a.deadline ?? '').localeCompare(b.deadline ?? '') || a.createdAt - b.createdAt,
  );
}

/** One line about where a goal stands, e.g. "Save ₱5,000.00 a month to reach it by Jun 30". */
export function describeGoal(goal: Goal, symbol: string, today = new Date()) {
  const s = goalStatus(goal, today);
  switch (s.kind) {
    case 'reached':
      return 'Goal reached 🎉';
    case 'no-deadline':
      return `${formatMoney(s.remaining, symbol)} to go`;
    case 'overdue':
      return `Deadline passed · ${formatMoney(s.remaining, symbol)} to go`;
    default:
      return s.daysLeft <= 31
        ? `${formatMoney(s.remaining, symbol)} to go · ${s.daysLeft === 0 ? 'due today' : `${s.daysLeft} ${s.daysLeft === 1 ? 'day' : 'days'} left`}`
        : `Save ${formatMoney(s.perMonth, symbol)} a month to reach it by ${dayLabel(goal.deadline!, today)}`;
  }
}
