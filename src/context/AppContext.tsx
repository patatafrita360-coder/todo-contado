import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import type {
  Category,
  CategoryInput,
  DailyCategoryTotal,
  EventRow,
  UndoAction,
} from '../types/domain';
import { getTodayMadrid } from '../lib/date';
import {
  createCategory,
  fetchCategories,
  fetchEvents,
  insertEvent,
  mergeCategories,
  recordDailyValue,
  restoreDeletedEvents,
  seedDefaultCategories,
  softDeleteEvent,
  updateCategory,
  updateEventRow,
  type MergeCategoriesResult,
} from '../lib/repository';
import { computeDailyTotals } from '../lib/stats';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

interface ToastState {
  message: string;
  tone: 'success' | 'error' | 'info';
  canUndo?: boolean;
}

interface AppContextValue {
  isConfigured: boolean;
  session: Session | null;
  user: User | null;
  authLoading: boolean;
  dataLoading: boolean;
  dataError: string | null;
  today: string;
  categories: Category[];
  activeCategories: Category[];
  events: EventRow[];
  dailyTotals: DailyCategoryTotal[];
  lastUndo: UndoAction | null;
  toast: ToastState | null;
  clearToast: () => void;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshData: () => Promise<void>;
  addManualEntry: (params: {
    category: Category;
    entryDate: string;
    quantity: number | null;
    valueText?: string | null;
    note?: string | null;
  }) => Promise<void>;
  editEvent: (
    event: EventRow,
    patch: Partial<Pick<EventRow, 'entry_date' | 'quantity' | 'value_text' | 'note'>>
  ) => Promise<void>;
  deleteEvent: (event: EventRow) => Promise<void>;
  performUndo: () => Promise<void>;
  createNewCategory: (input: CategoryInput) => Promise<Category>;
  editCategory: (
    categoryId: string,
    patch: Partial<Pick<Category, 'name' | 'group_name' | 'icon' | 'color' | 'type' | 'unit' | 'mode' | 'archived'>>
  ) => Promise<Category>;
  mergeTwoCategories: (sourceId: string, targetId: string) => Promise<MergeCategoriesResult>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(isSupabaseConfigured);
  const [dataLoading, setDataLoading] = useState<boolean>(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [events, setEvents] = useState<EventRow[]>([]);
  const [lastUndo, setLastUndo] = useState<UndoAction | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimer = useRef<number | null>(null);
  const today = useMemo(() => getTodayMadrid(), []);

  const showToast = useCallback(
    (message: string, tone: ToastState['tone'] = 'success', canUndo = false) => {
      setToast({ message, tone, canUndo });
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
      toastTimer.current = window.setTimeout(() => {
        setToast(null);
      }, canUndo ? 7000 : 4000);
    },
    []
  );

  const clearToast = useCallback(() => {
    setToast(null);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
  }, []);

  useEffect(() => {
    if (!supabase) {
      setAuthLoading(false);
      return;
    }

    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session ?? null);
      setAuthLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
    });

    return () => {
      listener.subscription.unsubscribe();
    };
  }, []);

  const loadUserData = useCallback(async (userId: string) => {
    setDataLoading(true);
    setDataError(null);
    try {
      let cats = await fetchCategories(userId);
      if (cats.length === 0) {
        await seedDefaultCategories(userId);
        cats = await fetchCategories(userId);
      }
      const evs = await fetchEvents(userId, false);
      setCategories(cats);
      setEvents(evs);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error cargando datos';
      setDataError(msg);
      showToast(msg, 'error');
    } finally {
      setDataLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    if (session?.user?.id) {
      void loadUserData(session.user.id);
    } else {
      setCategories([]);
      setEvents([]);
      setLastUndo(null);
    }
  }, [session?.user?.id, loadUserData]);

  const refreshData = useCallback(async () => {
    if (!session?.user?.id) return;
    await loadUserData(session.user.id);
  }, [session?.user?.id, loadUserData]);

  const signIn = useCallback(async (email: string, password: string) => {
    if (!supabase) throw new Error('Supabase no está configurado.');
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw new Error(error.message);
  }, []);

  const signOut = useCallback(async () => {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut();
    if (error) throw new Error(error.message);
    setCategories([]);
    setEvents([]);
    setLastUndo(null);
  }, []);

  const activeCategories = useMemo(
    () => categories.filter((c) => !c.archived),
    [categories]
  );

  const dailyTotals = useMemo(
    () => computeDailyTotals(events, categories),
    [events, categories]
  );

  const addManualEntry = useCallback(
    async ({
      category,
      entryDate,
      quantity,
      valueText,
      note,
    }: {
      category: Category;
      entryDate: string;
      quantity: number | null;
      valueText?: string | null;
      note?: string | null;
    }) => {
      if (!session?.user?.id) throw new Error('No hay sesión activa.');

      if (category.mode === 'daily_value') {
        const result = await recordDailyValue({
          categoryId: category.id,
          entryDate,
          quantity: category.type === 'text' ? null : quantity,
          valueText: category.type === 'text' ? valueText : null,
          note,
        });

        await loadUserData(session.user.id);
        const label =
          category.type === 'text'
            ? `${category.name}: ${valueText ?? ''}`
            : `${category.name}: ${quantity ?? 0} ${category.unit}`;

        setLastUndo({
          id: result.event_id,
          description: `Deshacer ${label}`,
          createdAt: Date.now(),
          undo: async () => {
            await softDeleteEvent(result.event_id);
            if (result.replaced_event_ids.length > 0) {
              await restoreDeletedEvents(result.replaced_event_ids);
            }
            await loadUserData(session.user.id);
          },
        });
        showToast(`Guardado ${label}`, 'success', true);
      } else {
        const created = await insertEvent({
          userId: session.user.id,
          categoryId: category.id,
          entryDate,
          quantity: category.type === 'text' ? null : quantity,
          valueText: category.type === 'text' ? valueText : null,
          note,
        });

        await loadUserData(session.user.id);
        const sign = (quantity ?? 0) >= 0 ? '+' : '';
        const label =
          category.type === 'text'
            ? `${category.name}: ${valueText ?? ''}`
            : `${sign}${quantity ?? 0} ${category.name}`;

        setLastUndo({
          id: created.id,
          description: `Deshacer ${label}`,
          createdAt: Date.now(),
          undo: async () => {
            await softDeleteEvent(created.id);
            await loadUserData(session.user.id);
          },
        });
        showToast(`Añadido: ${label}`, 'success', true);
      }
    },
    [session?.user?.id, loadUserData, showToast]
  );

  const editEvent = useCallback(
    async (
      event: EventRow,
      patch: Partial<Pick<EventRow, 'entry_date' | 'quantity' | 'value_text' | 'note'>>
    ) => {
      if (!session?.user?.id) throw new Error('No hay sesión activa.');
      const previous = {
        entry_date: event.entry_date,
        quantity: event.quantity,
        value_text: event.value_text,
        note: event.note,
      };
      await updateEventRow(event.id, patch);
      await loadUserData(session.user.id);

      setLastUndo({
        id: `edit-${event.id}-${Date.now()}`,
        description: 'Deshacer edición',
        createdAt: Date.now(),
        undo: async () => {
          await updateEventRow(event.id, previous);
          await loadUserData(session.user.id);
        },
      });
      showToast('Registro actualizado', 'success', true);
    },
    [session?.user?.id, loadUserData, showToast]
  );

  const deleteEvent = useCallback(
    async (event: EventRow) => {
      if (!session?.user?.id) throw new Error('No hay sesión activa.');
      await softDeleteEvent(event.id);
      await loadUserData(session.user.id);

      setLastUndo({
        id: `del-${event.id}-${Date.now()}`,
        description: 'Deshacer borrado',
        createdAt: Date.now(),
        undo: async () => {
          await restoreDeletedEvents([event.id]);
          await loadUserData(session.user.id);
        },
      });
      showToast('Registro borrado', 'info', true);
    },
    [session?.user?.id, loadUserData, showToast]
  );

  const performUndo = useCallback(async () => {
    if (!lastUndo) return;
    const action = lastUndo;
    setLastUndo(null);
    clearToast();
    try {
      await action.undo();
      showToast('Último cambio deshecho', 'info');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'No se pudo deshacer el cambio',
        'error'
      );
    }
  }, [lastUndo, clearToast, showToast]);

  const createNewCategory = useCallback(
    async (input: CategoryInput) => {
      if (!session?.user?.id) throw new Error('No hay sesión activa.');
      const created = await createCategory(session.user.id, input);
      await loadUserData(session.user.id);
      showToast(`Categoría «${created.name}» creada`, 'success');
      return created;
    },
    [session?.user?.id, loadUserData, showToast]
  );

  const editCategory = useCallback(
    async (
      categoryId: string,
      patch: Partial<Pick<Category, 'name' | 'group_name' | 'icon' | 'color' | 'type' | 'unit' | 'mode' | 'archived'>>
    ) => {
      if (!session?.user?.id) throw new Error('No hay sesión activa.');
      const updated = await updateCategory(categoryId, patch);
      await loadUserData(session.user.id);
      showToast(`Categoría «${updated.name}» actualizada`, 'success');
      return updated;
    },
    [session?.user?.id, loadUserData, showToast]
  );

  const mergeTwoCategories = useCallback(
    async (sourceId: string, targetId: string) => {
      if (!session?.user?.id) throw new Error('No hay sesión activa.');
      const res = await mergeCategories(sourceId, targetId);
      await loadUserData(session.user.id);
      showToast(`Categorías fusionadas (${res.moved_events} registros movidos)`, 'success');
      return res;
    },
    [session?.user?.id, loadUserData, showToast]
  );

  const value: AppContextValue = {
    isConfigured: isSupabaseConfigured,
    session,
    user: session?.user ?? null,
    authLoading,
    dataLoading,
    dataError,
    today,
    categories,
    activeCategories,
    events,
    dailyTotals,
    lastUndo,
    toast,
    clearToast,
    signIn,
    signOut,
    refreshData,
    addManualEntry,
    editEvent,
    deleteEvent,
    performUndo,
    createNewCategory,
    editCategory,
    mergeTwoCategories,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp debe usarse dentro de AppProvider');
  return ctx;
}
