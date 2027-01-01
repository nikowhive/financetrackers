import { useCallback, useEffect, useState } from 'react';
import {
  apiCreateAccount,
  apiCreateCategory,
  apiCreateEntity,
  apiCreateTransaction,
  apiCreateTransfer,
  apiDeleteAccount,
  apiDeleteCategory,
  apiDeleteTransaction,
  apiUpdateAccount,
  apiUpdateEntity,
  fetchAllFinanceData,
} from '../lib/apiClient';
import {
  Account,
  AccountType,
  CategoryType,
  EntityType,
  FinanceState,
  ThemeMode,
  TransferInput,
} from '../types/finance';

const UI_PREFS_KEY = 'artha_ui_prefs_v1';

const EMPTY_STATE: FinanceState = {
  entities: [],
  accounts: [],
  categories: [],
  transactions: [],
  theme: 'light',
  privacyMode: false,
};

function loadUiPrefs(): { theme: ThemeMode; privacyMode: boolean } {
  try {
    const raw = window.localStorage.getItem(UI_PREFS_KEY);
    if (!raw) return { theme: 'light', privacyMode: false };
    const parsed = JSON.parse(raw) as { theme?: string; privacyMode?: boolean };
    return {
      theme: parsed.theme === 'dark' ? 'dark' : 'light',
      privacyMode: Boolean(parsed.privacyMode),
    };
  } catch {
    return { theme: 'light', privacyMode: false };
  }
}

export function useFinanceStore() {
  const [state, setState] = useState<FinanceState>(() => ({
    ...EMPTY_STATE,
    ...loadUiPrefs(),
  }));

  const refresh = useCallback(() => {
    fetchAllFinanceData()
      .then((data) => {
        setState((prev) => ({ ...prev, ...data }));
      })
      .catch((error) => {
        console.error('Failed to load finance data from API', error);
      });
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        UI_PREFS_KEY,
        JSON.stringify({ theme: state.theme, privacyMode: state.privacyMode })
      );
    } catch {
      // Ignore quota errors gracefully
    }
  }, [state.theme, state.privacyMode]);

  useEffect(() => {
    const root = document.documentElement;
    if (state.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [state.theme]);

  const toggleTheme = useCallback(() => {
    setState((prev) => ({
      ...prev,
      theme: prev.theme === 'light' ? 'dark' : 'light',
    }));
  }, []);

  const setTheme = useCallback((theme: ThemeMode) => {
    setState((prev) => ({ ...prev, theme }));
  }, []);

  const togglePrivacy = useCallback(() => {
    setState((prev) => ({ ...prev, privacyMode: !prev.privacyMode }));
  }, []);

  const addTransaction = useCallback(
    (payload: {
      account_id: number;
      entity_id: number;
      category_id: number | null;
      type: 'income' | 'expense';
      amount: number;
      transaction_date: string;
      description: string;
    }) => {
      const description = payload.description.trim() || (payload.type === 'income' ? 'Income' : 'Expense');
      apiCreateTransaction({ ...payload, description })
        .then((tx) => {
          setState((prev) => ({ ...prev, transactions: [tx, ...prev.transactions] }));
        })
        .catch((error) => console.error('Failed to create transaction', error));
    },
    []
  );

  const addTransfer = useCallback((input: TransferInput) => {
    apiCreateTransfer(input)
      .then(({ transfer_out: outTx, transfer_in: inTx }) => {
        setState((prev) => ({ ...prev, transactions: [inTx, outTx, ...prev.transactions] }));
      })
      .catch((error) => console.error('Failed to create transfer', error));
  }, []);

  const deleteTransaction = useCallback((txId: number) => {
    setState((prev) => {
      const target = prev.transactions.find((t) => t.id === txId);
      if (!target) return prev;

      apiDeleteTransaction(txId).catch((error) => console.error('Failed to delete transaction', error));

      if (target.transfer_group_id) {
        return {
          ...prev,
          transactions: prev.transactions.filter(
            (t) => t.transfer_group_id !== target.transfer_group_id
          ),
        };
      }
      return {
        ...prev,
        transactions: prev.transactions.filter((t) => t.id !== txId),
      };
    });
  }, []);

  const addAccount = useCallback(
    (payload: {
      name: string;
      type: AccountType;
      owner_entity_id: number;
      opening_balance: number;
    }) => {
      apiCreateAccount(payload)
        .then((account) => {
          setState((prev) => ({ ...prev, accounts: [...prev.accounts, account] }));
        })
        .catch((error) => console.error('Failed to create account', error));
    },
    []
  );

  const deleteAccount = useCallback((accountId: number) => {
    setState((prev) => {
      const hasTx = prev.transactions.some((t) => t.account_id === accountId);
      if (hasTx) return prev;

      apiDeleteAccount(accountId).catch((error) => console.error('Failed to delete account', error));

      return {
        ...prev,
        accounts: prev.accounts.filter((a) => a.id !== accountId),
      };
    });
  }, []);

  const updateAccountOpeningBalance = useCallback((accountId: number, openingBalance: number) => {
    const rounded = Math.round(openingBalance * 100) / 100;
    apiUpdateAccount(accountId, { opening_balance: rounded } as Partial<Account>).catch((error) =>
      console.error('Failed to update account opening balance', error)
    );
    setState((prev) => ({
      ...prev,
      accounts: prev.accounts.map((a) => (a.id === accountId ? { ...a, opening_balance: rounded } : a)),
    }));
  }, []);

  const addEntity = useCallback((payload: { name: string; type: EntityType }) => {
    apiCreateEntity({ name: payload.name.trim(), type: payload.type })
      .then((entity) => {
        setState((prev) => ({ ...prev, entities: [...prev.entities, entity] }));
      })
      .catch((error) => console.error('Failed to create entity', error));
  }, []);

  const toggleEntityActive = useCallback((entityId: number) => {
    setState((prev) => {
      const target = prev.entities.find((e) => e.id === entityId);
      if (!target) return prev;

      apiUpdateEntity(entityId, { is_active: !target.is_active }).catch((error) =>
        console.error('Failed to update entity', error)
      );

      return {
        ...prev,
        entities: prev.entities.map((e) => (e.id === entityId ? { ...e, is_active: !e.is_active } : e)),
      };
    });
  }, []);

  const addCategory = useCallback(
    (payload: { name: string; type: CategoryType; entity_id: number | null }) => {
      apiCreateCategory({ name: payload.name.trim(), type: payload.type, entity_id: payload.entity_id })
        .then((category) => {
          setState((prev) => ({ ...prev, categories: [...prev.categories, category] }));
        })
        .catch((error) => console.error('Failed to create category', error));
    },
    []
  );

  const deleteCategory = useCallback((categoryId: number) => {
    apiDeleteCategory(categoryId).catch((error) => console.error('Failed to delete category', error));
    setState((prev) => ({
      ...prev,
      categories: prev.categories.filter((c) => c.id !== categoryId),
      transactions: prev.transactions.map((t) =>
        t.category_id === categoryId ? { ...t, category_id: null } : t
      ),
    }));
  }, []);

  const resetDemoData = useCallback(() => {
    refresh();
  }, [refresh]);

  return {
    state,
    toggleTheme,
    setTheme,
    togglePrivacy,
    addTransaction,
    addTransfer,
    deleteTransaction,
    addAccount,
    deleteAccount,
    updateAccountOpeningBalance,
    addEntity,
    toggleEntityActive,
    addCategory,
    deleteCategory,
    resetDemoData,
  };
}
