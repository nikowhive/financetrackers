import { useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  AlertTriangle,
  BookOpenCheck,
  CalendarCheck2,
  FileSpreadsheet,
  LayoutDashboard,
  ListOrdered,
  MoreHorizontal,
  PlusCircle,
  Settings,
  Users,
  X,
} from 'lucide-react';
import { AuthScreen } from './components/AuthScreen.tsx';
import { DashboardScreen } from './components/DashboardScreen.tsx';
import { EntitySwitcher } from './components/EntitySwitcher.tsx';
import { LedgerScreen } from './components/LedgerScreen.tsx';
import { MonthCloseScreen } from './components/MonthCloseScreen.tsx';
import { PayrollScreen } from './components/PayrollScreen.tsx';
import { QuickEntryScreen } from './components/QuickEntryScreen.tsx';
import { ReportsScreen } from './components/ReportsScreen.tsx';
import { SettingsScreen } from './components/SettingsScreen.tsx';
import { SyncIndicatorButton, SyncReviewDrawer } from './components/SyncReviewDrawer.tsx';
import { AuthSyncProvider, useAuthSync } from './context/AuthSyncContext.tsx';
import { useLocalDb } from './hooks/useLocalDb.ts';
import type { AppScreen, QuickEntryPrefill } from './shared/types.ts';

const queryClient = new QueryClient();

const NAV_ITEMS: Array<{ id: AppScreen; label: string; shortLabel: string; icon: typeof PlusCircle }> = [
  { id: 'quick-entry', label: 'Quick Entry', shortLabel: 'Entry', icon: PlusCircle },
  { id: 'dashboard', label: 'Totals', shortLabel: 'Totals', icon: LayoutDashboard },
  { id: 'ledger', label: 'Ledger', shortLabel: 'Ledger', icon: ListOrdered },
  { id: 'payroll', label: 'Payroll', shortLabel: 'Payroll', icon: Users },
  { id: 'month-close', label: 'Month Close', shortLabel: 'Close', icon: CalendarCheck2 },
  { id: 'reports', label: 'Reports', shortLabel: 'Reports', icon: FileSpreadsheet },
  { id: 'settings', label: 'Settings', shortLabel: 'Settings', icon: Settings },
];

const SCREEN_TITLES: Record<AppScreen, string> = {
  'quick-entry': 'Quick Entry',
  dashboard: 'Running Totals',
  ledger: 'Transaction Ledger',
  payroll: 'Payroll',
  'month-close': 'Month-End Close',
  reports: 'Reports & Export',
  settings: 'Settings',
};

function AppShell() {
  const db = useLocalDb();
  const { hasEnteredApp, user, toastMessage } = useAuthSync();

  const [screen, setScreen] = useState<AppScreen>('quick-entry');
  const [syncDrawerOpen, setSyncDrawerOpen] = useState(false);
  const [moreSheetOpen, setMoreSheetOpen] = useState(false);
  const [prefill, setPrefill] = useState<QuickEntryPrefill | null>(null);

  if (!db.ready) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas text-sm text-ink-secondary">
        Opening local ledger...
      </div>
    );
  }

  if (!hasEnteredApp) {
    return <AuthScreen />;
  }

  const rejectedCount = db.outbox.filter((o) => o.status === 'rejected').length;

  const handleOpenPrefill = (data: QuickEntryPrefill) => {
    setPrefill(data);
    setScreen('quick-entry');
  };

  const primaryMobileTabs = NAV_ITEMS.slice(0, 4);
  const secondaryMobileItems = NAV_ITEMS.slice(4);

  return (
    <div className="min-h-screen bg-canvas text-ink lg:flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-[252px] lg:shrink-0 lg:flex-col lg:border-r lg:border-line lg:bg-surface lg:sticky lg:top-0 lg:h-screen">
        <div className="flex items-center gap-2.5 px-5 py-4 border-b border-line">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent text-white">
            <BookOpenCheck className="h-4 w-4" />
          </div>
          <span className="font-display text-base font-bold tracking-tight text-ink whitespace-nowrap">
            FolioBooks
          </span>
        </div>

        <div className="p-3.5 border-b border-line">
          <EntitySwitcher />
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = screen === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setScreen(item.id)}
                className={`flex min-h-[42px] w-full items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-accent-soft text-accent font-semibold'
                    : 'text-ink-secondary hover:bg-canvas hover:text-ink'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-line p-3.5 space-y-2.5">
          <div className="truncate px-1 text-xs text-ink-muted">
            {user ? user.email : 'Local device workspace'}
          </div>
          <SyncIndicatorButton onClick={() => setSyncDrawerOpen(true)} />
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Sticky Top Bar (compact on mobile <=56px) */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-line bg-surface/95 px-4 backdrop-blur-md lg:h-16 lg:px-8">
          {/* Mobile entity switcher */}
          <div className="min-w-0 flex-1 max-w-[230px] lg:hidden">
            <EntitySwitcher compact />
          </div>

          {/* Desktop title */}
          <div className="hidden lg:flex lg:items-center lg:gap-3">
            <h1 className="font-display text-lg font-semibold tracking-tight text-ink whitespace-nowrap">
              {SCREEN_TITLES[screen]}
            </h1>
          </div>

          {/* Right action zone */}
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="lg:hidden">
              <SyncIndicatorButton onClick={() => setSyncDrawerOpen(true)} />
            </div>
            <div className="hidden lg:flex lg:items-center lg:gap-2.5">
              <SyncIndicatorButton onClick={() => setSyncDrawerOpen(true)} />
              {screen !== 'quick-entry' && (
                <button
                  type="button"
                  onClick={() => setScreen('quick-entry')}
                  className="flex min-h-[38px] items-center gap-1.5 rounded-lg bg-accent px-3.5 text-xs font-semibold text-white whitespace-nowrap hover:bg-accent-hover"
                >
                  <PlusCircle className="h-3.5 w-3.5" />
                  New Entry
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Persistent Needs-Review Banner when server rejects ops */}
        {rejectedCount > 0 && (
          <div className="border-b border-outflow/20 bg-outflow-soft px-4 py-2.5 lg:px-8">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-outflow">
              <span className="flex items-center gap-2 font-medium">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                {rejectedCount} queued operation{rejectedCount === 1 ? ' was' : 's were'} rejected by the server and need review.
              </span>
              <button
                type="button"
                onClick={() => setSyncDrawerOpen(true)}
                className="font-semibold underline whitespace-nowrap"
              >
                Review & Resolve
              </button>
            </div>
          </div>
        )}

        {/* Active Screen Viewport */}
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-5 pb-24 lg:px-8 lg:py-6 lg:pb-10">
          {screen === 'quick-entry' && (
            <QuickEntryScreen
              prefill={prefill}
              onClearPrefill={() => setPrefill(null)}
              onNavigate={setScreen}
            />
          )}
          {screen === 'dashboard' && <DashboardScreen onNavigate={setScreen} />}
          {screen === 'ledger' && <LedgerScreen />}
          {screen === 'payroll' && <PayrollScreen />}
          {screen === 'month-close' && <MonthCloseScreen />}
          {screen === 'reports' && <ReportsScreen />}
          {screen === 'settings' && (
            <SettingsScreen onOpenQuickEntryPrefill={handleOpenPrefill} />
          )}
        </main>
      </div>

      {/* Mobile Fixed Bottom Tab Bar (64px) */}
      <nav
        aria-label="Primary mobile navigation"
        className="fixed bottom-0 left-0 right-0 z-40 grid h-16 grid-cols-5 items-center border-t border-line bg-surface/95 pb-safe backdrop-blur-md lg:hidden"
      >
        {primaryMobileTabs.map((item) => {
          const Icon = item.icon;
          const active = screen === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setScreen(item.id)}
              className={`flex h-full flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
                active ? 'text-accent' : 'text-ink-muted'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span>{item.shortLabel}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setMoreSheetOpen(true)}
          className={`flex h-full flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
            secondaryMobileItems.some((s) => s.id === screen) ? 'text-accent' : 'text-ink-muted'
          }`}
        >
          <MoreHorizontal className="h-5 w-5" />
          <span>More</span>
        </button>
      </nav>

      {/* Mobile "More" Bottom Sheet */}
      {moreSheetOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-black/40 backdrop-blur-[2px] lg:hidden"
          onClick={() => setMoreSheetOpen(false)}
        >
          <div
            className="w-full rounded-t-3xl bg-surface p-5 pb-8 shadow-2xl animate-sheet-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-line-strong" />
            <div className="mb-3 flex items-center justify-between">
              <span className="text-sm font-semibold text-ink">More Views</span>
              <button
                type="button"
                onClick={() => setMoreSheetOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-ink-muted hover:bg-surface-subtle"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-1.5">
              {secondaryMobileItems.map((item) => {
                const Icon = item.icon;
                const active = screen === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setScreen(item.id);
                      setMoreSheetOpen(false);
                    }}
                    className={`flex min-h-[48px] w-full items-center gap-3 rounded-xl px-4 text-sm font-medium ${
                      active ? 'bg-accent-soft text-accent' : 'bg-canvas text-ink'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Sync & Conflict Review Drawer */}
      <SyncReviewDrawer
        open={syncDrawerOpen}
        onClose={() => setSyncDrawerOpen(false)}
        onNavigate={setScreen}
      />

      {/* Quiet Toast Feedback */}
      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-20 left-1/2 z-50 -translate-x-1/2 rounded-lg bg-ink px-4 py-2.5 text-xs font-medium text-white shadow-lg animate-fade-in lg:bottom-6"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthSyncProvider>
        <AppShell />
      </AuthSyncProvider>
    </QueryClientProvider>
  );
}
