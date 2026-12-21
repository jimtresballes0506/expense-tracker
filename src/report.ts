import { incomeOf, parseDateKey, shiftMonth, spendingOf, sum, toMonthKey, type Expense } from './data';
import { goalSaved, type Goal } from './goals';

export const TOP_CATEGORIES = 5;
export const TOP_EXPENSES = 5;

export type MonthReport = {
  month: string;
  /** True while the month is still running (the daily average counts the days so far). */
  inProgress: boolean;
  entryCount: number;
  income: number;
  spent: number;
  net: number;
  /** Share of income kept (net ÷ income); null without income. */
  savingsRate: number | null;
  prevSpent: number;
  /** Change in spending vs the month before, as a fraction; null when there was no spending then. */
  spentChange: number | null;
  dailyAverage: number;
  days: number;
  topCategories: { id: string; amount: number; share: number }[];
  /** Spending in categories beyond the top ones. */
  otherCategories: number;
  biggest: Expense[];
  budget: { total: number | null; overCategories: { id: string; spent: number; budget: number }[] };
  goals: { savedThisMonth: number; list: { goal: Goal; saved: number; addedThisMonth: number }[] };
};

const round = (n: number) => Math.round(n * 100) / 100;

export function buildReport({
  entries,
  month,
  monthlyBudget,
  categoryBudgets,
  goals,
  today = new Date(),
}: {
  entries: Expense[];
  month: string;
  monthlyBudget: number | null;
  categoryBudgets: Partial<Record<string, number>>;
  goals: Goal[];
  today?: Date;
}): MonthReport {
  const inMonth = entries.filter((e) => e.date.startsWith(month));
  const spending = spendingOf(inMonth);
  const spent = round(sum(spending));
  const income = round(sum(incomeOf(inMonth)));
  const net = round(income - spent);
  const prevSpent = round(sum(spendingOf(entries.filter((e) => e.date.startsWith(shiftMonth(month, -1))))));

  const first = parseDateKey(`${month}-01`);
  const daysInMonth = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const inProgress = month === toMonthKey(today);
  const days = inProgress ? today.getDate() : daysInMonth;

  const byCategory = new Map<string, number>();
  for (const e of spending) byCategory.set(e.category, (byCategory.get(e.category) ?? 0) + e.amount);
  const ranked = [...byCategory].map(([id, amount]) => ({ id, amount: round(amount), share: spent > 0 ? amount / spent : 0 }));
  ranked.sort((a, b) => b.amount - a.amount);

  const goalRows = goals.map((goal) => ({
    goal,
    saved: goalSaved(goal),
    addedThisMonth: round(goal.deposits.filter((d) => d.date.startsWith(month)).reduce((t, d) => t + d.amount, 0)),
  }));

  return {
    month,
    inProgress,
    entryCount: inMonth.length,
    income,
    spent,
    net,
    savingsRate: income > 0 ? net / income : null,
    prevSpent,
    spentChange: prevSpent > 0 ? (spent - prevSpent) / prevSpent : null,
    dailyAverage: round(spent / days),
    days,
    topCategories: ranked.slice(0, TOP_CATEGORIES),
    otherCategories: round(ranked.slice(TOP_CATEGORIES).reduce((t, r) => t + r.amount, 0)),
    biggest: [...spending].sort((a, b) => b.amount - a.amount || a.date.localeCompare(b.date)).slice(0, TOP_EXPENSES),
    budget: {
      total: monthlyBudget,
      overCategories: ranked
        .filter((r) => (categoryBudgets[r.id] ?? Infinity) < r.amount)
        .map((r) => ({ id: r.id, spent: r.amount, budget: categoryBudgets[r.id]! })),
    },
    goals: {
      savedThisMonth: round(goalRows.reduce((t, g) => t + g.addedThisMonth, 0)),
      list: goalRows.filter((g) => g.addedThisMonth !== 0 || g.saved < g.goal.target),
    },
  };
}

/** File name for a month's PDF, e.g. Spendly-report-2026-12.pdf */
export const reportFileName = (month: string) => `Spendly-report-${month}.pdf`;
