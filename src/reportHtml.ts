import { dayLabel, formatMoney, monthName, monthTitle, shiftMonth, toDateKey, type CategoryInfo } from './data';
import type { MonthReport } from './report';

/** Makes user text (notes, names) safe to put in HTML. */
export const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

type Options = {
  symbol: string;
  categoryInfo: (id: string) => CategoryInfo;
  accountName: (id?: string) => string;
  now?: Date;
};

const pct = (fraction: number) => `${Math.round(fraction * 100)}%`;

/** "Dec 21, 2026" */
export const fullDate = (d: Date) => `${monthName(toDateKey(d).slice(0, 7)).slice(0, 3)} ${d.getDate()}, ${d.getFullYear()}`;

/** One sentence comparing spending with the month before, or '' when there's nothing to compare. */
export function changeSentence(r: MonthReport, symbol: string) {
  if (r.spentChange == null) return '';
  const prev = monthName(shiftMonth(r.month, -1));
  const prevAmount = formatMoney(r.prevSpent, symbol);
  if (Math.round(r.spentChange * 100) === 0) return `About the same as ${prev} (${prevAmount}).`;
  return `${pct(Math.abs(r.spentChange))} ${r.spentChange > 0 ? 'more' : 'less'} than ${prev} (${prevAmount}).`;
}

/** A printable page for the report; turned into a PDF by expo-print. */
export function reportHtml(r: MonthReport, { symbol, categoryInfo, accountName, now = new Date() }: Options) {
  const money = (n: number) => escapeHtml(formatMoney(n, symbol));
  const label = (id: string) => escapeHtml(categoryInfo(id).label);

  const categories = r.topCategories
    .map((row) => {
      const info = categoryInfo(row.id);
      return `<tr>
        <td>${escapeHtml(info.emoji)} ${label(row.id)}</td>
        <td class="bar"><div style="width:${Math.max(row.share * 100, 1).toFixed(1)}%;background:${escapeHtml(info.color)}"></div></td>
        <td class="num">${money(row.amount)}</td>
        <td class="num muted">${pct(row.share)}</td>
      </tr>`;
    })
    .join('');
  const otherRow =
    r.otherCategories > 0
      ? `<tr><td class="muted">Everything else</td><td></td><td class="num">${money(r.otherCategories)}</td><td class="num muted">${pct(
          r.spent > 0 ? r.otherCategories / r.spent : 0,
        )}</td></tr>`
      : '';

  const biggest = r.biggest
    .map(
      (e) => `<tr>
        <td class="muted">${escapeHtml(dayLabel(e.date, now))}</td>
        <td>${escapeHtml(e.note || categoryInfo(e.category).label)}<div class="muted small">${label(e.category)}${
          accountName(e.accountId) ? ` · ${escapeHtml(accountName(e.accountId))}` : ''
        }</div></td>
        <td class="num">${money(e.amount)}</td>
      </tr>`,
    )
    .join('');

  const budgetLines = [
    r.budget.total != null &&
      `Monthly budget ${money(r.budget.total)}: ${
        r.spent <= r.budget.total
          ? `${money(r.spent)} spent, ${money(r.budget.total - r.spent)} left (${pct(r.spent / r.budget.total)} used).`
          : `over by ${money(r.spent - r.budget.total)}.`
      }`,
    ...r.budget.overCategories.map((o) => `${label(o.id)} went over its ${money(o.budget)} budget by ${money(o.spent - o.budget)}.`),
  ].filter(Boolean);

  const goals = r.goals.list
    .map(
      ({ goal, saved, addedThisMonth }) => `<tr>
        <td>${escapeHtml(goal.emoji)} ${escapeHtml(goal.name)}</td>
        <td class="bar"><div style="width:${Math.min(Math.max((saved / goal.target) * 100, 0), 100).toFixed(1)}%;background:${escapeHtml(
          goal.color,
        )}"></div></td>
        <td class="num">${money(saved)} <span class="muted">of ${money(goal.target)}</span></td>
        <td class="num ${addedThisMonth >= 0 ? 'pos' : ''}">${addedThisMonth === 0 ? '' : `${addedThisMonth > 0 ? '+' : ''}${money(addedThisMonth)}`}</td>
      </tr>`,
    )
    .join('');

  const section = (title: string, body: string) => (body ? `<h2>${title}</h2>${body}` : '');

  return `<!DOCTYPE html>
<html><head><meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<style>
  @page { margin: 32px; }
  body { font-family: -apple-system, Roboto, 'Helvetica Neue', Arial, sans-serif; color: #0B1C30; font-size: 12px; margin: 0; }
  header { border-bottom: 3px solid #0F766E; padding-bottom: 10px; margin-bottom: 16px; }
  .brand { color: #0F766E; font-weight: 700; font-size: 13px; letter-spacing: .5px; }
  h1 { font-size: 24px; margin: 2px 0 0; }
  h2 { font-size: 14px; margin: 22px 0 8px; color: #0F766E; }
  .muted { color: #505F76; }
  .small { font-size: 10px; }
  .kpis { display: flex; gap: 10px; }
  .kpi { flex: 1; background: #F1F5F9; border-radius: 10px; padding: 10px 12px; }
  .kpi .v { font-size: 18px; font-weight: 700; margin-top: 2px; }
  .pos { color: #0F766E; }
  .neg { color: #DC2626; }
  p { margin: 6px 0; }
  table { width: 100%; border-collapse: collapse; }
  td { padding: 6px 4px; border-bottom: 1px solid #E2E8F0; vertical-align: middle; }
  td.num { text-align: right; white-space: nowrap; }
  td.bar { width: 30%; }
  td.bar div { height: 8px; border-radius: 4px; }
  footer { margin-top: 28px; color: #8292AA; font-size: 10px; }
</style></head>
<body>
  <header>
    <div class="brand">SPENDLY · MONTHLY REPORT</div>
    <h1>${monthTitle(r.month)}</h1>
    <div class="muted">${
      r.inProgress ? `Month in progress: ${r.days} days so far` : `${r.days} days`
    } · ${r.entryCount} ${r.entryCount === 1 ? 'entry' : 'entries'}</div>
  </header>

  <div class="kpis">
    <div class="kpi"><div class="muted">Income</div><div class="v pos">${money(r.income)}</div></div>
    <div class="kpi"><div class="muted">Spent</div><div class="v">${money(r.spent)}</div></div>
    <div class="kpi"><div class="muted">Net</div><div class="v ${r.net >= 0 ? 'pos' : 'neg'}">${r.net > 0 ? '+' : ''}${money(r.net)}</div>${
      r.savingsRate != null && r.savingsRate > 0 ? `<div class="muted small">${pct(r.savingsRate)} of income kept</div>` : ''
    }</div>
  </div>

  <p>${money(r.dailyAverage)} spent a day on average. ${escapeHtml(changeSentence(r, symbol))}</p>

  ${section('Where the money went', categories ? `<table>${categories}${otherRow}</table>` : '')}
  ${section('Biggest expenses', biggest ? `<table>${biggest}</table>` : '')}
  ${section('Budget', budgetLines.map((l) => `<p>${l}</p>`).join(''))}
  ${section(
    'Savings goals',
    goals
      ? `<p>${r.goals.savedThisMonth >= 0 ? 'Set aside' : 'Taken out'} this month: ${money(Math.abs(r.goals.savedThisMonth))}</p><table>${goals}</table>`
      : '',
  )}

  <footer>Made with Spendly on ${fullDate(now)}. Transfers between your accounts and balance adjustments are not counted as income or spending.</footer>
</body></html>`;
}
