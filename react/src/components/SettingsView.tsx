import { useState } from 'react';
import {
  Building2,
  Download,
  Globe,
  Plus,
  RotateCcw,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { Category, CategoryType, Entity, EntityType, FinanceState } from '../types/finance';
import { getEntityTone } from '../lib/finance';

interface SettingsViewProps {
  state: FinanceState;
  onAddEntity: (payload: { name: string; type: EntityType }) => void;
  onToggleEntityActive: (entityId: number) => void;
  onAddCategory: (payload: {
    name: string;
    type: CategoryType;
    entity_id: number | null;
  }) => void;
  onDeleteCategory: (categoryId: number) => void;
  onResetDemoData: () => void;
}

export function SettingsView({
  state,
  onAddEntity,
  onToggleEntityActive,
  onAddCategory,
  onDeleteCategory,
  onResetDemoData,
}: SettingsViewProps) {
  const { entities, categories } = state;

  // Entity creation state
  const [entitySheetOpen, setEntitySheetOpen] = useState(false);
  const [entityName, setEntityName] = useState('');
  const [entityType, setEntityType] = useState<EntityType>('business');
  const [entityError, setEntityError] = useState('');

  // Category filter & creation state
  const [catTypeTab, setCatTypeTab] = useState<CategoryType>('expense');
  const [catScopeFilter, setCatScopeFilter] = useState<'all' | 'global' | number>('all');
  const [catSheetOpen, setCatSheetOpen] = useState(false);
  const [catName, setCatName] = useState('');
  const [catType, setCatType] = useState<CategoryType>('expense');
  const [catEntityId, setCatEntityId] = useState<number | 'global'>('global');
  const [catError, setCatError] = useState('');

  const [confirmReset, setConfirmReset] = useState(false);

  const entityMap = new Map(entities.map((e) => [e.id, e]));

  const visibleCategories: Category[] = categories.filter((c) => {
    if (c.type !== catTypeTab) return false;
    if (catScopeFilter === 'global') return c.entity_id === null;
    if (typeof catScopeFilter === 'number') return c.entity_id === catScopeFilter;
    return true;
  });

  const handleAddEntitySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!entityName.trim()) {
      setEntityError('Enter a name for this entity.');
      return;
    }
    onAddEntity({ name: entityName.trim(), type: entityType });
    setEntityName('');
    setEntityType('business');
    setEntityError('');
    setEntitySheetOpen(false);
  };

  const handleAddCategorySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) {
      setCatError('Enter a category name.');
      return;
    }
    onAddCategory({
      name: catName.trim(),
      type: catType,
      entity_id: catEntityId === 'global' ? null : catEntityId,
    });
    setCatName('');
    setCatError('');
    setCatTypeTab(catType);
    setCatSheetOpen(false);
  };

  const handleExportJson = () => {
    const data = {
      entities: state.entities,
      accounts: state.accounts,
      categories: state.categories,
      transactions: state.transactions,
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `artha-ledger-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="px-4 pt-4 pb-6 space-y-6 animate-view-enter">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
          Settings
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          Manage entities, shared or scoped categories, and local data.
        </p>
      </div>

      {/* Entities Management */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Entities ({entities.length})
          </h2>
          <button
            type="button"
            onClick={() => {
              setEntityName('');
              setEntityType('business');
              setEntityError('');
              setEntitySheetOpen(true);
            }}
            className="min-h-[36px] px-3 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 text-xs font-semibold flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add entity</span>
          </button>
        </div>

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
          {entities.map((entity: Entity) => {
            const tone = getEntityTone(entity.id);
            const Icon = entity.type === 'personal' ? User : Building2;
            return (
              <div
                key={entity.id}
                className="px-4 py-3 flex items-center justify-between gap-3 min-h-[64px]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${tone.bg} ${tone.text}`}
                  >
                    <Icon className="w-[18px] h-[18px]" />
                  </div>
                  <div className="min-w-0">
                    <p
                      className={`text-sm font-semibold truncate ${
                        entity.is_active
                          ? 'text-slate-900 dark:text-white'
                          : 'text-slate-400 dark:text-slate-500 line-through'
                      }`}
                    >
                      {entity.name}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {entity.type === 'personal' ? 'Personal' : 'Business'} · {entity.slug} ·{' '}
                      {entity.currency}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={entity.is_active}
                  aria-label={`Toggle ${entity.name} active state`}
                  onClick={() => onToggleEntityActive(entity.id)}
                  className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 cursor-pointer ${
                    entity.is_active
                      ? 'bg-teal-600 dark:bg-teal-500'
                      : 'bg-slate-300 dark:bg-slate-700'
                  }`}
                >
                  <span
                    className={`block w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${
                      entity.is_active ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Categories Management */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Categories
          </h2>
          <button
            type="button"
            onClick={() => {
              setCatType(catTypeTab);
              setCatName('');
              setCatEntityId(typeof catScopeFilter === 'number' ? catScopeFilter : 'global');
              setCatError('');
              setCatSheetOpen(true);
            }}
            className="min-h-[36px] px-3 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 text-xs font-semibold flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add category</span>
          </button>
        </div>

        {/* Income / Expense segmented toggle */}
        <div className="grid grid-cols-2 p-1 rounded-2xl bg-slate-200/70 dark:bg-slate-800/80">
          {(['expense', 'income'] as const).map((tab) => {
            const active = catTypeTab === tab;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setCatTypeTab(tab)}
                className={`min-h-[40px] rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                  active
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {tab === 'expense' ? 'Expense categories' : 'Income categories'}
              </button>
            );
          })}
        </div>

        {/* Scope filter chips */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          <button
            type="button"
            onClick={() => setCatScopeFilter('all')}
            className={`min-h-[34px] px-3 rounded-full text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer border ${
              catScopeFilter === 'all'
                ? 'bg-teal-700 text-white border-teal-700 dark:bg-teal-500 dark:text-slate-950 dark:border-teal-500'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800'
            }`}
          >
            All
          </button>
          <button
            type="button"
            onClick={() => setCatScopeFilter('global')}
            className={`min-h-[34px] px-3 rounded-full text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer border ${
              catScopeFilter === 'global'
                ? 'bg-teal-700 text-white border-teal-700 dark:bg-teal-500 dark:text-slate-950 dark:border-teal-500'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800'
            }`}
          >
            Global shared
          </button>
          {entities.map((ent) => (
            <button
              key={ent.id}
              type="button"
              onClick={() => setCatScopeFilter(ent.id)}
              className={`min-h-[34px] px-3 rounded-full text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer border ${
                catScopeFilter === ent.id
                  ? 'bg-teal-700 text-white border-teal-700 dark:bg-teal-500 dark:text-slate-950 dark:border-teal-500'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800'
              }`}
            >
              {ent.name}
            </button>
          ))}
        </div>

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
          {visibleCategories.length === 0 ? (
            <p className="px-4 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
              No categories in this filter.
            </p>
          ) : (
            visibleCategories.map((cat) => {
              const scopeEntity = cat.entity_id ? entityMap.get(cat.entity_id) : null;
              return (
                <div
                  key={cat.id}
                  className="px-4 py-3 flex items-center justify-between gap-3 min-h-[54px]"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      {cat.name}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1 mt-0.5">
                      {scopeEntity ? (
                        <span>{scopeEntity.name} only</span>
                      ) : (
                        <>
                          <Globe className="w-3 h-3 shrink-0" />
                          <span>Global shared</span>
                        </>
                      )}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onDeleteCategory(cat.id)}
                    aria-label={`Delete ${cat.name} category`}
                    className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Data Tools */}
      <section className="space-y-2.5">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Data</h2>
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
          <button
            type="button"
            onClick={handleExportJson}
            className="w-full min-h-[54px] px-4 py-3 flex items-center justify-between text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2.5">
              <Download className="w-4 h-4 text-teal-700 dark:text-teal-400" />
              <span>Export ledger JSON</span>
            </span>
            <span className="text-xs text-slate-400">Backup</span>
          </button>

          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="w-full min-h-[54px] px-4 py-3 flex items-center justify-between text-sm font-medium text-rose-700 dark:text-rose-400 hover:bg-rose-50/70 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2.5">
                <RotateCcw className="w-4 h-4" />
                <span>Reset sample NPR data</span>
              </span>
            </button>
          ) : (
            <div className="p-3.5 bg-rose-50/60 dark:bg-rose-950/25 space-y-2.5">
              <p className="text-xs text-rose-800 dark:text-rose-200">
                Restore the original sample entities, accounts, and transactions?
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="min-h-[40px] rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onResetDemoData();
                    setConfirmReset(false);
                  }}
                  className="min-h-[40px] rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
                >
                  Reset data
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Add Entity Bottom Sheet */}
      {entitySheetOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 backdrop-blur-[2px] animate-fade-in"
          onClick={() => setEntitySheetOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Add new entity"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[430px] rounded-t-3xl bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 shadow-2xl animate-sheet-up pb-safe"
          >
            <div className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto my-3" />
            <form onSubmit={handleAddEntitySubmit} className="px-5 pb-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">New entity</h2>
                <button
                  type="button"
                  onClick={() => setEntitySheetOpen(false)}
                  aria-label="Close"
                  className="w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  Entity name
                </label>
                <input
                  type="text"
                  value={entityName}
                  onChange={(e) => {
                    setEntityName(e.target.value);
                    setEntityError('');
                  }}
                  placeholder="e.g. Startup C, Cafe Venture"
                  className="w-full h-12 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>

              <div>
                <span className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  Entity type
                </span>
                <div className="grid grid-cols-2 gap-2.5">
                  {(['business', 'personal'] as const).map((t) => {
                    const active = entityType === t;
                    const Icon = t === 'personal' ? User : Building2;
                    return (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setEntityType(t)}
                        className={`min-h-[48px] rounded-xl border flex items-center justify-center gap-2 text-sm font-semibold cursor-pointer transition-colors ${
                          active
                            ? 'bg-teal-50 border-teal-600 text-teal-800 dark:bg-teal-950/60 dark:border-teal-400 dark:text-teal-300'
                            : 'bg-white border-slate-200 text-slate-600 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-300'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                        <span>{t === 'business' ? 'Business' : 'Personal'}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {entityError && (
                <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{entityError}</p>
              )}

              <button
                type="submit"
                className="w-full min-h-[50px] rounded-2xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 text-sm font-semibold cursor-pointer"
              >
                Create entity
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Add Category Bottom Sheet */}
      {catSheetOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 backdrop-blur-[2px] animate-fade-in"
          onClick={() => setCatSheetOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Add new category"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[430px] rounded-t-3xl bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 shadow-2xl animate-sheet-up pb-safe"
          >
            <div className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto my-3" />
            <form onSubmit={handleAddCategorySubmit} className="px-5 pb-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">New category</h2>
                <button
                  type="button"
                  onClick={() => setCatSheetOpen(false)}
                  aria-label="Close"
                  className="w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div>
                <span className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  Type
                </span>
                <div className="grid grid-cols-2 gap-2.5">
                  {(['expense', 'income'] as const).map((t) => {
                    const active = catType === t;
                    return (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setCatType(t)}
                        className={`min-h-[44px] rounded-xl border text-sm font-semibold cursor-pointer transition-colors ${
                          active
                            ? t === 'income'
                              ? 'bg-emerald-50 border-emerald-600 text-emerald-800 dark:bg-emerald-950/60 dark:border-emerald-400 dark:text-emerald-300'
                              : 'bg-rose-50 border-rose-600 text-rose-800 dark:bg-rose-950/60 dark:border-rose-400 dark:text-rose-300'
                            : 'bg-white border-slate-200 text-slate-600 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {t === 'income' ? 'Income' : 'Expense'}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  Category name
                </label>
                <input
                  type="text"
                  value={catName}
                  onChange={(e) => {
                    setCatName(e.target.value);
                    setCatError('');
                  }}
                  placeholder="e.g. Office Supplies, Freelance"
                  className="w-full h-12 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  Availability
                </label>
                <select
                  value={catEntityId === 'global' ? 'global' : String(catEntityId)}
                  onChange={(e) =>
                    setCatEntityId(e.target.value === 'global' ? 'global' : Number(e.target.value))
                  }
                  className="w-full h-12 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-600"
                >
                  <option value="global">Global shared (all entities)</option>
                  {entities.map((ent) => (
                    <option key={ent.id} value={String(ent.id)}>
                      {ent.name} only
                    </option>
                  ))}
                </select>
              </div>

              {catError && (
                <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{catError}</p>
              )}

              <button
                type="submit"
                className="w-full min-h-[50px] rounded-2xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 text-sm font-semibold cursor-pointer"
              >
                Save category
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
