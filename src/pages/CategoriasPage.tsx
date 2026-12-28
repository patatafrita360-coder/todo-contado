import { useMemo, useState } from 'react';
import { Archive, ArchiveRestore, GitMerge, Pencil, Plus, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { Category } from '../types/domain';
import { CategoryIcon } from '../components/CategoryIcon';
import { CategoryModal } from '../components/CategoryModal';
import { ConfirmDialog } from '../components/ConfirmDialog';

export function CategoriasPage() {
  const {
    categories,
    events,
    createNewCategory,
    editCategory,
    mergeTwoCategories,
  } = useApp();

  const [showArchived, setShowArchived] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCat, setEditingCat] = useState<Category | null>(null);
  const [archivingCat, setArchivingCat] = useState<Category | null>(null);

  const [mergeOpen, setMergeOpen] = useState(false);
  const [sourceId, setSourceId] = useState('');
  const [targetId, setTargetId] = useState('');
  const [merging, setMerging] = useState(false);
  const [mergeConfirmOpen, setMergeConfirmOpen] = useState(false);

  const eventCountMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const ev of events) {
      if (ev.deleted_at) continue;
      map.set(ev.category_id, (map.get(ev.category_id) ?? 0) + 1);
    }
    return map;
  }, [events]);

  const groups = useMemo(
    () => Array.from(new Set(categories.map((c) => c.group_name))).sort((a, b) => a.localeCompare(b, 'es')),
    [categories]
  );

  const grouped = useMemo(() => {
    const visible = categories.filter((c) => showArchived || !c.archived);
    const map = new Map<string, Category[]>();
    for (const cat of visible) {
      const list = map.get(cat.group_name) ?? [];
      list.push(cat);
      map.set(cat.group_name, list);
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b, 'es'));
  }, [categories, showArchived]);

  const sourceCat = categories.find((c) => c.id === sourceId) ?? null;
  const targetCat = categories.find((c) => c.id === targetId) ?? null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Categorías</h1>
          <p className="text-sm text-slate-500">
            Crea, edita, archiva o fusiona categorías duplicadas (ej. las creadas automáticamente por Muse).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setSourceId('');
              setTargetId('');
              setMergeOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <GitMerge className="h-4 w-4" />
            <span>Fusionar</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingCat(null);
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" />
            <span>Nueva</span>
          </button>
        </div>
      </div>

      <div className="flex items-center justify-between">
        <p className="text-xs text-slate-500">
          {categories.filter((c) => !c.archived).length} activas ·{' '}
          {categories.filter((c) => c.archived).length} archivadas
        </p>
        <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 cursor-pointer">
          <input
            type="checkbox"
            checked={showArchived}
            onChange={(e) => setShowArchived(e.target.checked)}
            className="rounded border-slate-300 text-indigo-600"
          />
          Mostrar archivadas
        </label>
      </div>

      <div className="space-y-6">
        {grouped.map(([groupName, items]) => (
          <section key={groupName} className="space-y-2.5">
            <h2 className="text-sm font-bold text-slate-700 uppercase tracking-wide">
              {groupName} ({items.length})
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {items.map((cat) => (
                <div
                  key={cat.id}
                  className={`rounded-2xl border p-4 flex items-center justify-between gap-3 ${
                    cat.archived
                      ? 'bg-slate-100/70 border-slate-200 opacity-75'
                      : 'bg-white border-slate-200 shadow-xs'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                      style={{ backgroundColor: `${cat.color}18` }}
                    >
                      <CategoryIcon name={cat.icon} className="h-5 w-5" color={cat.color} />
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 truncate flex items-center gap-1.5">
                        {cat.name}
                        {cat.archived && (
                          <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] text-slate-600">
                            Archivada
                          </span>
                        )}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        <code className="text-slate-600">{cat.slug}</code> · {cat.unit} ·{' '}
                        {cat.mode === 'daily_value' ? 'diario' : 'suma'}
                      </p>
                      <p className="text-[10px] text-slate-400">
                        {eventCountMap.get(cat.id) ?? 0} registros
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingCat(cat);
                        setModalOpen(true);
                      }}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                      title="Editar"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    {cat.archived ? (
                      <button
                        type="button"
                        onClick={() => void editCategory(cat.id, { archived: false })}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-emerald-50 hover:text-emerald-600"
                        title="Restaurar"
                      >
                        <ArchiveRestore className="h-4 w-4" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setArchivingCat(cat)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-amber-50 hover:text-amber-600"
                        title="Archivar"
                      >
                        <Archive className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>

      {/* Modal crear / editar categoría */}
      <CategoryModal
        open={modalOpen}
        initialCategory={editingCat}
        existingGroups={groups}
        onClose={() => setModalOpen(false)}
        onSave={async (input) => {
          if (editingCat) {
            await editCategory(editingCat.id, {
              name: input.name,
              group_name: input.group_name,
              icon: input.icon,
              color: input.color,
              type: input.type,
              unit: input.unit,
              mode: input.mode,
            });
          } else {
            await createNewCategory(input);
          }
        }}
      />

      {/* Confirmar archivado */}
      <ConfirmDialog
        open={Boolean(archivingCat)}
        title="Archivar categoría"
        message={`¿Seguro que quieres archivar «${archivingCat?.name ?? ''}»? No se borrarán sus datos históricos y podrás restaurarla cuando quieras.`}
        confirmLabel="Archivar"
        danger={false}
        onCancel={() => setArchivingCat(null)}
        onConfirm={async () => {
          if (!archivingCat) return;
          const target = archivingCat;
          setArchivingCat(null);
          await editCategory(target.id, { archived: true });
        }}
      />

      {/* Modal fusionar categorías */}
      {mergeOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <GitMerge className="h-5 w-5 text-indigo-600" />
                <h2 className="text-lg font-semibold text-slate-900">Fusionar categorías</h2>
              </div>
              <button
                type="button"
                onClick={() => setMergeOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Todos los registros de la categoría origen pasarán a la categoría destino y el origen se archivará automáticamente.
            </p>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Origen (duplicada que se archivará)
                </label>
                <select
                  value={sourceId}
                  onChange={(e) => setSourceId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"
                >
                  <option value="">Selecciona categoría origen...</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.slug}) — {eventCountMap.get(c.id) ?? 0} reg.
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Destino (la que se conserva)
                </label>
                <select
                  value={targetId}
                  onChange={(e) => setTargetId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"
                >
                  <option value="">Selecciona categoría destino...</option>
                  {categories
                    .filter((c) => c.id !== sourceId)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.slug}) — {eventCountMap.get(c.id) ?? 0} reg.
                      </option>
                    ))}
                </select>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setMergeOpen(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={!sourceId || !targetId || sourceId === targetId}
                onClick={() => setMergeConfirmOpen(true)}
                className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-40"
              >
                Continuar
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={mergeConfirmOpen}
        title="Confirmar fusión"
        message={`Se moverán ${eventCountMap.get(sourceId) ?? 0} registros desde «${sourceCat?.name ?? ''}» hacia «${targetCat?.name ?? ''}» y se archivará «${sourceCat?.name ?? ''}».`}
        confirmLabel="Fusionar ahora"
        loading={merging}
        danger={false}
        onCancel={() => setMergeConfirmOpen(false)}
        onConfirm={async () => {
          setMerging(true);
          try {
            await mergeTwoCategories(sourceId, targetId);
            setMergeConfirmOpen(false);
            setMergeOpen(false);
          } finally {
            setMerging(false);
          }
        }}
      />
    </div>
  );
}
