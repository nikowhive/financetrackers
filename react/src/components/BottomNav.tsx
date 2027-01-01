import { Home, List, Plus, Settings, Wallet } from 'lucide-react';
import { TabKey } from '../types/finance';

interface BottomNavProps {
  activeTab: TabKey;
  onSelectTab: (tab: TabKey) => void;
  onOpenAdd: () => void;
}

export function BottomNav({ activeTab, onSelectTab, onOpenAdd }: BottomNavProps) {
  const navItems: { key: TabKey; label: string; icon: typeof Home }[] = [
    { key: 'home', label: 'Home', icon: Home },
    { key: 'history', label: 'History', icon: List },
    { key: 'accounts', label: 'Accounts', icon: Wallet },
    { key: 'settings', label: 'Settings', icon: Settings },
  ];

  const renderTab = (item: { key: TabKey; label: string; icon: typeof Home }) => {
    const Icon = item.icon;
    const isActive = activeTab === item.key;

    return (
      <button
        key={item.key}
        type="button"
        onClick={() => onSelectTab(item.key)}
        aria-current={isActive ? 'page' : undefined}
        className={`flex flex-col items-center justify-center min-h-[56px] gap-1 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-600 ${
          isActive
            ? 'text-teal-700 dark:text-teal-400'
            : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
        }`}
      >
        <Icon className="w-5 h-5" strokeWidth={isActive ? 2.4 : 1.9} />
        <span className={`text-[11px] leading-none whitespace-nowrap ${isActive ? 'font-semibold' : 'font-medium'}`}>
          {item.label}
        </span>
      </button>
    );
  };

  return (
    <nav
      aria-label="Primary navigation"
      className="fixed bottom-0 left-1/2 -translate-x-1/2 z-40 w-full max-w-[430px] bg-white/94 dark:bg-slate-900/94 backdrop-blur-md border-t border-slate-200/80 dark:border-slate-800/80 pb-safe"
    >
      <div className="grid grid-cols-5 items-center h-16 px-1">
        {renderTab(navItems[0])}
        {renderTab(navItems[1])}

        <div className="flex items-center justify-center">
          <button
            type="button"
            onClick={onOpenAdd}
            aria-label="Add transaction"
            className="w-14 h-14 -mt-5 rounded-full bg-teal-700 hover:bg-teal-800 active:scale-95 dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 shadow-lg shadow-teal-900/25 dark:shadow-teal-950/60 ring-4 ring-white dark:ring-slate-900 flex items-center justify-center transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-teal-600"
          >
            <Plus className="w-6 h-6" strokeWidth={2.5} />
          </button>
        </div>

        {renderTab(navItems[2])}
        {renderTab(navItems[3])}
      </div>
    </nav>
  );
}
