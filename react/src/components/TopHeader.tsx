import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Eye, EyeOff, Layers, Moon, Sun } from 'lucide-react';
import { Entity, ThemeMode } from '../types/finance';
import { getEntityTone } from '../lib/finance';

interface TopHeaderProps {
  entities: Entity[];
  activeEntityId: number | 'all';
  onSelectEntity: (entityId: number | 'all') => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  privacyMode: boolean;
  onTogglePrivacy: () => void;
}

export function TopHeader({
  entities,
  activeEntityId,
  onSelectEntity,
  theme,
  onToggleTheme,
  privacyMode,
  onTogglePrivacy,
}: TopHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    function handleOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [menuOpen]);

  const activeEntity =
    activeEntityId === 'all' ? null : entities.find((e) => e.id === activeEntityId) ?? null;

  const activeLabel = activeEntity ? activeEntity.name : 'All';
  const activeTone = activeEntity ? getEntityTone(activeEntity.id) : null;
  const visibleEntities = entities.filter((e) => e.is_active || e.id === activeEntityId);

  return (
    <header className="sticky top-0 z-30 h-14 px-4 flex items-center justify-between gap-2 bg-white/88 dark:bg-slate-900/88 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/80">
      <div className="flex items-center gap-3 min-w-0">
        <span className="text-[17px] font-bold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap shrink-0">
          Artha
        </span>

        <div className="relative" ref={dropdownRef}>
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-haspopup="listbox"
            aria-expanded={menuOpen}
            className="min-h-[36px] pl-2.5 pr-2 py-1 rounded-full bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700/80 border border-slate-200/90 dark:border-slate-700/80 flex items-center gap-1.5 text-[13px] font-medium text-slate-800 dark:text-slate-100 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
          >
            {activeTone ? (
              <span className={`w-2 h-2 rounded-full shrink-0 ${activeTone.dot}`} aria-hidden="true" />
            ) : (
              <Layers className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400 shrink-0" />
            )}
            <span className="truncate max-w-[116px] whitespace-nowrap">{activeLabel}</span>
            <ChevronDown
              className={`w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0 transition-transform duration-150 ${
                menuOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          {menuOpen && (
            <div
              role="listbox"
              aria-label="Filter by entity"
              className="absolute left-0 mt-2 w-56 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl shadow-slate-900/10 dark:shadow-black/40 p-1.5 animate-fade-in z-50"
            >
              <button
                type="button"
                role="option"
                aria-selected={activeEntityId === 'all'}
                onClick={() => {
                  onSelectEntity('all');
                  setMenuOpen(false);
                }}
                className={`w-full min-h-[44px] px-3 rounded-xl flex items-center justify-between text-sm transition-colors cursor-pointer ${
                  activeEntityId === 'all'
                    ? 'bg-teal-50 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300 font-semibold'
                    : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/80'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Layers className="w-4 h-4 shrink-0" />
                  <span>All entities</span>
                </span>
                {activeEntityId === 'all' && <Check className="w-4 h-4 shrink-0" />}
              </button>

              <div className="my-1 border-t border-slate-100 dark:border-slate-800" />

              {visibleEntities.map((entity) => {
                const isSelected = activeEntityId === entity.id;
                const tone = getEntityTone(entity.id);
                return (
                  <button
                    key={entity.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      onSelectEntity(entity.id);
                      setMenuOpen(false);
                    }}
                    className={`w-full min-h-[44px] px-3 rounded-xl flex items-center justify-between text-sm transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-teal-50 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300 font-semibold'
                        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/80'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${tone.dot}`} aria-hidden="true" />
                      <span className="truncate">{entity.name}</span>
                      <span className="text-[11px] text-slate-400 dark:text-slate-500 font-normal shrink-0">
                        {entity.type === 'personal' ? 'Personal' : 'Biz'}
                      </span>
                    </span>
                    {isSelected && <Check className="w-4 h-4 shrink-0" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={onTogglePrivacy}
          aria-label={privacyMode ? 'Show balances' : 'Hide balances'}
          title={privacyMode ? 'Show balances' : 'Hide balances'}
          className="w-10 h-10 rounded-full flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
        >
          {privacyMode ? <EyeOff className="w-[18px] h-[18px]" /> : <Eye className="w-[18px] h-[18px]" />}
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
          className="w-10 h-10 rounded-full flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
        >
          {theme === 'dark' ? <Sun className="w-[18px] h-[18px]" /> : <Moon className="w-[18px] h-[18px]" />}
        </button>
      </div>
    </header>
  );
}
