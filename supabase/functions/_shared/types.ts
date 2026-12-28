export type CategoryType =
  | 'count'
  | 'quantity'
  | 'boolean'
  | 'duration'
  | 'money'
  | 'text';

export type CategoryMode = 'increment' | 'daily_value';

export type EventSource = 'muse_audio' | 'manual' | 'other';

export interface IngestEntryInput {
  date: string;
  category_slug: string;
  category_name?: string;
  group?: string;
  type?: CategoryType;
  unit?: string;
  mode?: CategoryMode;
  icon?: string;
  color?: string;
  quantity?: number;
  value_text?: string;
  note?: string;
}

export interface IngestRequest {
  idempotency_key: string;
  source?: EventSource;
  raw_text?: string;
  entries: IngestEntryInput[];
}

export interface NormalizedIngestEntry {
  date: string;
  category_slug: string;
  category_name?: string;
  group?: string;
  type?: CategoryType;
  unit?: string;
  mode?: CategoryMode;
  icon?: string;
  color?: string;
  quantity?: number;
  value_text?: string;
  note?: string;
}

export interface NormalizedIngestRequest {
  idempotency_key: string;
  source: EventSource;
  raw_text: string | null;
  entries: NormalizedIngestEntry[];
}

export interface InsertedEventSummary {
  event_id: string;
  date: string;
  category_slug: string;
  category_name: string;
  mode: CategoryMode;
  type: CategoryType;
  unit: string;
  quantity: number | null;
  value_text: string | null;
}

export interface DailyTotalSummary {
  date: string;
  category_slug: string;
  category_name: string;
  type: CategoryType;
  unit: string;
  mode: CategoryMode;
  total_quantity: number | null;
  text_values: string[];
  events_count: number;
}

export interface IngestResponse {
  ok: boolean;
  duplicate: boolean;
  batch_id: string;
  idempotency_key: string;
  received_at?: string;
  inserted_count: number;
  replaced_count: number;
  created_categories: string[];
  inserted_events: InsertedEventSummary[];
  daily_totals: DailyTotalSummary[];
  message: string;
}

export interface QueryParams {
  from: string;
  to: string;
  category?: string;
  group?: string;
  value_text?: string;
  include_daily: boolean;
}

export interface TextValueBreakdown {
  value_text: string;
  occurrences: number;
  days_with_value: number;
}

export interface QueryTotalItem {
  category_slug: string;
  category_name: string;
  group: string;
  type: CategoryType;
  unit: string;
  mode: CategoryMode;
  total_quantity: number | null;
  days_with_value: number;
  events_count: number;
  avg_per_active_day: number | null;
  value_breakdown: TextValueBreakdown[];
}

export interface QueryDailyItem {
  date: string;
  category_slug: string;
  category_name: string;
  total_quantity: number | null;
  text_values: string[];
  events_count: number;
}

export interface QueryResponse {
  ok: boolean;
  from: string;
  to: string;
  filters: {
    category: string | null;
    group: string | null;
    value_text: string | null;
  };
  totals: QueryTotalItem[];
  daily: QueryDailyItem[];
}

export interface IngestRepository {
  ingestBatch(
    userId: string,
    payload: NormalizedIngestRequest
  ): Promise<IngestResponse>;
  queryTotals(userId: string, params: QueryParams): Promise<QueryResponse>;
}

export interface HandlerRequest {
  method: string;
  headers: Headers | Record<string, string | undefined>;
  url?: string;
  body?: unknown;
}

export interface HandlerResult<T = unknown> {
  status: number;
  body: T;
  headers?: Record<string, string>;
}

export interface HandlerEnv {
  ingestKey: string;
  ownerUserId: string;
}
