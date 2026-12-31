import { useEffect, useRef, useState } from 'react';
import { Building2, Check, ChevronDown, Layers, User } from 'lucide-react';
import { localDb } from '../db/localDb.ts';
import { useLocalDb } from '../hooks/useLocalDb.ts';

interface EntitySwitcherProps {
  compact?: boolean;
}

export function EntitySwitcher({ compact = false }: EntitySwitcherProps) {
  const db = useLocalDb();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const entities = db.data.entities.filter((e) => !e.is_deleted);
  const activeEntity =
    db.activeEntityId === 'all'
      ? null
      : entities.find((e) => e.id === db.activeEntityId) ?? null;

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const handleSelect = (id: string) => {
    void localDb.setActiveEntity(id);
    setOpen(false);
  };

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={`flex w-full items-center justify-between gap-2 rounded-lg border border-line bg-surface text-left transition-colors hover:border-line-strong ${
          compact ? 'min-h-[40px] px-2.5 py-1.5' : 'min-h-[44px] px-3 py-2'
        }`}
        aria-expanded={open}
        aria-haspopup="listbox"
      >
        <span className="flex min-w-0 items-center gap-2.5">
          <span
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-white"
            style={{
              backgroundColor: activeEntity ? activeEntity.color_accent : '#101828',
            }}
          >
            {activeEntity ? (
              activeEntity.type === 'personal' ? (
                <User className="h-3.5 w-3.5" />
              ) : (
                <Building2 className="h-3.5 w-3.5" />
              )
            ) : (
              <Layers className="h-3.5 w-3.5" />
            )}
          </span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold text-ink">
              {activeEntity ? activeEntity.name : 'All Entities'}
            </span>
            {!compact && (
              <span className="block truncate text-xs text-ink-muted">
                {activeEntity
                  ? `${activeEntity.type === 'business' ? 'Business' : 'Personal'} · ${activeEntity.currency}`
                  : `${entities.length} books combined`}
              </span>
            )}
          </span>
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-ink-muted transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          className="absolute left-0 right-0 top-full z-50 mt-1.5 min-w-[230px] rounded-xl border border-line bg-surface p-1.5 shadow-lg animate-fade-in"
        >
          <button
            type="button"
            role="option"
            aria-selected={db.activeEntityId === 'all'}
            onClick={() => handleSelect('all')}
            className={`flex min-h-[44px] w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition-colors ${
              db.activeEntityId === 'all'
                ? 'bg-accent-soft font-semibold text-accent'
                : 'text-ink hover:bg-surface-subtle'
            }`}
          >
            <span className="flex items-center gap-2.5">
              <span className="flex h-6 w-6 items-center justify-center rounded-md bg-ink text-white">
                <Layers className="h-3.5 w-3.5" />
              </span>
              <span>
                <span className="block leading-tight">All Entities</span>
                <span className="block text-xs font-normal text-ink-muted">
                  Combined totals
                </span>
              </span>
            </span>
            {db.activeEntityId === 'all' && <Check className="h-4 w-4 shrink-0" />}
          </button>

          <div className="my-1.5 border-t border-line" />

          {entities.map((entity) => {
            const isSelected = db.activeEntityId === entity.id;
            return (
              <button
                key={entity.id}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => handleSelect(entity.id)}
                className={`flex min-h-[44px] w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition-colors ${
                  isSelected
                    ? 'bg-accent-soft font-semibold text-accent'
                    : 'text-ink hover:bg-surface-subtle'
                }`}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <span
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-white"
                    style={{ backgroundColor: entity.color_accent }}
                  >
                    {entity.type === 'personal' ? (
                      <User className="h-3.5 w-3.5" />
                    ) : (
                      <Building2 className="h-3.5 w-3.5" />
                    )}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate leading-tight">{entity.name}</span>
                    <span className="block text-xs font-normal text-ink-muted">
                      {entity.type === 'business' ? 'Business' : 'Personal'} · {entity.currency}
                    </span>
                  </span>
                </span>
                {isSelected && <Check className="h-4 w-4 shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
