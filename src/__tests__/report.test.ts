import { categoryInfo, DEFAULT_CATEGORIES, type Expense } from '../data';
import type { Goal } from '../goals';
import { buildReport, reportFileName } from '../report';
import { changeSentence, escapeHtml, fullDate, reportHtml } from '../reportHtml';

const e = (id: string, changes: Partial<Expense>): Expense => ({
  id,
  amount: 100,
  category: 'food',
  note: '',
  date: '2026-11-10',
  createdAt: Number(id.replace(/\D/g, '')) || 1,
  accountId: 'cash',
  ...changes,
});

const entries: Expense[] = [
  e('n1', { amount: 30000, kind: 'income', category: 'salary', date: '2026-11-15' }),
  e('n2', { amount: 8000, category: 'bills', note: 'Rent', date: '2026-11-01' }),
  e('n3', { amount: 1200, category: 'food', note: 'Groceries', date: '2026-11-05' }),
  e('n4', { amount: 800, category: 'food', date: '2026-11-20' }),
  e('n5', { amount: 450, category: 'travel', date: '2026-11-21' }),
  e('n6', { amount: 300, category: 'fun', date: '2026-11-22' }),
  e('n7', { amount: 150, category: 'shopping', date: '2026-11-23' }),
  e('n8', { amount: 100, category: 'other', date: '2026-11-24' }),
  e('n9', { amount: 5000, kind: 'transfer', category: 'transfer', date: '2026-11-25', toAccountId: 'bdo' }),
  e('n10', { amount: -50, kind: 'adjustment', category: 'adjustment', date: '2026-11-26' }),
  // October, for the comparison
  e('o1', { amount: 12000, category: 'bills', date: '2026-10-01' }),
];

const goal: Goal = {
  id: 'g',
  name: 'Trip <Japan>',
  emoji: '✈️',
  color: '#2563EB',
  target: 40000,
  deadline: null,
  deposits: [
    { id: 'd1', amount: 5000, date: '2026-10-30', note: '', createdAt: 1 },
    { id: 'd2', amount: 3000, date: '2026-11-30', note: '', createdAt: 2 },
  ],
  createdAt: 1,
};

const november = buildReport({
  entries,
  month: '2026-11',
  monthlyBudget: 10000,
  categoryBudgets: { food: 1500, bills: 9000 },
  goals: [goal],
  today: new Date(2026, 11, 21),
});

describe('buildReport', () => {
  it('counts income and spending but not transfers or adjustments', () => {
    expect([november.income, november.spent, november.net]).toEqual([30000, 11000, 19000]);
    expect(november.savingsRate).toBeCloseTo(19000 / 30000);
    expect(november.entryCount).toBe(10);
  });

  it('compares with the month before and averages over the whole past month', () => {
    expect(november.prevSpent).toBe(12000);
    expect(november.spentChange).toBeCloseTo(-1000 / 12000);
    expect([november.inProgress, november.days, november.dailyAverage]).toEqual([false, 30, 366.67]);
  });

  it('averages over the days so far for the current month', () => {
    const dec = buildReport({
      entries: [e('d1', { amount: 2100, date: '2026-12-03' })],
      month: '2026-12',
      monthlyBudget: null,
      categoryBudgets: {},
      goals: [],
      today: new Date(2026, 11, 21),
    });
    expect([dec.inProgress, dec.days, dec.dailyAverage, dec.spentChange]).toEqual([true, 21, 100, null]);
  });

  it('ranks the top 5 categories and sums the rest', () => {
    expect(november.topCategories.map((r) => [r.id, r.amount])).toEqual([
      ['bills', 8000],
      ['food', 2000],
      ['travel', 450],
      ['fun', 300],
      ['shopping', 150],
    ]);
    expect(november.otherCategories).toBe(100);
    expect(november.topCategories[0].share).toBeCloseTo(8000 / 11000);
  });

  it('lists the biggest expenses and the categories over budget', () => {
    expect(november.biggest.map((x) => x.id)).toEqual(['n2', 'n3', 'n4', 'n5', 'n6']);
    expect(november.budget.overCategories).toEqual([{ id: 'food', spent: 2000, budget: 1500 }]);
  });

  it('reports what went into goals this month', () => {
    expect(november.goals.savedThisMonth).toBe(3000);
    expect(november.goals.list).toEqual([{ goal, saved: 8000, addedThisMonth: 3000 }]);
  });
});

describe('reportHtml', () => {
  const html = reportHtml(november, {
    symbol: '₱',
    categoryInfo: (id) => categoryInfo(id, DEFAULT_CATEGORIES),
    accountName: (id) => (id === 'cash' ? 'Cash & coins' : ''),
    now: new Date(2026, 11, 21),
  });

  it('contains the totals, sections and comparison', () => {
    expect(html).toContain('November 2026');
    expect(html).toContain('₱30,000.00');
    expect(html).toContain('+₱19,000.00');
    expect(html).toContain('63% of income kept');
    expect(html).toContain('8% less than October (₱12,000.00).');
    expect(html).toContain('Food went over its ₱1,500.00 budget by ₱500.00.');
    expect(html).toContain('Made with Spendly on Dec 21, 2026');
  });

  it('escapes names and notes so they cannot break the page', () => {
    expect(html).toContain('Trip &lt;Japan&gt;');
    expect(html).toContain('Cash &amp; coins');
    expect(html).not.toContain('<Japan>');
    expect(escapeHtml(`<img src=x onerror="a('b')">`)).toBe('&lt;img src=x onerror=&quot;a(&#39;b&#39;)&quot;&gt;');
  });

  it('leaves out sections with nothing in them', () => {
    const quiet = buildReport({ entries: [e('x1', { date: '2026-11-02' })], month: '2026-11', monthlyBudget: null, categoryBudgets: {}, goals: [] });
    const page = reportHtml(quiet, { symbol: '₱', categoryInfo: (id) => categoryInfo(id, DEFAULT_CATEGORIES), accountName: () => '' });
    expect(page).not.toContain('<h2>Budget</h2>');
    expect(page).not.toContain('<h2>Savings goals</h2>');
    expect(page).toContain('<h2>Where the money went</h2>');
  });
});

describe('helpers', () => {
  it('describes spending changes', () => {
    expect(changeSentence({ ...november, spentChange: 0.25, prevSpent: 800 }, '₱')).toBe('25% more than October (₱800.00).');
    expect(changeSentence({ ...november, spentChange: 0.001 }, '₱')).toBe('About the same as October (₱12,000.00).');
    expect(changeSentence({ ...november, spentChange: null }, '₱')).toBe('');
  });

  it('formats dates and file names', () => {
    expect(fullDate(new Date(2027, 0, 5))).toBe('Jan 5, 2027');
    expect(reportFileName('2026-12')).toBe('Spendly-report-2026-12.pdf');
  });
});
