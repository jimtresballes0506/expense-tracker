import Storage from 'expo-sqlite/kv-store';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { CURRENCIES, type Category, type CurrencyCode, type Expense, type ThemePref } from './data';

type State = {
  expenses: Expense[];
  /** Overall monthly budget; null = not set */
  monthlyBudget: number | null;
  categoryBudgets: Partial<Record<Category, number>>;
  currency: CurrencyCode;
  theme: ThemePref;
};

const STORAGE_KEY = 'spendly-state-v1';

const initialState: State = {
  expenses: [],
  monthlyBudget: null,
  categoryBudgets: {},
  currency: 'PHP',
  theme: 'system',
};

function loadState(): State {
  try {
    const raw = Storage.getItemSync(STORAGE_KEY);
    return raw ? { ...initialState, ...(JSON.parse(raw) as Partial<State>) } : initialState;
  } catch {
    return initialState;
  }
}

type Store = State & {
  currencySymbol: string;
  saveExpense: (expense: Omit<Expense, 'id' | 'createdAt'> & { id?: string }) => void;
  deleteExpense: (id: string) => void;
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

  const saveExpense = useCallback<Store['saveExpense']>(({ id, ...fields }) => {
    setState((s) => {
      if (id) {
        return { ...s, expenses: s.expenses.map((e) => (e.id === id ? { ...e, ...fields } : e)) };
      }
      const expense: Expense = {
        ...fields,
        id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
        createdAt: Date.now(),
      };
      return { ...s, expenses: [expense, ...s.expenses] };
    });
  }, []);

  const deleteExpense = useCallback((id: string) => {
    setState((s) => ({ ...s, expenses: s.expenses.filter((e) => e.id !== id) }));
  }, []);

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

  const setCurrency = useCallback((currency: CurrencyCode) => setState((s) => ({ ...s, currency })), []);
  const setTheme = useCallback((theme: ThemePref) => setState((s) => ({ ...s, theme })), []);

  const value = useMemo<Store>(
    () => ({
      ...state,
      currencySymbol: CURRENCIES.find((c) => c.code === state.currency)?.symbol ?? '₱',
      saveExpense,
      deleteExpense,
      setMonthlyBudget,
      setCategoryBudget,
      setCurrency,
      setTheme,
    }),
    [state, saveExpense, deleteExpense, setMonthlyBudget, setCategoryBudget, setCurrency, setTheme],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const store = useContext(StoreContext);
  if (!store) throw new Error('useStore must be used inside StoreProvider');
  return store;
}
