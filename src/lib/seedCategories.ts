import type { CategoryInput } from '../types/domain';

export const CATEGORY_GROUPS = [
  'Comida',
  'Alcohol',
  'Transporte',
  'Cuerpo',
  'Deporte',
  'Cultura',
  'Dinero',
  'Ropa',
  'Estudio/trabajo',
  'Otros',
] as const;

export const COLOR_SWATCHES = [
  '#4f46e5',
  '#2563eb',
  '#0284c7',
  '#0d9488',
  '#16a34a',
  '#22c55e',
  '#eab308',
  '#f59e0b',
  '#ea580c',
  '#dc2626',
  '#e11d48',
  '#ec4899',
  '#a855f7',
  '#7c3aed',
  '#64748b',
  '#78350f',
];

export const ICON_OPTIONS = [
  'salad',
  'apple',
  'beef',
  'fish',
  'cookie',
  'coffee',
  'droplets',
  'beer',
  'martini',
  'wine',
  'train-front',
  'bus',
  'car',
  'bike',
  'train-track',
  'plane',
  'footprints',
  'moon',
  'bed-single',
  'shower-head',
  'droplet',
  'circle-dot',
  'scale',
  'activity',
  'dumbbell',
  'trophy',
  'flame',
  'book-open',
  'book-marked',
  'clapperboard',
  'tv',
  'crown',
  'euro',
  'wallet',
  'shirt',
  'graduation-cap',
  'laptop',
  'star',
  'heart',
  'music',
  'pill',
  'smile',
  'circle',
];

export const SEED_CATEGORIES: Array<CategoryInput & { slug: string }> = [
  // Comida (7)
  { slug: 'verdura', name: 'Verdura', group_name: 'Comida', icon: 'salad', color: '#16a34a', type: 'count', unit: 'veces', mode: 'increment' },
  { slug: 'fruta', name: 'Fruta', group_name: 'Comida', icon: 'apple', color: '#ea580c', type: 'count', unit: 'piezas', mode: 'increment' },
  { slug: 'carne', name: 'Carne', group_name: 'Comida', icon: 'beef', color: '#dc2626', type: 'count', unit: 'veces', mode: 'increment' },
  { slug: 'pescado', name: 'Pescado', group_name: 'Comida', icon: 'fish', color: '#0284c7', type: 'count', unit: 'veces', mode: 'increment' },
  { slug: 'dulce', name: 'Dulce', group_name: 'Comida', icon: 'cookie', color: '#d97706', type: 'count', unit: 'veces', mode: 'increment' },
  { slug: 'cafe', name: 'Café', group_name: 'Comida', icon: 'coffee', color: '#78350f', type: 'count', unit: 'tazas', mode: 'increment' },
  { slug: 'agua', name: 'Agua', group_name: 'Comida', icon: 'droplets', color: '#0ea5e9', type: 'quantity', unit: 'vasos', mode: 'increment' },

  // Alcohol (3)
  { slug: 'cerveza', name: 'Cerveza', group_name: 'Alcohol', icon: 'beer', color: '#eab308', type: 'count', unit: 'veces', mode: 'increment' },
  { slug: 'copas', name: 'Copas', group_name: 'Alcohol', icon: 'martini', color: '#a855f7', type: 'count', unit: 'copas', mode: 'increment' },
  { slug: 'vino', name: 'Vino', group_name: 'Alcohol', icon: 'wine', color: '#9f1239', type: 'count', unit: 'copas', mode: 'increment' },

  // Transporte (6)
  { slug: 'metro', name: 'Metro', group_name: 'Transporte', icon: 'train-front', color: '#2563eb', type: 'count', unit: 'veces', mode: 'increment' },
  { slug: 'bus', name: 'Bus', group_name: 'Transporte', icon: 'bus', color: '#0d9488', type: 'count', unit: 'veces', mode: 'increment' },
  { slug: 'coche', name: 'Coche', group_name: 'Transporte', icon: 'car', color: '#475569', type: 'count', unit: 'veces', mode: 'increment' },
  { slug: 'bici', name: 'Bici', group_name: 'Transporte', icon: 'bike', color: '#10b981', type: 'count', unit: 'veces', mode: 'increment' },
  { slug: 'tren', name: 'Tren', group_name: 'Transporte', icon: 'train-track', color: '#4f46e5', type: 'count', unit: 'veces', mode: 'increment' },
  { slug: 'avion', name: 'Avión', group_name: 'Transporte', icon: 'plane', color: '#0369a1', type: 'count', unit: 'vuelos', mode: 'increment' },

  // Cuerpo (7)
  { slug: 'pasos', name: 'Pasos', group_name: 'Cuerpo', icon: 'footprints', color: '#14b8a6', type: 'quantity', unit: 'pasos', mode: 'daily_value' },
  { slug: 'horas-sueno', name: 'Horas de sueño', group_name: 'Cuerpo', icon: 'moon', color: '#6366f1', type: 'duration', unit: 'horas', mode: 'daily_value' },
  { slug: 'siesta', name: 'Siesta', group_name: 'Cuerpo', icon: 'bed-single', color: '#8b5cf6', type: 'count', unit: 'veces', mode: 'increment' },
  { slug: 'ducha', name: 'Ducha', group_name: 'Cuerpo', icon: 'shower-head', color: '#06b6d4', type: 'count', unit: 'veces', mode: 'increment' },
  { slug: 'bano-pis', name: 'Baño (pis)', group_name: 'Cuerpo', icon: 'droplet', color: '#38bdf8', type: 'count', unit: 'veces', mode: 'increment' },
  { slug: 'bano-caca', name: 'Baño (caca)', group_name: 'Cuerpo', icon: 'circle-dot', color: '#92400e', type: 'count', unit: 'veces', mode: 'increment' },
  { slug: 'peso', name: 'Peso', group_name: 'Cuerpo', icon: 'scale', color: '#64748b', type: 'quantity', unit: 'kg', mode: 'daily_value' },

  // Deporte (4)
  { slug: 'correr', name: 'Correr', group_name: 'Deporte', icon: 'activity', color: '#f97316', type: 'quantity', unit: 'km', mode: 'increment' },
  { slug: 'gimnasio', name: 'Gimnasio', group_name: 'Deporte', icon: 'dumbbell', color: '#ef4444', type: 'count', unit: 'sesiones', mode: 'increment' },
  { slug: 'futbol-sala', name: 'Fútbol sala', group_name: 'Deporte', icon: 'trophy', color: '#22c55e', type: 'count', unit: 'partidos', mode: 'increment' },
  { slug: 'padel', name: 'Pádel', group_name: 'Deporte', icon: 'flame', color: '#f59e0b', type: 'count', unit: 'partidos', mode: 'increment' },

  // Cultura (5)
  { slug: 'paginas-leidas', name: 'Páginas leídas', group_name: 'Cultura', icon: 'book-open', color: '#3b82f6', type: 'quantity', unit: 'páginas', mode: 'increment' },
  { slug: 'libros-terminados', name: 'Libros terminados', group_name: 'Cultura', icon: 'book-marked', color: '#1d4ed8', type: 'count', unit: 'libros', mode: 'increment' },
  { slug: 'peliculas', name: 'Películas', group_name: 'Cultura', icon: 'clapperboard', color: '#e11d48', type: 'count', unit: 'películas', mode: 'increment' },
  { slug: 'capitulos-serie', name: 'Capítulos de serie', group_name: 'Cultura', icon: 'tv', color: '#7c3aed', type: 'count', unit: 'capítulos', mode: 'increment' },
  { slug: 'partidas-ajedrez', name: 'Partidas de ajedrez', group_name: 'Cultura', icon: 'crown', color: '#334155', type: 'count', unit: 'partidas', mode: 'increment' },

  // Dinero (2)
  { slug: 'gasto', name: 'Gasto', group_name: 'Dinero', icon: 'euro', color: '#059669', type: 'money', unit: '€', mode: 'increment' },
  { slug: 'gasto-ocio', name: 'Gasto en ocio', group_name: 'Dinero', icon: 'wallet', color: '#10b981', type: 'money', unit: '€', mode: 'increment' },

  // Ropa (1)
  { slug: 'color-ropa', name: 'Color de ropa', group_name: 'Ropa', icon: 'shirt', color: '#ec4899', type: 'text', unit: 'color', mode: 'increment' },

  // Estudio/trabajo (2)
  { slug: 'horas-tfg', name: 'Horas de TFG', group_name: 'Estudio/trabajo', icon: 'graduation-cap', color: '#4338ca', type: 'duration', unit: 'horas', mode: 'increment' },
  { slug: 'horas-estudio', name: 'Horas de estudio', group_name: 'Estudio/trabajo', icon: 'laptop', color: '#0891b2', type: 'duration', unit: 'horas', mode: 'increment' },
];
