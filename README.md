# Todo Contado

Aplicación web personal (PWA instalable en iPhone y Android) para contar y analizar absolutamente todo lo que hagas durante el año, pensada para usarse todo **2027** sin mantener servidores propios.

Su entrada principal es una **API HTTPS segura e idempotente** para que **Muse** (tu asistente personal) pueda insertar lotes desde tus audios diarios y responder preguntas sobre tus totales. Además, incluye una interfaz completa en español como respaldo manual y para visualizar, filtrar y exportar todos tus datos.

---

## Arquitectura y por qué este stack

- **Frontend:** React 19 + Vite + TypeScript + Tailwind CSS v4 + `vite-plugin-pwa` + Recharts + Lucide Icons.
  - Rápido, responsive (barra inferior en móvil, barra lateral en escritorio), instalable como app en iOS/Android y desplegable gratis en Vercel, Netlify o Cloudflare Pages.
- **Backend y Base de Datos:** Supabase (plan gratuito).
  - **PostgreSQL** con modelo flexible (`categories`, `events`, `batches`), vistas analíticas y RPCs transaccionales.
  - **Auth** para un único usuario privado + **Row Level Security (RLS)** activado en todas las tablas.
  - **Edge Functions** (`ingest` y `query`) protegidas con la cabecera secreta `x-ingest-key` que vive únicamente en el servidor.

> **Seguridad:** Ninguna clave secreta (`INGEST_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`) existe en este repositorio ni en el frontend.

---

## Estructura del proyecto

```text
contarAPP/
├── public/
│   ├── _redirects
│   ├── favicon.svg
│   └── icons/                     # Iconos PNG reales para PWA e iOS
├── src/
│   ├── components/                # Layout, modales, iconos, confirmaciones
│   ├── context/AppContext.tsx     # Sesión, estado global y sistema Deshacer
│   ├── lib/                       # Fechas Europe/Madrid, semilla, stats, Supabase
│   ├── pages/                     # Login + las 7 pantallas (Hoy, Añadir, Calendario, Estadísticas, Tabla, Categorías, Ajustes)
│   └── __tests__/                 # Pruebas automatizadas (Vitest)
├── supabase/
│   ├── config.toml
│   ├── migrations/
│   │   └── 20261228000001_init_todo_contado.sql
│   └── functions/
│       ├── _shared/               # Validación y handlers puros (testeados con Vitest)
│       ├── ingest/index.ts        # Edge Function POST /functions/v1/ingest
│       └── query/index.ts         # Edge Function GET/POST /functions/v1/query
├── .env.example
├── vercel.json
└── README.md
```

---

## Guía paso a paso (pensada aunque no hayas usado Supabase)

### Paso 1 — Crear el proyecto en Supabase

1. Ve a [https://supabase.com](https://supabase.com) y crea una cuenta gratuita.
2. Pulsa **New project**.
3. Elige un nombre (por ejemplo, `todo-contado`), una contraseña de base de datos fuerte (guárdala en tu gestor de contraseñas) y una región cercana (por ejemplo, **West EU (Ireland)** o **Central EU (Frankfurt)**).
4. Espera ~2 minutos a que termine de crearse.

### Paso 2 — Ejecutar el SQL de migración

1. En el menú lateral izquierdo de Supabase, entra en **SQL Editor**.
2. Pulsa **New query**.
3. Abre el archivo `supabase/migrations/20261228000001_init_todo_contado.sql`, copia todo su contenido y pégalo en el editor.
4. Pulsa **Run** (esquina inferior derecha). Debe mostrar **Success. No rows returned**.

Esto crea:
- Las tablas `categories`, `batches` y `events` con índices y `updated_at` automático.
- **Row Level Security (RLS)** en las tres tablas para que solo tu usuario pueda leer y escribir.
- Las vistas `v_daily_category_totals`, `v_monthly_category_totals`, `v_yearly_category_totals` y `v_category_text_counts` (todas con `security_invoker = true`).
- Las funciones RPC `seed_default_categories`, `ingest_batch`, `query_totals`, `record_daily_value_event` y `merge_categories`.

### Paso 3 — Crear tu único usuario y desactivar registros públicos

1. En Supabase, ve a **Authentication → Sign In / Providers → Email** y asegúrate de que **Allow new users to sign up** esté **DESACTIVADO** (Save).
2. Ve a **Authentication → Users → Add user → Create new user**.
3. Introduce tu correo y una contraseña segura, y marca **Auto Confirm User**.
4. Una vez creado, **copia su `User UID`** (es un UUID del estilo `a1b2c3d4-...`). Lo necesitarás como `OWNER_USER_ID`.

### Paso 4 — Copiar la URL y la Anon Key (públicas)

1. Ve a **Project Settings → API** (o **Connect**).
2. Copia:
   - **Project URL** (ej. `https://abcdefghijklm.supabase.co`).
   - **anon / public key** (empieza por `eyJ...` o `sb_publishable_...`).
3. **NUNCA** copies ni expongas la `service_role` key en el frontend.

### Paso 5 — Generar una clave secreta para Muse y desplegar las Edge Functions

Abre una terminal dentro de esta carpeta (`contarAPP`). No necesitas instalar Supabase globalmente, puedes usar `npx`.

1. **Genera una clave aleatoria segura** para `INGEST_API_KEY`:
   - En PowerShell (Windows):
     ```powershell
     node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
     ```
   - Guárdala en tu gestor de contraseñas: **esa es la clave que le darás a Muse**.

2. **Inicia sesión y enlaza tu proyecto de Supabase** (el `<PROJECT_REF>` es la parte de la URL entre `https://` y `.supabase.co`):
   ```bash
   npx supabase login
   npx supabase link --project-ref <PROJECT_REF>
   ```

3. **Guarda los secretos en el servidor de Supabase**:
   ```bash
   npx supabase secrets set INGEST_API_KEY="<TU_CLAVE_GENERADA>"
   npx supabase secrets set OWNER_USER_ID="<TU_USER_UID_DE_AUTH>"
   ```

4. **Despliega las dos Edge Functions** (con `--no-verify-jwt`, porque autentican mediante `x-ingest-key`):
   ```bash
   npx supabase functions deploy ingest --no-verify-jwt
   npx supabase functions deploy query --no-verify-jwt
   ```

### Paso 6 — Configurar el frontend y probarlo en local

1. Copia `.env.example` a `.env`:
   ```bash
   cp .env.example .env
   ```
   (En PowerShell: `Copy-Item .env.example .env`)
2. Edita `.env` y rellena:
   ```env
   VITE_SUPABASE_URL=https://<PROJECT_REF>.supabase.co
   VITE_SUPABASE_ANON_KEY=<TU_ANON_KEY_PUBLICA>
   ```
3. Instala dependencias y arranca en modo desarrollo:
   ```bash
   npm install
   npm run dev
   ```
4. Entra en la URL local que muestre Vite (normalmente `http://localhost:5173`) e inicia sesión con tu correo y contraseña.
5. **La primera vez que entres**, la app creará automáticamente las **37 categorías semilla** en tus 9 grupos.

### Paso 7 — Desplegar la web gratis (Vercel o Netlify)

#### Opción A: Vercel (recomendada)
1. Sube este proyecto a un repositorio privado de GitHub (`.env` está en `.gitignore`, no se subirá).
2. Entra en [https://vercel.com](https://vercel.com) → **Add New → Project** → importa el repo.
3. En **Environment Variables**, añade:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
4. Pulsa **Deploy**. El archivo `vercel.json` ya incluye las reglas SPA.

#### Opción B: Netlify
1. Importa el repo en [https://netlify.com](https://netlify.com).
2. Build command: `npm run build` · Publish directory: `dist`.
3. Añade `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` en **Environment variables**.
4. Despliega (`public/_redirects` ya incluye la regla SPA).

#### Opción C: GitHub Pages (gratis, usando subruta)
1. Compila con `VITE_BASE_PATH` apuntando al nombre del repositorio:
   - En PowerShell:
     ```powershell
     $env:VITE_BASE_PATH='/todo-contado/'; npm run build
     Copy-Item dist/index.html dist/404.html
     ```
2. Publica la carpeta `dist/` en la rama `gh-pages` y activa GitHub Pages desde **Settings → Pages → Branch: `gh-pages` / `(root)`**.
   (La app usa `HashRouter` y rutas relativas para funcionar sin errores 404 en subrutas y como PWA.)

> En **Supabase → Authentication → URL Configuration**, añade la URL final de tu web desplegada en **Site URL** y **Redirect URLs**.

### Paso 8 — Instalar la PWA en el móvil

- **iPhone (Safari):** abre tu URL desplegada → botón **Compartir** → **Añadir a pantalla de inicio**.
- **Android (Chrome):** abre tu URL desplegada → menú `⋮` → **Instalar aplicación** / **Añadir a pantalla de inicio**.

---

## Documentación de la API para Muse

Ambas funciones están protegidas por la cabecera:
```
x-ingest-key: <TU_INGEST_API_KEY>
```

URLs base (reemplaza `<PROJECT_REF>` por el tuyo):
- **Ingesta:** `https://<PROJECT_REF>.supabase.co/functions/v1/ingest`
- **Consulta:** `https://<PROJECT_REF>.supabase.co/functions/v1/query`

### 1. `POST /ingest` — Insertar un lote desde audio

- Crea automáticamente cualquier categoría nueva que no exista.
- Si `idempotency_key` ya fue procesado antes, devuelve `200 OK` con `duplicate: true` y **no duplica nada**.
- Si alguna entrada es inválida (fecha irreal como `2027-02-30`, cantidad no numérica, `text` sin `value_text`, etc.), devuelve `400 Bad Request` y **no inserta medio lote**.
- Si una categoría tiene `mode: "daily_value"` (como `pasos`, `horas-sueno` o `peso`), reemplaza el valor de ese día (borrado suave del anterior).
- Devuelve `daily_totals` con el total resultante de cada día/categoría afectada para que Muse pueda confirmártelo.

**Ejemplo `curl` (Bash / macOS / Linux):**

```bash
curl -X POST "https://<PROJECT_REF>.supabase.co/functions/v1/ingest" \
  -H "Content-Type: application/json" \
  -H "x-ingest-key: <TU_INGEST_API_KEY>" \
  -d '{
    "idempotency_key": "audio-2027-01-03-001",
    "source": "muse_audio",
    "raw_text": "Ayer cogí el metro dos veces, anduve 10000 pasos y vestí de rojo",
    "entries": [
      {
        "date": "2027-01-02",
        "category_slug": "metro",
        "category_name": "Metro",
        "group": "Transporte",
        "type": "count",
        "unit": "veces",
        "mode": "increment",
        "quantity": 2
      },
      {
        "date": "2027-01-02",
        "category_slug": "pasos",
        "category_name": "Pasos",
        "group": "Cuerpo",
        "type": "quantity",
        "unit": "pasos",
        "mode": "daily_value",
        "quantity": 10000
      },
      {
        "date": "2027-01-02",
        "category_slug": "color-ropa",
        "category_name": "Color de ropa",
        "group": "Ropa",
        "type": "text",
        "value_text": "rojo"
      }
    ]
  }'
```

**Ejemplo PowerShell (Windows):**

```powershell
$headers = @{
  "Content-Type" = "application/json"
  "x-ingest-key" = "<TU_INGEST_API_KEY>"
}
$body = @{
  idempotency_key = "audio-2027-01-03-001"
  source = "muse_audio"
  raw_text = "Ayer cogí el metro dos veces, anduve 10000 pasos y vestí de rojo"
  entries = @(
    @{ date = "2027-01-02"; category_slug = "metro"; category_name = "Metro"; group = "Transporte"; type = "count"; unit = "veces"; mode = "increment"; quantity = 2 },
    @{ date = "2027-01-02"; category_slug = "pasos"; category_name = "Pasos"; group = "Cuerpo"; type = "quantity"; unit = "pasos"; mode = "daily_value"; quantity = 10000 },
    @{ date = "2027-01-02"; category_slug = "color-ropa"; category_name = "Color de ropa"; group = "Ropa"; type = "text"; value_text = "rojo" }
  )
} | ConvertTo-Json -Depth 5

Invoke-RestMethod -Method Post -Uri "https://<PROJECT_REF>.supabase.co/functions/v1/ingest" -Headers $headers -Body $body
```

**Respuesta típica (`201 Created`):**

```json
{
  "ok": true,
  "duplicate": false,
  "batch_id": "f4c9...",
  "idempotency_key": "audio-2027-01-03-001",
  "inserted_count": 3,
  "replaced_count": 0,
  "created_categories": [],
  "inserted_events": [...],
  "daily_totals": [
    { "date": "2027-01-02", "category_slug": "color-ropa", "category_name": "Color de ropa", "type": "text", "unit": "color", "mode": "increment", "total_quantity": null, "text_values": ["rojo"], "events_count": 1 },
    { "date": "2027-01-02", "category_slug": "metro", "category_name": "Metro", "type": "count", "unit": "veces", "mode": "increment", "total_quantity": 2, "text_values": [], "events_count": 1 },
    { "date": "2027-01-02", "category_slug": "pasos", "category_name": "Pasos", "type": "quantity", "unit": "pasos", "mode": "daily_value", "total_quantity": 10000, "text_values": [], "events_count": 1 }
  ],
  "message": "Se han registrado 3 entradas correctamente."
}
```

### 2. `GET` / `POST /query` — Consultar totales

Parámetros admitidos (por query string en `GET` o JSON en `POST`):
- `from`: fecha inicio `YYYY-MM-DD` (por defecto: 1 de enero del año actual en `Europe/Madrid`).
- `to`: fecha fin `YYYY-MM-DD` (por defecto: hoy en `Europe/Madrid`).
- `category`: slug opcional (ej. `cerveza`, `verdura`, `color-ropa`).
- `group`: grupo opcional (ej. `Alcohol`, `Comida`).
- `value_text`: filtro exacto para categorías de texto (ej. `rojo`).
- `include_daily`: `true` / `false` para devolver el desglose día a día.

**Ejemplo `curl` (¿cuántas cervezas llevo este año?):**

```bash
curl "https://<PROJECT_REF>.supabase.co/functions/v1/query?category=cerveza&from=2027-01-01&to=2027-12-31" \
  -H "x-ingest-key: <TU_INGEST_API_KEY>"
```

**Ejemplo `curl` (¿cuántos días vestí de rojo?):**

```bash
curl -X POST "https://<PROJECT_REF>.supabase.co/functions/v1/query" \
  -H "Content-Type: application/json" \
  -H "x-ingest-key: <TU_INGEST_API_KEY>" \
  -d '{
    "category": "color-ropa",
    "from": "2027-01-01",
    "to": "2027-12-31",
    "value_text": "rojo",
    "include_daily": true
  }'
```

---

## Pruebas y compilación

```bash
# Ejecutar todas las pruebas automatizadas (API, idempotencia, daily_value, rollback, estadísticas, pivote/CSV)
npm test

# Comprobar TypeScript y generar build de producción + Service Worker PWA
npm run build
```

---

## Nota sobre el plan gratuito de Supabase

En el plan gratuito, Supabase puede pausar un proyecto si pasa **7 días seguidos sin ninguna petición**. Como vas a enviar audios a Muse prácticamente a diario (o entrar a la app), el proyecto se mantendrá activo todo el año sin coste. Además, desde **Ajustes** puedes exportar en cualquier momento copias completas en **JSON** y **CSV**.
