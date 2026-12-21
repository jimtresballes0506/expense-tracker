import {
  categoryInfo,
  categoryKindOf,
  fallbackCategory,
  nextCategoryColor,
  type Account,
  type AccountType,
  type CategoryDef,
  type EntryKind,
  type Expense,
} from './data';

/**
 * A row read from a CSV file. Categories and accounts are referenced by name, as written in the file
 * ('' when the file has no such column or the cell is empty).
 */
export type ImportedExpense = Omit<Expense, 'id' | 'createdAt' | 'accountId' | 'toAccountId'> & {
  account: string;
  toAccount: string;
};

const cell = (v: string) => (/[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

export const kindOf = (e: Pick<Expense, 'kind'>): EntryKind => e.kind ?? 'expense';

/** Same entry as an import row, so existing entries and imported rows can be compared. */
export function toImported(e: Expense, accounts: Account[], categories: CategoryDef[]): ImportedExpense {
  const name = (id?: string) => accounts.find((a) => a.id === id)?.name ?? '';
  return {
    kind: kindOf(e),
    date: e.date,
    category: categoryInfo(e.category, categories).label,
    note: e.note,
    amount: e.amount,
    account: name(e.accountId),
    toAccount: e.kind === 'transfer' ? name(e.toAccountId) : '',
  };
}

export function toCsv(expenses: Expense[], accounts: Account[], categories: CategoryDef[], currency: string) {
  const rows = [...expenses]
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt)
    .map((e) => {
      const r = toImported(e, accounts, categories);
      return [r.date, r.kind, cell(r.category), cell(r.note), r.amount.toFixed(2), cell(r.account), cell(r.toAccount)].join(
        ',',
      );
    });
  return [`date,type,category,note,amount_${currency},account,to_account`, ...rows].join('\n') + '\n';
}

/** RFC 4180-style parser: quoted fields, escaped quotes, CRLF/LF. */
function parseRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += ch;
  }
  if (field !== '' || row.length) rows.push([...row, field]);
  return rows.filter((r) => r.some((f) => f.trim() !== ''));
}

const kindFrom = (value: string): EntryKind => {
  const v = value.trim().toLowerCase();
  return v === 'income' || v === 'transfer' || v === 'adjustment' ? v : 'expense';
};

/** Parses a Spendly CSV export. Rows with a bad date or amount, or transfers missing an account, are counted as invalid. */
export function parseCsv(text: string): { expenses: ImportedExpense[]; invalid: number } {
  const rows = parseRows(text.replace(/^\uFEFF/, ''));
  const header = rows[0]?.map((h) => h.trim().toLowerCase()) ?? [];
  const col = (name: string) => header.findIndex((h) => h === name || h.startsWith(`${name}_`));
  const iDate = col('date');
  const iType = col('type');
  const iCat = col('category');
  const iNote = col('note');
  const iAmount = col('amount');
  const iAccount = header.indexOf('account');
  const iToAccount = header.indexOf('to_account');
  if (iDate < 0 || iAmount < 0) throw new Error('This file is missing a "date" or "amount" column.');

  const get = (r: string[], i: number) => (i >= 0 ? (r[i] ?? '').trim() : '');
  const expenses: ImportedExpense[] = [];
  let invalid = 0;
  for (const r of rows.slice(1)) {
    const date = get(r, iDate);
    const amount = Number(get(r, iAmount).replace(/[^0-9.-]/g, ''));
    // Files without a "type" column (older Spendly exports) are all expenses.
    const kind = kindFrom(get(r, iType));
    const account = get(r, iAccount);
    const toAccount = kind === 'transfer' ? get(r, iToAccount) : '';
    const badTransfer = kind === 'transfer' && (!account || !toAccount || account.toLowerCase() === toAccount.toLowerCase());
    // Adjustments may be negative (the real balance was lower); everything else must be positive.
    const badAmount = !Number.isFinite(amount) || (kind === 'adjustment' ? amount === 0 : amount <= 0);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || badAmount || badTransfer) {
      invalid++;
      continue;
    }
    expenses.push({
      kind,
      date,
      amount: Math.round(amount * 100) / 100,
      category: get(r, iCat),
      note: get(r, iNote),
      account,
      toAccount,
    });
  }
  return { expenses, invalid };
}

/**
 * Identity used to skip duplicates on import. Category and account names compare case-insensitively;
 * transfers and adjustments have a fixed category, so theirs is ignored.
 */
export const expenseKey = (e: ImportedExpense) => {
  const kind = kindOf(e);
  const category = kind === 'transfer' || kind === 'adjustment' ? '' : e.category.toLowerCase();
  return [kind, e.date, category, e.note, e.amount.toFixed(2), e.account.toLowerCase(), e.toAccount.toLowerCase()].join('|');
};

const newImportId = (now: number, n: number) => `${now.toString(36)}-${n}-${Math.random().toString(36).slice(2, 6)}`;

const guessAccountType = (name: string): AccountType => {
  const n = name.toLowerCase();
  if (/gcash|maya|paymaya|wallet|paypal|grabpay|shopeepay/.test(n)) return 'ewallet';
  if (/\bcash\b/.test(n)) return 'cash';
  return 'bank';
};

/**
 * Works out what an import adds. Rows without an account go to `fallbackAccountId`; account names that don't
 * exist yet become new accounts with a 0 starting balance. Rows without a category go to Other; category
 * names that don't exist yet become new categories. Rows matching an existing entry are skipped.
 */
export function planImport(
  rows: ImportedExpense[],
  existing: Expense[],
  currentAccounts: Account[],
  currentCategories: CategoryDef[],
  fallbackAccountId: string,
) {
  const accounts = [...currentAccounts];
  const newAccounts: string[] = [];
  const categories = [...currentCategories];
  const newCategories: string[] = [];
  const fallbackName = (accounts.find((a) => a.id === fallbackAccountId) ?? accounts[0]).name;
  const now = Date.now();
  const resolve = (name: string): Account => {
    const wanted = name || fallbackName;
    const found = accounts.find((a) => a.name.toLowerCase() === wanted.toLowerCase());
    if (found) return found;
    const created: Account = { id: newImportId(now, accounts.length), name: wanted, type: guessAccountType(wanted), startingBalance: 0, createdAt: now };
    accounts.push(created);
    newAccounts.push(wanted);
    return created;
  };

  const resolveCategory = (kind: EntryKind, name: string): string => {
    if (kind === 'transfer' || kind === 'adjustment' || !name) return fallbackCategory(kind);
    const ck = categoryKindOf(kind);
    const found = categories.find((c) => c.kind === ck && (c.label.toLowerCase() === name.toLowerCase() || c.id === name));
    if (found) return found.id;
    const created: CategoryDef = { id: newImportId(now, 500 + categories.length), kind: ck, label: name, emoji: '🏷️', color: nextCategoryColor(ck, categories) };
    categories.push(created);
    newCategories.push(name);
    return created.id;
  };

  const seen = new Set(existing.map((e) => expenseKey(toImported(e, currentAccounts, currentCategories))));
  const added: Expense[] = [];
  for (const row of rows) {
    const kind = kindOf(row);
    const from = resolve(row.account);
    const to = kind === 'transfer' ? resolve(row.toAccount) : undefined;
    const category = resolveCategory(kind, row.category);
    const key = expenseKey({ ...row, category: categoryInfo(category, categories).label, account: from.name, toAccount: to?.name ?? '' });
    if (seen.has(key)) continue;
    seen.add(key);
    const { account: _account, toAccount: _toAccount, ...fields } = row;
    added.push({
      ...fields,
      category,
      accountId: from.id,
      ...(to ? { toAccountId: to.id } : {}),
      id: newImportId(now, added.length + 1000),
      createdAt: now,
    });
  }
  return { added, accounts, newAccounts, categories, newCategories, duplicates: rows.length - added.length };
}
