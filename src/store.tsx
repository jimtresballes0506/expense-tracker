import Storage from 'expo-sqlite/kv-store';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { planImport, type ImportedExpense } from './csv';
import {
  CURRENCIES,
  defaultAccount,
  migrateAccounts,
  type Account,
  type AccountType,
  type Category,
  type CurrencyCode,
  type Expense,
  type ThemePref,
} from './data';

type State = {
  expenses: Expense[];
  accounts: Account[];
  /** Account picked last on the Add screen; preselected next time. */
  lastAccountId: string | null;
  /** Overall monthly budget; null = not set */
  monthlyBudget: number | null;
  categoryBudgets: Partial<Record<Category, number>>;
  currency: CurrencyCode;
  theme: ThemePref;
};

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
};

function loadState(): State {
  try {
    const raw = Storage.getItemSync(STORAGE_KEY);
    if (!raw) return initialState;
    const saved = { ...initialState, ...(JSON.parse(raw) as Partial<State>) };
    return { ...saved, ...migrateAccounts(saved.expenses, saved.accounts) };
  } catch {
    return initialState;
  }
}

export type AccountInput = { id?: string; name: string; type: AccountType; startingBalance: number };

type Store = State & {
  currencySymbol: string;
  /** Preselected account on the Add screen. */
  defaultAccountId: string;
  saveExpense: (expense: Omit<Expense, 'id' | 'createdAt'> & { id?: string }) => void;
  deleteExpense: (id: string) => void;
  /**
   * Adds entries, skipping any that match an existing one. Rows without an account go to the default
   * account; account names that don't exist yet are created with a 0 starting balance.
   */
  importExpenses: (expenses: ImportedExpense[]) => { added: number; duplicates: number; newAccounts: string[] };
  saveAccount: (account: AccountInput) => void;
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

  const saveExpense = useCallback<Store['saveExpense']>(({ id, ...fields }) => {
    setState((s) => {
      const lastAccountId = fields.kind === 'transfer' ? s.lastAccountId : (fields.accountId ?? s.lastAccountId);
      if (id) {
        return { ...s, lastAccountId, expenses: s.expenses.map((e) => (e.id === id ? { ...e, ...fields } : e)) };
      }
      const expense: Expense = { ...fields, id: newId(), createdAt: Date.now() };
      return { ...s, lastAccountId, expenses: [expense, ...s.expenses] };
    });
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

  const deleteAccount = useCallback<Store['deleteAccount']>(
    (id) => {
      if (state.accounts.length <= 1) return 'last';
      if (state.expenses.some((e) => e.accountId === id || e.toAccountId === id)) return 'in-use';
      setState((s) => ({
        ...s,
        accounts: s.accounts.filter((a) => a.id !== id),
        lastAccountId: s.lastAccountId === id ? null : s.lastAccountId,
      }));
      return 'deleted';
    },
    [state.accounts, state.expenses],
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
      importExpenses,
      saveAccount,
      deleteAccount,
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
      importExpenses,
      saveAccount,
      deleteAccount,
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
