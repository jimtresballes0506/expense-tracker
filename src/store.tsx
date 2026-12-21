import Storage from 'expo-sqlite/kv-store';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { serializeBackup, type SpendlyData } from './backup';
import { planImport, type ImportedExpense } from './csv';
import { nextOccurrence, runDueRules, type Frequency } from './recurring';
import {
  accountBalance,
  CURRENCIES,
  defaultAccount,
  migrateAccounts,
  toDateKey,
  type AccountType,
  type Category,
  type CurrencyCode,
  type Expense,
  type ThemePref,
} from './data';

type State = SpendlyData;

const STORAGE_KEY = 'spendly-state-v1';

const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

const initialState: State = {
  expenses: [],
  accounts: [defaultAccount()],
  lastAccountId: null,
  monthlyBudget: null,
  categoryBudgets: {},
  currency: 'PHP',
  theme: 'system',
  recurring: [],
};

const todayKey = () => toDateKey(new Date());

/** Adds any recurring entries that have come due. Returns the same object when nothing is due. */
function applyDueRules(s: State): State {
  const { rules, added } = runDueRules(s.recurring, s.expenses, todayKey());
  return rules === s.recurring && added.length === 0 ? s : { ...s, recurring: rules, expenses: [...added, ...s.expenses] };
}

function loadState(): State {
  try {
    const raw = Storage.getItemSync(STORAGE_KEY);
    if (!raw) return initialState;
    const saved = { ...initialState, ...(JSON.parse(raw) as Partial<State>) };
    return applyDueRules({ ...saved, ...migrateAccounts(saved.expenses, saved.accounts) });
  } catch {
    return initialState;
  }
}

export type AccountInput = { id?: string; name: string; type: AccountType; startingBalance: number };

type Store = State & {
  currencySymbol: string;
  /** Preselected account on the Add screen. */
  defaultAccountId: string;
  /** With `repeat`, also sets up a recurring rule starting from this entry's date. */
  saveExpense: (expense: Omit<Expense, 'id' | 'createdAt'> & { id?: string; repeat?: Frequency }) => void;
  deleteExpense: (id: string) => void;
  /** Changes a rule's amount, note, frequency or paused state. Past entries are kept as they are. */
  updateRecurring: (id: string, changes: { amount?: number; note?: string; frequency?: Frequency; paused?: boolean }) => void;
  /** Stops a rule. Entries it already added are kept. */
  deleteRecurring: (id: string) => void;
  /**
   * Adds entries, skipping any that match an existing one. Rows without an account go to the default
   * account; account names that don't exist yet are created with a 0 starting balance.
   */
  importExpenses: (expenses: ImportedExpense[]) => { added: number; duplicates: number; newAccounts: string[] };
  /** Everything as a full backup file (JSON). */
  exportBackup: () => string;
  /** Replaces all data with a validated backup. */
  restoreBackup: (data: SpendlyData) => void;
  saveAccount: (account: AccountInput) => void;
  /**
   * Records the difference between what Spendly shows and the account's real balance as a balance
   * adjustment dated today. Returns the difference (0 when they already match, so nothing is added).
   */
  adjustBalance: (accountId: string, actualBalance: number) => number;
  /** Refuses to delete the last account or one that has entries. */
  deleteAccount: (id: string) => 'deleted' | 'in-use' | 'last';
  setMonthlyBudget: (amount: number | null) => void;
  setCategoryBudget: (category: Category, amount: number | null) => void;
  setCurrency: (currency: CurrencyCode) => void;
  setTheme: (theme: ThemePref) => void;
};

const StoreContext = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>(loadState);

  useEffect(() => {
    Storage.setItem(STORAGE_KEY, JSON.stringify(state)).catch(() => {});
  }, [state]);

  const defaultAccountId =
    state.lastAccountId && state.accounts.some((a) => a.id === state.lastAccountId) ? state.lastAccountId : state.accounts[0].id;

  // Add entries that came due while the app was in the background (e.g. opened again the next day).
  useEffect(() => {
    const sub = AppState.addEventListener('change', (status) => {
      if (status === 'active') setState(applyDueRules);
    });
    return () => sub.remove();
  }, []);

  const saveExpense = useCallback<Store['saveExpense']>(({ id, repeat, ...fields }) => {
    setState((s) => {
      const lastAccountId = fields.kind === 'transfer' ? s.lastAccountId : (fields.accountId ?? s.lastAccountId);
      const ruleId = repeat ? newId() : undefined;
      let expenses: Expense[];
      if (id) {
        expenses = s.expenses.map((e) => (e.id === id ? { ...e, ...fields, ...(ruleId ? { recurringId: ruleId } : {}) } : e));
      } else {
        const expense: Expense = { ...fields, id: ruleId ? `${ruleId}@${fields.date}` : newId(), createdAt: Date.now(), recurringId: ruleId };
        expenses = [expense, ...s.expenses];
      }
      let recurring = s.recurring;
      if (repeat && ruleId) {
        const { recurringId: _r, date: _d, ...template } = fields;
        const anchorDay = Number(fields.date.slice(8, 10));
        recurring = [
          ...recurring,
          { id: ruleId, template, frequency: repeat, anchorDay, nextDate: nextOccurrence(fields.date, repeat, anchorDay), paused: false, createdAt: Date.now() },
        ];
      }
      // A repeat that starts in the past catches up right away.
      return applyDueRules({ ...s, lastAccountId, expenses, recurring });
    });
  }, []);

  const updateRecurring = useCallback<Store['updateRecurring']>((id, { amount, note, frequency, paused }) => {
    setState((s) =>
      applyDueRules({
        ...s,
        recurring: s.recurring.map((r) => {
          if (r.id !== id) return r;
          const template = { ...r.template, ...(amount != null ? { amount } : {}), ...(note != null ? { note } : {}) };
          let nextDate = r.nextDate;
          // Resuming skips what was missed while paused, so it doesn't add a burst of old entries.
          if (r.paused && paused === false) {
            const today = todayKey();
            while (nextDate < today) nextDate = nextOccurrence(nextDate, frequency ?? r.frequency, r.anchorDay);
          }
          return { ...r, template, frequency: frequency ?? r.frequency, paused: paused ?? r.paused, nextDate };
        }),
      }),
    );
  }, []);

  const deleteRecurring = useCallback((id: string) => {
    setState((s) => ({ ...s, recurring: s.recurring.filter((r) => r.id !== id) }));
  }, []);

  const deleteExpense = useCallback((id: string) => {
    setState((s) => ({ ...s, expenses: s.expenses.filter((e) => e.id !== id) }));
  }, []);

  const saveAccount = useCallback<Store['saveAccount']>(({ id, ...fields }) => {
    setState((s) =>
      id
        ? { ...s, accounts: s.accounts.map((a) => (a.id === id ? { ...a, ...fields } : a)) }
        : { ...s, accounts: [...s.accounts, { ...fields, id: newId(), createdAt: Date.now() }] },
    );
  }, []);

  const adjustBalance = useCallback<Store['adjustBalance']>(
    (accountId, actual) => {
      const account = state.accounts.find((a) => a.id === accountId);
      if (!account) return 0;
      const diff = Math.round((actual - accountBalance(account, state.expenses)) * 100) / 100;
      if (diff === 0) return 0;
      const entry: Expense = {
        id: newId(),
        kind: 'adjustment',
        category: 'adjustment',
        amount: diff,
        note: '',
        date: todayKey(),
        accountId,
        createdAt: Date.now(),
      };
      setState((s) => ({ ...s, expenses: [entry, ...s.expenses] }));
      return diff;
    },
    [state.accounts, state.expenses],
  );

  const deleteAccount = useCallback<Store['deleteAccount']>(
    (id) => {
      if (state.accounts.length <= 1) return 'last';
      if (state.expenses.some((e) => e.accountId === id || e.toAccountId === id)) return 'in-use';
      if (state.recurring.some((r) => r.template.accountId === id || r.template.toAccountId === id)) return 'in-use';
      setState((s) => ({
        ...s,
        accounts: s.accounts.filter((a) => a.id !== id),
        lastAccountId: s.lastAccountId === id ? null : s.lastAccountId,
      }));
      return 'deleted';
    },
    [state.accounts, state.expenses, state.recurring],
  );

  const setMonthlyBudget = useCallback((amount: number | null) => {
    setState((s) => ({ ...s, monthlyBudget: amount }));
  }, []);

  const setCategoryBudget = useCallback((category: Category, amount: number | null) => {
    setState((s) => {
      const categoryBudgets = { ...s.categoryBudgets };
      if (amount == null) delete categoryBudgets[category];
      else categoryBudgets[category] = amount;
      return { ...s, categoryBudgets };
    });
  }, []);

  const exportBackup = useCallback(() => serializeBackup(state), [state]);
  const restoreBackup = useCallback((data: SpendlyData) => {
    setState(applyDueRules({ ...data, ...migrateAccounts(data.expenses, data.accounts) }));
  }, []);

  const importExpenses = useCallback<Store['importExpenses']>(
    (incoming) => {
      const { added, accounts, newAccounts, duplicates } = planImport(incoming, state.expenses, state.accounts, defaultAccountId);
      if (added.length || newAccounts.length) setState((s) => ({ ...s, accounts, expenses: [...added, ...s.expenses] }));
      return { added: added.length, duplicates, newAccounts };
    },
    [state.accounts, state.expenses, defaultAccountId],
  );

  const setCurrency = useCallback((currency: CurrencyCode) => setState((s) => ({ ...s, currency })), []);
  const setTheme = useCallback((theme: ThemePref) => setState((s) => ({ ...s, theme })), []);

  const value = useMemo<Store>(
    () => ({
      ...state,
      currencySymbol: CURRENCIES.find((c) => c.code === state.currency)?.symbol ?? '₱',
      defaultAccountId,
      saveExpense,
      deleteExpense,
      updateRecurring,
      deleteRecurring,
      importExpenses,
      exportBackup,
      restoreBackup,
      saveAccount,
      deleteAccount,
      adjustBalance,
      setMonthlyBudget,
      setCategoryBudget,
      setCurrency,
      setTheme,
    }),
    [
      state,
      defaultAccountId,
      saveExpense,
      deleteExpense,
      updateRecurring,
      deleteRecurring,
      importExpenses,
      exportBackup,
      restoreBackup,
      saveAccount,
      deleteAccount,
      adjustBalance,
      setMonthlyBudget,
      setCategoryBudget,
      setCurrency,
      setTheme,
    ],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const store = useContext(StoreContext);
  if (!store) throw new Error('useStore must be used inside StoreProvider');
  return store;
}
