import { categoriesFor, CATEGORY_INFO, isIncome, type AnyCategory, type EntryKind, type Expense } from './data';

export type ImportedExpense = Omit<Expense, 'id' | 'createdAt'>;

const cell = (v: string) => (/[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

export function toCsv(expenses: Expense[], currency: string) {
  const rows = [...expenses]
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt)
    .map((e) =>
      [e.date, isIncome(e) ? 'income' : 'expense', CATEGORY_INFO[e.category].label, cell(e.note), e.amount.toFixed(2)].join(','),
    );
  return [`date,type,category,note,amount_${currency}`, ...rows].join('\n') + '\n';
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

const categoryFrom = (kind: EntryKind, value: string): AnyCategory => {
  const v = value.trim().toLowerCase();
  return (
    categoriesFor(kind).find((c) => c === v || CATEGORY_INFO[c].label.toLowerCase() === v) ??
    (kind === 'income' ? 'other_income' : 'other')
  );
};

/** Parses a Spendly CSV export. Rows with a bad date or amount are counted as invalid. */
export function parseCsv(text: string): { expenses: ImportedExpense[]; invalid: number } {
  const rows = parseRows(text.replace(/^﻿/, ''));
  const header = rows[0]?.map((h) => h.trim().toLowerCase()) ?? [];
  const col = (name: string) => header.findIndex((h) => h === name || h.startsWith(`${name}_`));
  const iDate = col('date');
  const iType = col('type');
  const iCat = col('category');
  const iNote = col('note');
  const iAmount = col('amount');
  if (iDate < 0 || iAmount < 0) throw new Error('This file is missing a "date" or "amount" column.');

  const expenses: ImportedExpense[] = [];
  let invalid = 0;
  for (const r of rows.slice(1)) {
    const date = (r[iDate] ?? '').trim();
    const amount = Number((r[iAmount] ?? '').replace(/[^0-9.-]/g, ''));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(amount) || amount <= 0) {
      invalid++;
      continue;
    }
    // Files without a "type" column (older Spendly exports) are all expenses.
    const kind: EntryKind = iType >= 0 && (r[iType] ?? '').trim().toLowerCase() === 'income' ? 'income' : 'expense';
    expenses.push({
      kind,
      date,
      amount: Math.round(amount * 100) / 100,
      category: categoryFrom(kind, iCat >= 0 ? (r[iCat] ?? '') : ''),
      note: iNote >= 0 ? (r[iNote] ?? '').trim() : '',
    });
  }
  return { expenses, invalid };
}

export const expenseKey = (e: ImportedExpense) =>
  `${isIncome(e) ? 'income' : 'expense'}|${e.date}|${e.category}|${e.note}|${e.amount.toFixed(2)}`;
