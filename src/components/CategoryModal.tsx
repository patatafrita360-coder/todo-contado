import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { Category, CategoryInput, CategoryMode, CategoryType } from '../types/domain';
import { CATEGORY_GROUPS, COLOR_SWATCHES, ICON_OPTIONS } from '../lib/seedCategories';
import { slugifyName } from '../lib/date';
import { CategoryIcon } from './CategoryIcon';

interface CategoryModalProps {
  open: boolean;
  initialCategory?: Category | null;
  initialName?: string;
  existingGroups?: string[];
  onClose: () => void;
  onSave: (input: CategoryInput) => Promise<void>;
}

const TYPE_OPTIONS: Array<{ value: CategoryType; label: string; defaultUnit: string }> = [
  { value: 'count', label: 'Conteo (veces)', defaultUnit: 'veces' },
  { value: 'quantity', label: 'Cantidad (pasos, km, páginas...)', defaultUnit: 'unidades' },
  { value: 'duration', label: 'Duración (horas, min)', defaultUnit: 'horas' },
  { value: 'money', label: 'Dinero (€)', defaultUnit: '€' },
  { value: 'boolean', label: 'Sí / No (0 o 1)', defaultUnit: 'día' },
  { value: 'text', label: 'Texto (ej. color de ropa)', defaultUnit: 'texto' },
];

export function CategoryModal({
  open,
  initialCategory,
  initialName = '',
  existingGroups = [],
  onClose,
  onSave,
}: CategoryModalProps) {
  const [name, setName] = useState('');
  const [groupName, setGroupName] = useState<string>('Comida');
  const [customGroup, setCustomGroup] = useState('');
  const [type, setType] = useState<CategoryType>('count');
  const [unit, setUnit] = useState('veces');
  const [mode, setMode] = useState<CategoryMode>('increment');
  const [color, setColor] = useState('#4f46e5');
  const [icon, setIcon] = useState('circle');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const allGroups = Array.from(new Set([...CATEGORY_GROUPS, ...existingGroups]));

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (initialCategory) {
      setName(initialCategory.name);
      setGroupName(allGroups.includes(initialCategory.group_name) ? initialCategory.group_name : '__custom__');
      setCustomGroup(allGroups.includes(initialCategory.group_name) ? '' : initialCategory.group_name);
      setType(initialCategory.type);
      setUnit(initialCategory.unit);
      setMode(initialCategory.mode);
      setColor(initialCategory.color);
      setIcon(initialCategory.icon);
    } else {
      setName(initialName);
      setGroupName('Otros');
      setCustomGroup('');
      setType('count');
      setUnit('veces');
      setMode('increment');
      setColor('#4f46e5');
      setIcon('star');
    }
  }, [open, initialCategory, initialName]);

  if (!open) return null;

  const finalGroup = groupName === '__custom__' ? customGroup.trim() || 'Otros' : groupName;
  const previewSlug = initialCategory ? initialCategory.slug : slugifyName(name);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError('El nombre es obligatorio.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSave({
        slug: initialCategory?.slug,
        name: name.trim(),
        group_name: finalGroup,
        type,
        unit: unit.trim() || (type === 'text' ? 'texto' : 'veces'),
        mode: type === 'text' ? 'increment' : mode,
        color,
        icon,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error guardando la categoría.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl border border-slate-200 my-auto max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <div
              className="flex h-10 w-10 items-center justify-center rounded-xl text-white shadow-xs"
              style={{ backgroundColor: color }}
            >
              <CategoryIcon name={icon} className="h-5 w-5 text-white" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                {initialCategory ? 'Editar categoría' : 'Nueva categoría'}
              </h2>
              {previewSlug && (
                <p className="text-xs text-slate-500">
                  slug para API: <code className="rounded bg-slate-100 px-1 py-0.5">{previewSlug}</code>
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label="Cerrar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-700">
              {error}
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Nombre</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej. Meditación, Té verde, Estiramientos..."
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              autoFocus
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Grupo</label>
              <select
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                {allGroups.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
                <option value="__custom__">+ Otro grupo nuevo...</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Unidad</label>
              <input
                type="text"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                placeholder="veces, pasos, km, horas..."
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
          </div>

          {groupName === '__custom__' && (
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Nombre del nuevo grupo
              </label>
              <input
                type="text"
                value={customGroup}
                onChange={(e) => setCustomGroup(e.target.value)}
                placeholder="Ej. Salud mental, Hogar, Viajes..."
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Tipo de dato</label>
              <select
                value={type}
                onChange={(e) => {
                  const next = e.target.value as CategoryType;
                  setType(next);
                  const found = TYPE_OPTIONS.find((t) => t.value === next);
                  if (found && !initialCategory) setUnit(found.defaultUnit);
                  if (next === 'text') setMode('increment');
                }}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                {TYPE_OPTIONS.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Modo de registro</label>
              <select
                value={mode}
                disabled={type === 'text'}
                onChange={(e) => setMode(e.target.value as CategoryMode)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:bg-slate-100 disabled:text-slate-500"
              >
                <option value="increment">Incrementar (se suma cada vez)</option>
                <option value="daily_value">Valor diario (reemplaza el día)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Color</label>
            <div className="flex flex-wrap gap-2">
              {COLOR_SWATCHES.map((swatch) => (
                <button
                  key={swatch}
                  type="button"
                  onClick={() => setColor(swatch)}
                  className={`h-7 w-7 rounded-full transition-transform ${
                    color === swatch ? 'scale-115 ring-2 ring-offset-2 ring-slate-900' : 'hover:scale-105'
                  }`}
                  style={{ backgroundColor: swatch }}
                  aria-label={`Color ${swatch}`}
                />
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Icono</label>
            <div className="grid grid-cols-9 sm:grid-cols-11 gap-1.5 max-h-36 overflow-y-auto rounded-xl border border-slate-200 p-2">
              {ICON_OPTIONS.map((ic) => (
                <button
                  key={ic}
                  type="button"
                  onClick={() => setIcon(ic)}
                  className={`flex h-8 w-8 items-center justify-center rounded-lg border transition-colors ${
                    icon === ic
                      ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                      : 'border-transparent hover:bg-slate-100 text-slate-600'
                  }`}
                  title={ic}
                >
                  <CategoryIcon name={ic} className="h-4 w-4" />
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {saving ? 'Guardando...' : initialCategory ? 'Guardar cambios' : 'Crear categoría'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
