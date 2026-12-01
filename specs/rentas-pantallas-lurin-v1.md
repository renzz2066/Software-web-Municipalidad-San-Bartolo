# Spec: Rentas en tres pantallas — Personas, Predios y DJ (v1)
<!-- Formato fijo 5 secciones. Las `*-v1.md` cerradas no se editan. -->

## 1. Historia y criterios
- Como SUPERVISOR o CAJERO de Rentas, quiero que **Registro Tributario** se divida en **Personas**,
  **Predios** y **Declaraciones Juradas**, cada una con su lista y su ficha, para trabajar como en
  el sistema en producción que tomamos de modelo (Lurín). Los datos ya siguen ese modelo
  (`rentas-nucleo-v2.md`); aquí solo cambian la navegación, los permisos y las pantallas.
- [x] M1 Menú: el hub `/rentas` muestra Personas, Predios, Declaraciones Juradas, Cálculo Masivo,
  Control y Recaudación, Fiscalización Tributaria, Maestros y Descargos (en ese orden).
  Desaparece la tarjeta "Registro Tributario". El subtítulo "Estructura visual. Funcionalidad
  pendiente." se reemplaza por la descripción del módulo.
- [x] M2 Permisos: los niveles `rentas.personas`, `rentas.predios` y `rentas.declaraciones`
  reemplazan a `rentas.registro-tributario`. Todo rol que tenía el nivel viejo queda con los
  tres, sin reasignar nada. Los usuarios vuelven a iniciar sesión (el JWT lleva `niveles`).
  El nivel viejo se queda en la BD (sin uso en esta rama) hasta la limpieza de D-e.
- [x] M3 Rutas viejas: cualquier `/rentas/registro-tributario/...` redirige a su ruta nueva,
  con los mismos parámetros (`contribuyentes/:id` → `/rentas/personas/:id`, etc.).
- [x] P1 Personas (`/rentas/personas`): lista en tabla con Código, Tipo, Documento, Nombre o
  razón social, Distrito, Dirección fiscal y Estado. Leyenda y color por estado
  (Habilitado, Inhabilitado, Pendiente). Mantiene buscador, filtro de estado y paginación.
- [x] P2 Personas: botón **Exportar** (CSV con los filtros actuales, tope de 5 000 filas con
  aviso si hay más) y, por fila, **Auditoría** (solo con nivel `tablero.auditoria`) que abre
  `/tablero/auditoria?tabla=contribuyentes&registroId=<id>`.
- [x] P3 Ficha de persona: misma ficha de hoy, con documentos, contactos y relacionados en
  pestañas. No se agregan ni quitan campos.
- [x] R1 Predios (`/rentas/predios`): lista paginada de predios únicos con Tipo (urbano o rústico),
  Código, Zona, Urbanización, Vía, Dirección, Área de terreno, Frontis, Manzana, Lote, Nombre y
  Código catastral. Buscador por código, catastro, nombre o dirección. Botones: Nuevo predio,
  Exportar y, por fila, Ver ficha y Personas asociadas.
- [x] R2 La ficha de predio (`/rentas/predios/:id`) y el maestro siguen como hoy. "Volver a"
  lleva a la lista de Predios, o a la persona si se llegó desde su ficha (`?desde=`).
- [x] D1 Declaraciones Juradas (`/rentas/declaraciones`): primero se elige al contribuyente con
  el buscador de personas (no se puede crear una persona desde aquí). Con la persona elegida, la
  pantalla muestra la persona y su estado arriba, y debajo tres bloques:
  (a) **DJ presentadas**: número, fecha de recepción, motivo, folios, estado y usuario, con
  las acciones de hoy (Nueva DJ, Ver, Editar, Anular, Liquidar) según el estado;
  (b) **DJ procesadas por año** (hojas resumen): año, motivo o DJ, predios, base afecta,
  impuesto anual y trimestral, derecho de emisión y estado;
  (c) al elegir un año en (b), sus **predios declarados**: código, origen (DJ o copia
  automática del año anterior), tipo, % de propiedad, uso, autoavalúo y dirección.
- [x] D2 Desde un predio declarado se abre su **declaración predial del año** en solo lectura:
  datos del predio, parámetros de arbitrios y pestañas Niveles, Obras complementarias, Usos y
  Aranceles rústicos, con sus totales.
- [x] D3 La lista global de DJ por número (la `Declaraciones.tsx` de hoy) se mantiene como
  pestaña "Buscar por número" dentro de Declaraciones Juradas. Prórrogas sigue con su ruta.
- [x] X1 Direcciones se mueve a Maestros (`/rentas/maestros/direcciones`). El buscador de
  direcciones de los formularios de persona y predio sigue funcionando igual.
- [x] X2 Errores: 401 lleva al login; cualquier otro error muestra el aviso de conexión
  estándar. Sin el nivel requerido, la ruta redirige a `/`.

## 2. Archivos afectados
- Backend: `src/niveles/niveles.catalogo.ts` (tres nodos nuevos en lugar de uno y nuevo orden),
  `src/niveles/niveles-rentas.ts` (nuevo: `NIVELES_REGISTRO`), y el `@RequireNivel` de
  `contribuyentes`, `predios`, `declaraciones`, `direcciones`, `catalogos`, `rentas/calculo`,
  `rentas/estado-cuenta`, `rentas/fiscalizacion`, `rentas/maestros` y `rentas/valores`.
  `src/predios`: `GET /predios` paginado con las columnas de R1 (sin romper al llamador del
  anexo). `src/declaraciones` + `src/rentas/calculo/determinacion.service.ts`:
  `GET /declaraciones/determinaciones/:id` (nuevo, solo lectura: HR con sus predios y `datos`).
  `prisma/migrations/20261201120000_rentas_pantallas_lurin/migration.sql` (nueva, sin cambios
  de schema).
- Frontend: `pages/modulos/catalogo.ts`, `pages/modulos/ModuloHub.tsx`, `App.tsx` (rutas y
  redirecciones), `pages/rentas/contribuyentes/*` (`RUTA_BASE`, lista en tabla y exportación),
  `pages/rentas/predios/Predios.tsx` (nuevo), `pages/rentas/exportarLista.ts` (nuevo), `pages/rentas/declaraciones/`:
  `DeclaracionesContribuyente.tsx` (con los predios declarados), `DeclaracionPredial.tsx` y
  `PestanasDj.tsx` (nuevos), más `Declaraciones.tsx` y `Prorrogas.tsx` como pestañas. Rutas:
  `routes/registroTributario.ts`, `routes/RedirigeRegistroTributario.tsx` y `RequireNivel` (acepta lista). También `pages/rentas/direcciones/direccionesApi.ts`,
  `pages/rentas/maestros/Maestros.tsx` (enlace a Direcciones) y `pages/tablero/GestionCobranza.tsx`
  y `PriorizacionCobranza.tsx` (`RUTA_FICHA`).
- Specs: este archivo + 1 línea en `specs/_index.md`. Las specs cerradas que citan
  `rentas.registro-tributario` no se editan.

## 3. Diseño (máx 10 líneas)
Migración idempotente y aditiva: `INSERT` de `rentas.personas`, `rentas.predios` y
`rentas.declaraciones` bajo `rentas` y copia de `rol_nivel` desde `rentas.registro-tributario`
(`ON CONFLICT DO NOTHING`), que se queda (D-e). Corre en cada base de muni (`db:setup:todas` /
`migrate deploy`). Backend: **leer** pide cualquiera de
`NIVELES_REGISTRO`, porque las tres pantallas se consultan entre sí; **escribir** pide el nivel
propio (personas → contribuyentes, predios → maestro y beneficios, declaraciones → DJ y
prórrogas). Las direcciones se escriben con cualquiera de los tres o con `rentas.maestros`.
No se hace: Nueva DJ al estilo Lurín, periodos del predio, geolocalización, Tramos I.P., Cálculo
Arb. M., DJ unificadas, estado "Fiscalizado" ni cambios de schema.

### Decisiones y riesgos
- **D-a Granularidad**: leer con cualquiera de los tres y escribir solo con el propio. Alternativa
  descartada: un solo nivel (no aporta nada frente a hoy).
- **D-b "Fiscalizado"**: Lurín pinta a la persona fiscalizada, pero `EstadoPersona` no tiene ese
  valor. En v1 no se agrega; queda para una spec que lo derive de un expediente abierto.
- **D-c Origen del predio declarado**: se deriva de `DeterminacionPredio.origen` (DJ frente a copia
  automática, regla J15). Si no alcanza para distinguirlos, se agrega el dato en la respuesta
  del endpoint, nunca con un cambio de schema en esta spec.
- **D-d Privacidad**: el inventario de pantallas de Lurín (PDF con datos reales) no entra al
  repo; solo puede ir a `docs/privado/`.
- **D-e Base compartida (decidido 1/12/2026)**: la primera versión renombraba el nivel viejo, pero
  en Supabase (dev) trabaja `feat/rentas-v2-pendientes` (descargos), que aún usa
  `rentas.registro-tributario`; renombrarlo le quitaba el acceso. Por eso la migración es aditiva.
  Pendiente: una migración de limpieza que borre `rentas.registro-tributario` y sus `rol_nivel`
  cuando esa rama y esta estén en `main`.

## 4. Tareas
- [x] Rama `feat/rentas-pantallas-lurin` desde `main`.
- [x] Backend: catálogo de niveles + `NIVELES_REGISTRO` + guards; migración y `migrate deploy`
  en todas las munis; `GET /predios` paginado; `GET /declaraciones/determinaciones/:id`.
- [x] Tests (vitest): guard de escritura por nivel (personas no escribe DJ) y paginación de predios.
- [x] Frontend: menú y rutas con redirecciones; Personas (tabla, leyenda, exportar, auditoría);
  Predios (lista); Declaraciones (selector, tres bloques y declaración predial); Direcciones en Maestros.
- [x] `lint` + `build` (front) y `lint` + `test` + `prisma validate` (back).

## 5. Verificación
`cd backend && npm run lint && npm run test && npx prisma validate && npx prisma migrate deploy && npx prisma db seed`
· `cd frontend && npm run lint && npm run build` · login `admin/admin123` (`:5173` + `:3000`).
En vivo: hub de Rentas con 8 tarjetas; `/rentas/registro-tributario/contribuyentes/1` redirige a
`/rentas/personas/1`; un rol que solo tiene `rentas.personas` no ve la tarjeta Declaraciones
Juradas y recibe 403 en `POST /declaraciones/:id/anular`; exportar personas descarga un CSV; Predios lista y abre la ficha; en Declaraciones,
al elegir una persona se ven sus DJ, sus años procesados, los predios de un año y la declaración
predial de un predio.

Hecho (1/12/2026): backend `lint` 0 · **480/480** tests (nuevos: `niveles-rentas.spec.ts` con la
metadata real de los controladores y `predios.lista.spec.ts`) · `prisma validate` ok ·
`db:setup:todas` aplicó `20261201120000_rentas_pantallas_lurin` en `sanbartolo` y `demo`
(versión que renombraba; la aditiva lo detecta y no duplica nada) y `migrate deploy` la aditiva en
Supabase: los tres niveles nuevos con ADMIN y SUPERVISOR, y `rentas.registro-tributario` intacto.
Probada dos veces seguidas en una base de prueba, con y sin el nivel viejo.
Frontend `tsc -b` 0 · `lint` sin avisos nuevos · **74/74** tests (nuevo: `registroTributario.test.ts`,
redirecciones M3) · `build` ok. En vivo (`start:lab` + Vite, `admin`): hub con 8 tarjetas; la ruta
vieja `…/contribuyentes/6` redirige a `/rentas/personas/6`, `…/direcciones` a Maestros y
`…/declaraciones` a la pestaña de búsqueda; Personas y Predios listan; Declaraciones muestra DJ,
años y predios, y abre la declaración predial (`/rentas/declaraciones/declaracion-predial/:hr/:dp`);
`pageSize` 5001 → 400. Sin probar en vivo: un rol con un solo nivel (cubierto por el test del guard)
y la descarga real del CSV.
