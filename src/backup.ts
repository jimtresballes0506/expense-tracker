import {
  ACCOUNT_TYPES,
  CURRENCIES,
  migrateCategories,
  type Account,
  type Category,
  type CategoryDef,
  type CurrencyCode,
  type EntryKind,
  type Expense,
  type ThemePref,
} from './data';
import type { Goal } from './goals';
import { FREQUENCIES, type RecurringRule } from './recurring';

/** Everything Spendly stores. A full backup file contains exactly this. */
export type SpendlyData = {
  expenses: Expense[];
  accounts: Account[];
  /** Account picked last on the Add screen; preselected next time. */
  lastAccountId: string | null;
  /** Overall monthly budget; null = not set */
  monthlyBudget: number | null;
  /** Spending budgets by category id. */
  categoryBudgets: Partial<Record<Category, number>>;
  /** Your expense and income categories (built-in and your own). */
  categories: CategoryDef[];
  currency: CurrencyCode;
  theme: ThemePref;
  recurring: RecurringRule[];
  goals: Goal[];
};

const FORMAT = 'spendly-backup';
/**
 * 2 added custom categories, 3 added savings goals. Older versions of Spendly refuse newer files with
 * "update the app" instead of restoring them without the parts they don't know.
 */
const VERSION = 3;

export function serializeBackup(data: SpendlyData, now = new Date()) {
  return JSON.stringify({ format: FORMAT, version: VERSION, exportedAt: now.toISOString(), data }, null, 1);
}

export type BackupSummary = { exportedAt: string; entries: number; accounts: number; recurring: number; goals: number };

const KINDS: EntryKind[] = ['expense', 'income', 'transfer', 'adjustment'];
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isStr = (v: unknown): v is string => typeof v === 'string';
const isDate = (v: unknown) => isStr(v) && /^\d{4}-\d{2}-\d{2}$/.test(v);

function fail(what: string): never {
  throw new Error(`This backup file is damaged or not from Spendly (${what}).`);
}

function checkEntryFields(e: Record<string, unknown>, where: string, accountIds: Set<string>) {
  if (e.kind !== undefined && !KINDS.includes(e.kind as EntryKind)) fail(`${where}: unknown type`);
  if (!isNum(e.amount)) fail(`${where}: amount`);
  // Category ids are checked against the categories after parsing; unknown ones move to Other.
  if (!isStr(e.category)) fail(`${where}: category`);
  if (!isStr(e.note)) fail(`${where}: note`);
  if (!isStr(e.accountId) || !accountIds.has(e.accountId)) fail(`${where}: account`);
  if (e.kind === 'transfer' && (!isStr(e.toAccountId) || !accountIds.has(e.toAccountId))) fail(`${where}: transfer account`);
}

/** Validates a backup file and returns its data. Throws a readable error if anything is off. */
export function parseBackup(text: string): { data: SpendlyData; summary: BackupSummary } {
  let file: unknown;
  try {
    file = JSON.parse(text);
  } catch {
    fail('not valid JSON');
  }
  if (!isObj(file) || file.format !== FORMAT) fail('missing Spendly header');
  if (!isNum(file.version) || file.version > VERSION) {
    throw new Error('This backup was made by a newer version of Spendly. Update the app, then restore it.');
  }
  const d = file.data;
  if (!isObj(d)) fail('no data');

  if (!Array.isArray(d.accounts) || d.accounts.length === 0) fail('accounts');
  const accountIds = new Set<string>();
  d.accounts.forEach((a, i) => {
    if (!isObj(a) || !isStr(a.id) || !isStr(a.name) || !isNum(a.startingBalance)) fail(`account ${i + 1}`);
    if (!ACCOUNT_TYPES.includes(a.type as Account['type'])) fail(`account ${i + 1}: type`);
    accountIds.add(a.id);
  });

  if (!Array.isArray(d.expenses)) fail('entries');
  d.expenses.forEach((e, i) => {
    if (!isObj(e) || !isStr(e.id) || !isDate(e.date) || !isNum(e.createdAt)) fail(`entry ${i + 1}`);
    checkEntryFields(e, `entry ${i + 1}`, accountIds);
  });

  const recurring = d.recurring ?? [];
  if (!Array.isArray(recurring)) fail('recurring');
  recurring.forEach((r, i) => {
    if (!isObj(r) || !isStr(r.id) || !isObj(r.template) || !isDate(r.nextDate) || !isNum(r.anchorDay)) fail(`recurring ${i + 1}`);
    if (!FREQUENCIES.includes(r.frequency as RecurringRule['frequency'])) fail(`recurring ${i + 1}: frequency`);
    checkEntryFields(r.template, `recurring ${i + 1}`, accountIds);
  });

  // Version 1 backups have no categories: they use the built-in ones.
  let savedCategories: CategoryDef[] | undefined;
  if (d.categories !== undefined) {
    if (!Array.isArray(d.categories)) fail('categories');
    const ids = new Set<string>();
    d.categories.forEach((cat, i) => {
      if (!isObj(cat) || !isStr(cat.id) || !cat.id || ids.has(cat.id) || cat.id === 'transfer' || cat.id === 'adjustment') {
        fail(`category ${i + 1}`);
      }
      if (cat.kind !== 'expense' && cat.kind !== 'income') fail(`category ${i + 1}: type`);
      if (!isStr(cat.label) || !cat.label.trim() || !isStr(cat.emoji) || !isStr(cat.color)) fail(`category ${i + 1}`);
      ids.add(cat.id);
    });
    savedCategories = (d.categories as CategoryDef[]).map(({ id, kind, label, emoji, color }) => ({ id, kind, label, emoji, color }));
  }
  const { categories, entries: expenses } = migrateCategories(d.expenses as Expense[], savedCategories);
  const templates = migrateCategories(
    (recurring as RecurringRule[]).map((r) => r.template),
    categories,
  ).entries;

  // Backups from before goals have none.
  const goals = d.goals ?? [];
  if (!Array.isArray(goals)) fail('goals');
  const goalIds = new Set<string>();
  goals.forEach((g, i) => {
    const where = `goal ${i + 1}`;
    if (!isObj(g) || !isStr(g.id) || !g.id || goalIds.has(g.id) || !isNum(g.createdAt)) fail(where);
    if (!isStr(g.name) || !g.name.trim() || !isStr(g.emoji) || !isStr(g.color)) fail(where);
    if (!isNum(g.target) || g.target <= 0) fail(`${where}: target`);
    if (g.deadline !== null && !isDate(g.deadline)) fail(`${where}: deadline`);
    if (!Array.isArray(g.deposits)) fail(`${where}: deposits`);
    g.deposits.forEach((dep, j) => {
      if (!isObj(dep) || !isStr(dep.id) || !isNum(dep.amount) || !isDate(dep.date) || !isStr(dep.note) || !isNum(dep.createdAt)) {
        fail(`${where}: deposit ${j + 1}`);
      }
    });
    goalIds.add(g.id);
  });

  const budgets = isObj(d.categoryBudgets) ? d.categoryBudgets : {};
  const categoryBudgets: Partial<Record<Category, number>> = {};
  for (const cat of categories) {
    const amount = budgets[cat.id];
    if (cat.kind === 'expense' && isNum(amount) && amount > 0) categoryBudgets[cat.id] = amount;
  }

  const data: SpendlyData = {
    expenses,
    accounts: d.accounts as Account[],
    recurring: (recurring as RecurringRule[]).map((r, i) => ({ ...r, template: templates[i], paused: r.paused === true })),
    lastAccountId: isStr(d.lastAccountId) && accountIds.has(d.lastAccountId) ? d.lastAccountId : null,
    monthlyBudget: isNum(d.monthlyBudget) && d.monthlyBudget > 0 ? d.monthlyBudget : null,
    categoryBudgets,
    categories,
    goals: goals as Goal[],
    currency: CURRENCIES.some((c) => c.code === d.currency) ? (d.currency as CurrencyCode) : 'PHP',
    theme: d.theme === 'light' || d.theme === 'dark' ? d.theme : 'system',
  };
  return {
    data,
    summary: {
      exportedAt: isStr(file.exportedAt) ? file.exportedAt : '',
      entries: data.expenses.length,
      accounts: data.accounts.length,
      recurring: data.recurring.length,
      goals: data.goals.length,
    },
  };
}
