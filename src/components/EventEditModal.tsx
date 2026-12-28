import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { Category, EventRow } from '../types/domain';

interface EventEditModalProps {
  event: EventRow | null;
  category: Category | null;
  onClose: () => void;
  onSave: (
    event: EventRow,
    patch: Partial<Pick<EventRow, 'entry_date' | 'quantity' | 'value_text' | 'note'>>
  ) => Promise<void>;
}

export function EventEditModal({ event, category, onClose, onSave }: EventEditModalProps) {
  const [entryDate, setEntryDate] = useState('');
  const [quantity, setQuantity] = useState('');
  const [valueText, setValueText] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!event) return;
    setEntryDate(event.entry_date);
    setQuantity(event.quantity === null ? '' : String(event.quantity));
    setValueText(event.value_text ?? '');
    setNote(event.note ?? '');
    setError(null);
  }, [event]);

  if (!event || !category) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!event || !category) return;
    setError(null);

    if (category.type === 'text') {
      if (!valueText.trim()) {
        setError('Introduce un valor de texto.');
        return;
      }
    } else {
      const parsed = Number(quantity.replace(',', '.'));
      if (!Number.isFinite(parsed)) {
        setError('Introduce una cantidad numérica válida.');
        return;
      }
    }

    setSaving(true);
    try {
      await onSave(event, {
        entry_date: entryDate,
        quantity: category.type === 'text' ? null : Number(quantity.replace(',', '.')),
        value_text: category.type === 'text' ? valueText.trim() : null,
        note: note.trim() || null,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo actualizar el registro.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl border border-slate-200">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Editar registro</h2>
            <p className="text-xs text-slate-500">{category.name}</p>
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
            <label className="block text-sm font-medium text-slate-700 mb-1">Fecha</label>
            <input
              type="date"
              value={entryDate}
              onChange={(e) => setEntryDate(e.target.value)}
              required
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          {category.type === 'text' ? (
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Valor</label>
              <input
                type="text"
                value={valueText}
                onChange={(e) => setValueText(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
          ) : (
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Cantidad ({category.unit})
              </label>
              <input
                type="number"
                step="any"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Nota opcional</label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Añade algún detalle..."
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {saving ? 'Guardando...' : 'Guardar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
