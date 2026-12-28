Quiero que construyas una aplicación web completa y funcional llamada provisionalmente «Todo Contado». No quiero una maqueta ni una demo: quiero el proyecto terminado, probado y con instrucciones claras para desplegarlo y usarlo durante todo 2027.

## Objetivo

Voy a contar absolutamente todo lo que haga durante el año para poder saber al final, por ejemplo:

- Cuántos días comí verdura.
- Cuántas veces fui al baño.
- Cuántas veces cogí el metro.
- Cuántos pasos anduve.
- Cuántas cervezas y copas me tomé.
- Cuántas páginas leí.
- Cuántas veces vestí de rojo.
- Y cualquier otra cosa que se me ocurra sobre la marcha.

La forma principal de introducir datos NO será pulsar botones de +1. Yo le mandaré un audio a Muse, mi asistente personal, contándole mi día, por ejemplo: «Ayer cogí el metro dos veces, anduve 10.000 pasos y vestí de rojo». Muse interpretará el audio y enviará los datos a la aplicación mediante una API. Por tanto, la aplicación necesita una API segura y sencilla para que un agente externo pueda insertar lotes de datos.

Como respaldo, también quiero poder añadir, restar, editar y borrar datos manualmente desde el móvil o el ordenador.

## Requisitos generales

- Aplicación web responsive, usable en móvil y ordenador.
- PWA instalable en iPhone y Android.
- Datos sincronizados en la nube entre móvil y ordenador; nada de guardar los datos solo en localStorage.
- Uso personal, un solo usuario, con inicio de sesión.
- Zona horaria Europe/Madrid. Cada dato pertenece a una fecha concreta, que puede ser hoy, ayer o cualquier día pasado.
- Interfaz en español, rápida y organizada en menús y pantallas separadas. Nada de una lista infinita hacia abajo como pantalla principal.
- Debe funcionar todo el año sin que yo tenga que mantener servidores propios. Usa servicios con plan gratuito.
- Stack recomendado: React + Vite + TypeScript para el frontend y Supabase (Postgres, Auth y Edge Functions) para backend y base de datos. Si propones otro stack, justifica por qué es mejor para este caso concreto.
- Incluye README con instrucciones paso a paso para crear el proyecto de Supabase, ejecutar el SQL, configurar variables de entorno, desplegar la web y obtener la clave de la API de ingesta.
- No pongas ninguna clave secreta en el repositorio ni en el frontend.

## Modelo de datos

No diseñes una tabla con una columna fija por categoría, porque quiero crear categorías nuevas en cualquier momento. Usa un modelo flexible:

1. `categories`
   - id, slug único, nombre, grupo, icono, color
   - tipo: `count`, `quantity`, `boolean`, `duration`, `money` o `text`
   - unidad (veces, pasos, km, páginas, horas, €, etc.)
   - modo de registro: `increment` (se suma cada vez, p. ej. cervezas) o `daily_value` (es el total de ese día y si se vuelve a enviar se corrige, p. ej. pasos o horas de sueño)
   - archivada sí/no

2. `events` (registro de cada dato introducido)
   - id, category_id, entry_date (fecha a la que pertenece el dato)
   - quantity numérica y/o value_text (para cosas como «color de ropa: rojo»)
   - nota opcional
   - source: `muse_audio`, `manual` u `other`
   - batch_id, texto original del que salió el dato si existe
   - created_at, updated_at, borrado suave

3. `batches`
   - idempotency_key única, texto original completo, fuente, fecha de recepción
   - Sirve para que si Muse envía dos veces el mismo audio por error, no se dupliquen los datos.

Crea vistas o consultas para:
- Totales por día y categoría.
- Totales por mes y por año.
- Número de días con valor mayor que cero por categoría (p. ej. días comiendo verdura, no solo total de veces).
- Tabla pivote: una fila por día y una columna por categoría, exportable a CSV.

## API para Muse (imprescindible)

Crea un endpoint HTTPS de ingesta, por ejemplo una Supabase Edge Function `ingest`, protegido con una clave secreta en la cabecera `x-ingest-key`. La clave solo existirá en el servidor y yo se la daré a Muse por un canal seguro; nunca debe ir en el frontend.

Debe aceptar un lote JSON como este:

```json
{
  "idempotency_key": "audio-2027-01-03-001",
  "source": "muse_audio",
  "raw_text": "Ayer cogí el metro dos veces, anduve 10000 pasos y vestí de rojo",
  "entries": [
    {"date": "2027-01-02", "category_slug": "metro", "category_name": "Metro", "group": "Transporte", "type": "count", "unit": "veces", "mode": "increment", "quantity": 2},
    {"date": "2027-01-02", "category_slug": "pasos", "category_name": "Pasos", "group": "Cuerpo", "type": "quantity", "unit": "pasos", "mode": "daily_value", "quantity": 10000},
    {"date": "2027-01-02", "category_slug": "color-ropa", "category_name": "Color de ropa", "group": "Ropa", "type": "text", "value_text": "rojo"}
  ]
}
```

Comportamiento requerido:
- Si la categoría no existe, la crea automáticamente con los datos enviados.
- Si el `idempotency_key` ya existía, no duplica nada y lo indica en la respuesta.
- Valida fechas, cantidades y tipos; si algo falla, devuelve un error claro sin insertar medio lote.
- Responde con un resumen de lo insertado y los totales resultantes de ese día, para que Muse pueda confirmármelo.
- Añade también un endpoint de consulta protegido con la misma clave para que Muse pueda leer totales por categoría y rango de fechas y responderme preguntas como «¿cuántas cervezas llevo este año?».

Documenta la API en el README con ejemplos curl completos.

## Pantallas

1. **Hoy**: resumen del día, categorías con datos hoy, acceso rápido a añadir.
2. **Añadir**: buscador de categorías, botones +1, +5 y cantidad personalizada, restar, elegir fecha, crear categoría nueva sobre la marcha.
3. **Calendario**: vista mensual tipo mapa de calor por categoría seleccionada y detalle de cada día.
4. **Estadísticas**: totales del año y del mes, días con valor, porcentaje de días, medias por día/semana/mes, rachas, mejores días, gráficas por categoría y comparación entre meses.
5. **Tabla**: tabla pivote días × categorías, con filtros por rango de fechas y grupo, y exportación CSV.
6. **Categorías**: crear, editar, archivar y fusionar categorías duplicadas.
7. **Ajustes**: exportar copia completa en JSON y CSV, importar copia, cerrar sesión.

## Categorías iniciales

Crea estas categorías semilla, agrupadas, y deja que yo añada más:

- Comida: verdura, fruta, carne, pescado, dulce, café, agua (vasos)
- Alcohol: cerveza, copas, vino
- Transporte: metro, bus, coche, bici, tren, avión
- Cuerpo: pasos (daily_value), horas de sueño (daily_value), siesta, ducha, baño-pis, baño-caca, peso (daily_value, kg)
- Deporte: correr (km), gimnasio, fútbol sala, pádel
- Cultura: páginas leídas, libros terminados, películas, capítulos de serie, partidas de ajedrez
- Dinero: gasto (€), gasto en ocio (€)
- Ropa: color de ropa (text)
- Estudio/trabajo: horas de TFG, horas de estudio

## Seguridad y datos

- Row Level Security activado: solo mi usuario puede leer y escribir desde la web.
- La clave de ingesta y la service role key solo en el servidor.
- Exportación completa de mis datos en cualquier momento; los datos son míos y no quiero quedar atrapado en la app.
- Confirmación antes de borrar y posibilidad de deshacer el último cambio manual.

## Entrega

- Proyecto completo y compilando sin errores.
- SQL de migración listo para ejecutar.
- `.env.example` sin secretos reales.
- README paso a paso pensado para alguien que sabe programar pero no ha usado Supabase.
- Pruebas de los casos clave: insertar un lote por API, repetirlo con la misma idempotency_key sin duplicar, crear una categoría nueva desde la API, corregir un daily_value, añadir y restar manualmente, y exportar la tabla pivote.
- Al terminar, dime exactamente qué tengo que hacer yo, paso a paso, para dejarla funcionando y qué URL y clave tengo que darle a Muse para que pueda empezar a meter datos.
