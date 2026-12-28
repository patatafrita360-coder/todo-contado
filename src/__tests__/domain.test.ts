import { describe, expect, it } from 'vitest';
import type { Category, EventRow } from '../types/domain';
import {
  addDays,
  getMonthMatrix,
  getTodayMadrid,
  slugifyName,
} from '../lib/date';
import { SEED_CATEGORIES } from '../lib/seedCategories';
import {
  buildPivotTable,
  computeCategoryStats,
  computeDailyTotals,
  exportPivotToCsv,
} from '../lib/stats';

function makeCategory(overrides: Partial<Category> & Pick<Category, 'id' | 'slug' | 'name'>): Category {
  return {
    user_id: 'u1',
    group_name: 'General',
    icon: 'circle',
    color: '#4f46e5',
    type: 'count',
    unit: 'veces',
    mode: 'increment',
    archived: false,
    created_at: '2027-01-01T00:00:00Z',
    updated_at: '2027-01-01T00:00:00Z',
    ...overrides,
  };
}

function makeEvent(
  overrides: Partial<EventRow> & Pick<EventRow, 'id' | 'category_id' | 'entry_date'>
): EventRow {
  return {
    user_id: 'u1',
    quantity: 1,
    value_text: null,
    note: null,
    source: 'manual',
    batch_id: null,
    raw_text: null,
    created_at: '2027-01-01T10:00:00Z',
    updated_at: '2027-01-01T10:00:00Z',
    deleted_at: null,
    ...overrides,
  };
}

describe('Dominio — categorías semilla, fechas, totales, estadísticas y CSV', () => {
  it('incluye todas las 37 categorías semilla agrupadas del enunciado', () => {
    expect(SEED_CATEGORIES).toHaveLength(37);
    const groups = new Set(SEED_CATEGORIES.map((c) => c.group_name));
    expect(Array.from(groups).sort()).toEqual([
      'Alcohol',
      'Comida',
      'Cuerpo',
      'Cultura',
      'Deporte',
      'Dinero',
      'Estudio/trabajo',
      'Ropa',
      'Transporte',
    ]);

    const pasos = SEED_CATEGORIES.find((c) => c.slug === 'pasos');
    expect(pasos?.mode).toBe('daily_value');
    const sueno = SEED_CATEGORIES.find((c) => c.slug === 'horas-sueno');
    expect(sueno?.mode).toBe('daily_value');
    const peso = SEED_CATEGORIES.find((c) => c.slug === 'peso');
    expect(peso?.mode).toBe('daily_value');
    const ropa = SEED_CATEGORIES.find((c) => c.slug === 'color-ropa');
    expect(ropa?.type).toBe('text');
  });

  it('respeta la zona horaria Europe/Madrid en el cambio de día', () => {
    // 2027-01-01 23:30 UTC es 2027-01-02 00:30 en Europe/Madrid (CET, UTC+1)
    expect(getTodayMadrid(new Date('2027-01-01T23:30:00Z'))).toBe('2027-01-02');
    // 2027-07-01 22:30 UTC es 2027-07-02 00:30 en Europe/Madrid (CEST, UTC+2)
    expect(getTodayMadrid(new Date('2027-07-01T22:30:00Z'))).toBe('2027-07-02');
    expect(addDays('2027-01-01', -1)).toBe('2026-12-31');
    expect(slugifyName('Baño (pis) y café')).toBe('bano-pis-y-cafe');
  });

  it('calcula correctamente la matriz mensual Lun-Dom', () => {
    // Enero 2027 empieza en viernes (índice 4 en Lun=0..Dom=6)
    const matrix = getMonthMatrix(2027, 1);
    expect(matrix[0]).toEqual([null, null, null, null, '2027-01-01', '2027-01-02', '2027-01-03']);
    const flat = matrix.flat().filter(Boolean);
    expect(flat).toHaveLength(31);
    expect(flat[flat.length - 1]).toBe('2027-01-31');
  });

  it('soporta añadir y restar manualmente y deshacer (soft delete)', () => {
    const beer = makeCategory({ id: 'c-beer', slug: 'cerveza', name: 'Cerveza', group_name: 'Alcohol' });
    const events: EventRow[] = [
      makeEvent({ id: 'e1', category_id: beer.id, entry_date: '2027-01-02', quantity: 1 }),
      makeEvent({ id: 'e2', category_id: beer.id, entry_date: '2027-01-02', quantity: 5 }),
      makeEvent({ id: 'e3', category_id: beer.id, entry_date: '2027-01-02', quantity: -1 }),
    ];

    const totals = computeDailyTotals(events, [beer]);
    expect(totals[0].total_quantity).toBe(5);
    expect(totals[0].has_value).toBe(true);

    // Simular "Deshacer" borrando suavemente la última entrada (-1)
    const afterUndo = events.map((e) =>
      e.id === 'e3' ? { ...e, deleted_at: '2027-01-02T12:00:00Z' } : e
    );
    expect(computeDailyTotals(afterUndo, [beer])[0].total_quantity).toBe(6);
  });

  it('calcula estadísticas completas: totales, días con valor, rachas, mejor día y desglose de texto', () => {
    const verdura = makeCategory({ id: 'c-ver', slug: 'verdura', name: 'Verdura', group_name: 'Comida' });
    const ropa = makeCategory({ id: 'c-ropa', slug: 'color-ropa', name: 'Color de ropa', group_name: 'Ropa', type: 'text', unit: 'color' });

    const events: EventRow[] = [
      makeEvent({ id: 'v1', category_id: verdura.id, entry_date: '2027-01-01', quantity: 1 }),
      makeEvent({ id: 'v2', category_id: verdura.id, entry_date: '2027-01-02', quantity: 2 }),
      makeEvent({ id: 'v3', category_id: verdura.id, entry_date: '2027-01-03', quantity: 1 }),
      makeEvent({ id: 'v4', category_id: verdura.id, entry_date: '2027-01-05', quantity: 3 }),
      makeEvent({ id: 'r1', category_id: ropa.id, entry_date: '2027-01-01', quantity: null, value_text: 'Rojo' }),
      makeEvent({ id: 'r2', category_id: ropa.id, entry_date: '2027-01-03', quantity: null, value_text: 'rojo' }),
      makeEvent({ id: 'r3', category_id: ropa.id, entry_date: '2027-01-04', quantity: null, value_text: 'azul' }),
    ];

    const daily = computeDailyTotals(events, [verdura, ropa]);
    const stats = computeCategoryStats(verdura, daily, events, 2027, 1, '2027-01-05');

    expect(stats.yearTotal).toBe(7);
    expect(stats.monthTotal).toBe(7);
    expect(stats.daysWithValueYear).toBe(4);
    expect(stats.percentDaysYear).toBe(80); // 4 de 5 días
    expect(stats.bestStreak).toBe(3); // 1, 2, 3
    expect(stats.currentStreak).toBe(1); // día 5
    expect(stats.bestDay).toEqual({ date: '2027-01-05', value: 3 });
    expect(stats.monthlySeries[0].total_quantity).toBe(7);

    const ropaStats = computeCategoryStats(ropa, daily, events, 2027, 1, '2027-01-05');
    expect(ropaStats.daysWithValueYear).toBe(3);
    expect(ropaStats.textBreakdownYear).toEqual([
      { value_text: 'rojo', occurrences: 2, days_with_value: 2 },
      { value_text: 'azul', occurrences: 1, days_with_value: 1 },
    ]);
  });

  it('construye la tabla pivote filtrada y exporta CSV con BOM, escaping y filas resumen', () => {
    const metro = makeCategory({ id: 'c-metro', slug: 'metro', name: 'Metro', group_name: 'Transporte' });
    const ropa = makeCategory({ id: 'c-ropa', slug: 'color-ropa', name: 'Color de ropa', group_name: 'Ropa', type: 'text', unit: 'color' });
    const beer = makeCategory({ id: 'c-beer', slug: 'cerveza', name: 'Cerveza', group_name: 'Alcohol' });

    const events: EventRow[] = [
      makeEvent({ id: 'e1', category_id: metro.id, entry_date: '2027-01-02', quantity: 2 }),
      makeEvent({ id: 'e2', category_id: ropa.id, entry_date: '2027-01-02', quantity: null, value_text: 'rojo' }),
      makeEvent({ id: 'e3', category_id: ropa.id, entry_date: '2027-01-02', quantity: null, value_text: 'negro' }),
      makeEvent({ id: 'e4', category_id: beer.id, entry_date: '2027-01-03', quantity: 3 }),
    ];

    const daily = computeDailyTotals(events, [metro, ropa, beer]);
    const pivot = buildPivotTable(daily, [metro, ropa, beer], {
      fromDate: '2027-01-01',
      toDate: '2027-01-03',
      hideEmptyDays: true,
    });

    expect(pivot.dates).toEqual(['2027-01-03', '2027-01-02']);
    expect(pivot.columnTotals['c-metro']).toEqual({ totalQuantity: 2, daysWithValue: 1 });
    expect(pivot.columnTotals['c-beer']).toEqual({ totalQuantity: 3, daysWithValue: 1 });

    const csv = exportPivotToCsv(pivot);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('fecha,Cerveza (veces),Color de ropa (color),Metro (veces)');
    // Valor con coma escapado correctamente entre comillas RFC-4180
    expect(csv).toContain('"negro, rojo"');
    expect(csv).toContain('TOTAL,3,1 días,2');
    expect(csv).toContain('DIAS_CON_VALOR,1,1,1');

    // Filtro por grupo
    const transportOnly = buildPivotTable(daily, [metro, ropa, beer], {
      fromDate: '2027-01-01',
      toDate: '2027-01-03',
      group: 'Transporte',
      hideEmptyDays: true,
    });
    expect(transportOnly.categories.map((c) => c.slug)).toEqual(['metro']);
    expect(transportOnly.dates).toEqual(['2027-01-02']);
  });
});
