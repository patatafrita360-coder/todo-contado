export type CategoryType =
  | 'count'
  | 'quantity'
  | 'boolean'
  | 'duration'
  | 'money'
  | 'text';

export type CategoryMode = 'increment' | 'daily_value';

export type EventSource = 'muse_audio' | 'manual' | 'other';

export interface Category {
  id: string;
  user_id: string;
  slug: string;
  name: string;
  group_name: string;
  icon: string;
  color: string;
  type: CategoryType;
  unit: string;
  mode: CategoryMode;
  archived: boolean;
  created_at: string;
  updated_at: string;
}

export interface CategoryInput {
  slug?: string;
  name: string;
  group_name: string;
  icon: string;
  color: string;
  type: CategoryType;
  unit: string;
  mode: CategoryMode;
}

export interface EventRow {
  id: string;
  user_id: string;
  category_id: string;
  entry_date: string; // YYYY-MM-DD
  quantity: number | null;
  value_text: string | null;
  note: string | null;
  source: EventSource;
  batch_id: string | null;
  raw_text: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface BatchRow {
  id: string;
  user_id: string;
  idempotency_key: string;
  raw_text: string | null;
  source: EventSource;
  received_at: string;
}

export interface DailyCategoryTotal {
  entry_date: string;
  category_id: string;
  category_slug: string;
  category_name: string;
  group_name: string;
  type: CategoryType;
  unit: string;
  mode: CategoryMode;
  color: string;
  icon: string;
  total_quantity: number | null;
  text_values: string[];
  text_summary: string;
  events_count: number;
  has_value: boolean;
}

export interface MonthlyPoint {
  month: number; // 1..12
  label: string;
  total_quantity: number;
  days_with_value: number;
}

export interface TextBreakdownItem {
  value_text: string;
  occurrences: number;
  days_with_value: number;
}

export interface CategoryStats {
  category: Category;
  year: number;
  month: number;
  yearTotal: number;
  monthTotal: number;
  daysWithValueYear: number;
  daysWithValueMonth: number;
  elapsedDaysYear: number;
  elapsedDaysMonth: number;
  percentDaysYear: number;
  percentDaysMonth: number;
  avgPerDayYear: number;
  avgPerActiveDayYear: number;
  avgPerWeekYear: number;
  avgPerMonthYear: number;
  currentStreak: number;
  bestStreak: number;
  bestDay: { date: string; value: number } | null;
  monthlySeries: MonthlyPoint[];
  textBreakdownYear: TextBreakdownItem[];
  textBreakdownMonth: TextBreakdownItem[];
}

export interface PivotTableOptions {
  fromDate: string;
  toDate: string;
  group?: string;
  hideEmptyDays?: boolean;
  hideEmptyCategories?: boolean;
}

export interface PivotTableData {
  dates: string[];
  categories: Category[];
  cells: Record<string, Record<string, { display: string; numeric: number | null; hasValue: boolean }>>;
  columnTotals: Record<string, { totalQuantity: number | null; daysWithValue: number }>;
}

export interface BackupPayload {
  version: 1;
  exported_at: string;
  timezone: 'Europe/Madrid';
  categories: Category[];
  batches: BatchRow[];
  events: EventRow[];
}

export interface UndoAction {
  id: string;
  description: string;
  createdAt: number;
  undo: () => Promise<void>;
}
