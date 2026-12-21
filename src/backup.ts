import {
  ACCOUNT_TYPES,
  CATEGORIES,
  CATEGORY_INFO,
  CURRENCIES,
  type Account,
  type Category,
  type CurrencyCode,
  type EntryKind,
  type Expense,
  type ThemePref,
} from './data';
import { FREQUENCIES, type RecurringRule } from './recurring';

/** Everything Spendly stores. A full backup file contains exactly this. */
export type SpendlyData = {
  expenses: Expense[];
  accounts: Account[];
  /** Account picked last on the Add screen; preselected next time. */
  lastAccountId: string | null;
  /** Overall monthly budget; null = not set */
  monthlyBudget: number | null;
  categoryBudgets: Partial<Record<Category, number>>;
  currency: CurrencyCode;
  theme: ThemePref;
  recurring: RecurringRule[];
};

const FORMAT = 'spendly-backup';
const VERSION = 1;

export function serializeBackup(data: SpendlyData, now = new Date()) {
  return JSON.stringify({ format: FORMAT, version: VERSION, exportedAt: now.toISOString(), data }, null, 1);
}

export type BackupSummary = { exportedAt: string; entries: number; accounts: number; recurring: number };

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
  if (!isStr(e.category) || !(e.category in CATEGORY_INFO)) fail(`${where}: category`);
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

  const budgets = isObj(d.categoryBudgets) ? d.categoryBudgets : {};
  const categoryBudgets: Partial<Record<Category, number>> = {};
  for (const cat of CATEGORIES) if (isNum(budgets[cat]) && budgets[cat] > 0) categoryBudgets[cat] = budgets[cat];

  const data: SpendlyData = {
    expenses: d.expenses as Expense[],
    accounts: d.accounts as Account[],
    recurring: (recurring as RecurringRule[]).map((r) => ({ ...r, paused: r.paused === true })),
    lastAccountId: isStr(d.lastAccountId) && accountIds.has(d.lastAccountId) ? d.lastAccountId : null,
    monthlyBudget: isNum(d.monthlyBudget) && d.monthlyBudget > 0 ? d.monthlyBudget : null,
    categoryBudgets,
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
    },
  };
}
