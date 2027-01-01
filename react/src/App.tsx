import { useMemo, useState } from 'react';
import { AddTransactionSheet } from './components/AddTransactionSheet';
import { AccountsView } from './components/AccountsView';
import { BottomNav } from './components/BottomNav';
import { HistoryView } from './components/HistoryView';
import { HomeView } from './components/HomeView';
import { SettingsView } from './components/SettingsView';
import { TopHeader } from './components/TopHeader';
import { useFinanceStore } from './hooks/useFinanceStore';
import {
  computeAccountBalances,
  computeEntitySummaries,
  computeSettlementMatrix,
} from './lib/finance';
import { SheetPrefill, TabKey } from './types/finance';

export default function App() {
  const {
    state,
    toggleTheme,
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
  } = useFinanceStore();

  const [activeTab, setActiveTab] = useState<TabKey>('home');
  const [activeEntityId, setActiveEntityId] = useState<number | 'all'>('all');
  const [addSheetOpen, setAddSheetOpen] = useState(false);
  const [sheetPrefill, setSheetPrefill] = useState<SheetPrefill | null>(null);

  const accountSummaries = useMemo(
    () => computeAccountBalances(state.accounts, state.transactions, state.entities),
    [state.accounts, state.transactions, state.entities]
  );

  const settlements = useMemo(
    () => computeSettlementMatrix(state.entities, state.accounts, state.transactions),
    [state.entities, state.accounts, state.transactions]
  );

  const entitySummaries = useMemo(
    () =>
      computeEntitySummaries(
        state.entities,
        state.accounts,
        state.transactions,
        settlements
      ),
    [state.entities, state.accounts, state.transactions, settlements]
  );

  const handleOpenAdd = () => {
    setSheetPrefill(null);
    setAddSheetOpen(true);
  };

  const handleOpenPrefillSheet = (prefill: SheetPrefill) => {
    setSheetPrefill(prefill);
    setAddSheetOpen(true);
  };

  const handleCloseSheet = () => {
    setAddSheetOpen(false);
    setSheetPrefill(null);
  };

  const safeActiveEntityId =
    activeEntityId === 'all' || state.entities.some((e) => e.id === activeEntityId)
      ? activeEntityId
      : 'all';

  return (
    <div className="min-h-dvh bg-slate-200/70 dark:bg-slate-950 transition-colors">
      {/* Centered clean 390px–430px mobile-first app shell */}
      <div className="mx-auto w-full max-w-[430px] min-h-dvh bg-slate-50 dark:bg-slate-950 sm:shadow-[0_0_50px_rgba(15,23,42,0.09)] dark:sm:shadow-[0_0_60px_rgba(0,0,0,0.6)] sm:border-x sm:border-slate-200/80 dark:sm:border-slate-800/80 flex flex-col relative">
        <TopHeader
          entities={state.entities}
          activeEntityId={safeActiveEntityId}
          onSelectEntity={setActiveEntityId}
          theme={state.theme}
          onToggleTheme={toggleTheme}
          privacyMode={state.privacyMode}
          onTogglePrivacy={togglePrivacy}
        />

        <main className="flex-1 pb-24">
          {activeTab === 'home' && (
            <HomeView
              entities={state.entities}
              accounts={state.accounts}
              categories={state.categories}
              transactions={state.transactions}
              accountSummaries={accountSummaries}
              entitySummaries={entitySummaries}
              settlements={settlements}
              activeEntityId={safeActiveEntityId}
              privacyMode={state.privacyMode}
              onSelectEntity={setActiveEntityId}
              onNavigateTab={setActiveTab}
              onOpenPrefillSheet={handleOpenPrefillSheet}
            />
          )}

          {activeTab === 'history' && (
            <HistoryView
              entities={state.entities}
              accounts={state.accounts}
              categories={state.categories}
              transactions={state.transactions}
              activeEntityId={safeActiveEntityId}
              privacyMode={state.privacyMode}
              onDeleteTransaction={deleteTransaction}
            />
          )}

          {activeTab === 'accounts' && (
            <AccountsView
              entities={state.entities}
              accountSummaries={accountSummaries}
              activeEntityId={safeActiveEntityId}
              privacyMode={state.privacyMode}
              onAddAccount={addAccount}
              onDeleteAccount={deleteAccount}
              onUpdateOpeningBalance={updateAccountOpeningBalance}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              state={state}
              onAddEntity={addEntity}
              onToggleEntityActive={toggleEntityActive}
              onAddCategory={addCategory}
              onDeleteCategory={deleteCategory}
              onResetDemoData={() => {
                resetDemoData();
                setActiveEntityId('all');
              }}
            />
          )}
        </main>

        <BottomNav
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          onOpenAdd={handleOpenAdd}
        />

        <AddTransactionSheet
          open={addSheetOpen}
          entities={state.entities}
          accounts={state.accounts}
          categories={state.categories}
          activeEntityId={safeActiveEntityId}
          prefill={sheetPrefill}
          onClose={handleCloseSheet}
          onAddTransaction={addTransaction}
          onAddTransfer={addTransfer}
        />
      </div>
    </div>
  );
}
