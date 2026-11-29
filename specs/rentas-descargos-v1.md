# Spec: Rentas — Descargos de deuda (v1)
<!-- Formato fijo 5 secciones. Aprobada 2026-11-28 (las 5 decisiones, confirmadas por el usuario). Las `*-v1.md` cerradas no se editan. -->

Referencia Lurín: schema `S_DESCARGOS` — `tb_descargos_cab` (79,658 docs: `anio`/`numdescargo`,
`tipodesc` 1–6, `codpersona`, `observaciones` = motivo libre [PRESCRIPCION, AMNISTIA, ERROR, TUPA…],
`fecdocumento`, `importe`, `derecho`, `intereses`/`reajuste`/`descuento`, `recibido`/`vuelto`,
`estadoext` 0/1) + `tb_descargos_det` (2.9M filas: una por cuota con `importe`, `derecho`,
`descuento`, `subtotal`). El derecho se cobra **por documento**, sin regla de porcentaje (promedio
S/ 6–32 según tipo): es un arancel, no un cálculo. El extorno marca `estadoext = 1` (1,319 en la
base; nunca borra). Base: `rentas-nucleo-v2` (estado de cuenta), `rentas-valores-v1` (OP/RD),
`caja-v1` (cobro del derecho y patrón de extorno). **No confundir** con el descargo de titularidad
de una DJ (J12, `declaraciones/descargo-oficio.ts`): eso ya existe y no se toca.
Fuera de v1: descuentos/amnistías por porcentaje, cuotas en `COACTIVO` (la desafectación es de
Coactivo) y `FRACCIONADO` (convenio), clasificador presupuestal del derecho (las partidas
presupuestales aún no existen en el modelo), cobro del derecho en el momento del trámite
(decisión 3) y motivo libre propio de Lurín (usamos catálogo + OTRO).

## 1. Historia y criterios
- Como SUPERVISOR/ADMIN de Rentas, quiero emitir un documento de descargo (prescripción,
  exoneración o corrección) que dé de baja cuotas pendientes con correlativo y motivo, para
  cancelar deudas que el municipio ya no puede cobrar; como CAJERO, quiero ver el estado de cuenta
  resultante y que el derecho de descargo quede por cobrar; como emisor, quiero extornar un
  descargo equivocado con motivo.
- [ ] K1 Emisión: buscar contribuyente (`BuscadorContribuyente`) → estado de cuenta → marcar solo
  cuotas `PENDIENTE` → elegir motivo (`PRESCRIPCION`, `EXONERACION`, `CORRECCION`, `OTRO` con
  detalle obligatorio) → ver total a descargar + derecho TUPA vigente → emitir. El backend vuelve a
  validar y bloquea las cuotas con `updateMany … estado = PENDIENTE` comparando el count (patrón
  caja): si otra emisión las tomó → 409 "las cuotas cambiaron, vuelve a consultar".
- [ ] K2 Documento: correlativo por año sin huecos ni duplicados (`DESC 2026-000001`,
  `correlativos.ts`, serie nueva `DESC`); imprimible (A5) con contribuyente, motivo, detalle por
  cuota, total, derecho, fecha y usuario emisor. Reimpresión marcada "COPIA".
- [ ] K3 Efectos (misma `$transaction`, sin `DELETE`): cada cuota → estado nuevo `DESCARGADO`
  (guardando su `estadoAnterior` en el detalle); si la tasa de derecho > 0 se genera una cuota del
  tributo `DERECHO-DESCARGO` (tipo `TUPA`, `pendiente`, enlazada al descargo) que el contribuyente
  paga después en Caja con el flujo normal (K1 de `caja-v1`).
- [ ] K4 Extorno con motivo obligatorio: descargo → `EXTORNADO` (+ autor/fecha), las cuotas vuelven
  a su `estadoAnterior`, y la cuota de derecho se anula (`ANULADO`) solo si aún está `PENDIENTE`;
  si ya fue cobrada → 409 "extorna antes el recibo del derecho en Caja". Nunca `DELETE`.
- [ ] K5 Consulta: descargos por año, número, contribuyente, motivo o fecha; detalle con sus cuotas
  y estado (vigente/extornado).
- [ ] K6 Accesos: nivel existente `rentas.descargos` para emitir, consultar y extornar (K4 se
  separará en su propio nivel si en producción hace falta). Sin nivel → 403.

## 2. Archivos afectados
- Backend: `backend/src/rentas/descargos/*` (nuevo: `descargos.reglas.ts` puro con tests,
  `descargos.service.ts`, `descargos.controller.ts`, `dto/descargos.dto.ts`),
  `backend/src/rentas/rentas.module.ts` (registrar), `backend/src/rentas/correlativos.ts`
  (serie `DESC`), `backend/prisma/schema.prisma` + migración `…_rentas_descargos` (modelos, enum
  `EstadoCuenta` gana `DESCARGADO`, `auditoria_habilitar` en las tablas nuevas),
  `backend/prisma/seed.ts` (tributo `DERECHO-DESCARGO` y fila `tupa` `DESCARGO`, idempotentes).
- Frontend: `frontend/src/pages/rentas/descargos/{Descargos,DescargoImprimible}.tsx` (nuevo),
  `frontend/src/App.tsx` (rutas + `PAGINAS_SUBMODULO['rentas.descargos']`, reemplaza el
  placeholder de `frontend/src/pages/modulos/catalogo.ts:31`); reusa `BuscadorContribuyente` y
  `TablaEstadoCuenta` (con selección, como en `caja/Cobro`).

## 3. Diseño
Flujo: `Página Descargos -> POST/GET /descargos (JwtAuthGuard+NivelGuard `rentas.descargos`) ->
DescargosService -> descargos.reglas.ts -> Prisma $transaction -> Postgres (+ auditoría)`.
- Modelo (decisión 1): `descargos (anio, numero, contribuyenteId, motivo, detalle?, fecha,
  totalDeuda, derecho, estado VIGENTE|EXTORNADO, motivoExtorno?, extornadoPorId?, fechaExtorno?,
  creadoPorId?)` único `(anio, numero)`; `descargo_cuotas (descargoId, cuentaCorrienteId, importe,
  estadoAnterior)` con índices por descargo y por cuota (sin unique: tras un extorno la cuota puede
  volver a descargarse; la garantía la da el `updateMany` de K1). Cada tabla nueva:
  `auditoria_habilitar(...)` en su migración. `CuentaCorriente` gana `descargoId?` (trazabilidad
  de la cuota de derecho).
- Correlativo: serie `DESC` en `SerieCorrelativo` (mismo `INSERT … ON CONFLICT` de siempre).
- Derecho: `tupa.codigo = 'DESCARGO'` (tasa provisoria, decisión 2) → cuota del tributo
  `DERECHO-DESCARGO` con `anioFiscal` del descargo, `cuota = 0`, enlazada por `descargoId`.
- Extorno: inverso exacto del K3 usando el `estadoAnterior` guardado (no se adivina), como K4 de
  `caja-v1`; regla del derecho en K4.
- Endpoints: `POST /descargos` (emitir), `GET /descargos?anio=&numero=&contribuyenteId=&motivo=&fecha=`,
  `GET /descargos/:id`, `GET /descargos/derecho` (tasa vigente para el preview),
  `POST /descargos/:id/extornar` (motivo obligatorio).
- No se hace: descuentos, descargo de valores OP/RD (siguen vigentes con saldo 0; el saldo de la
  cuenta ya no los cuenta), descargo en coactivo/fraccionado, motivo libre sin catálogo, cobro del
  derecho dentro del mismo trámite.

Mejoras frente a Lurín (incluidas en v1):
1. Motivo por catálogo con `OTRO` trazable (Lurín: texto libre en `observaciones`).
2. Correlativo atómico sin huecos (Lurín numera por `anio` con lógica de aplicación).
3. Extorno que restaura el estado exacto de cada cuota y resuelve el derecho, con motivo y autor
   (Lurín: marca `estadoext` sin registrar quién ni por qué en la cabecera).
4. La cuota de derecho es una deuda visible en el estado de cuenta y cobrable en Caja (Lurín cobra
   efectivo en el momento: `recibido`/`vuelto`).

Decisiones (aprobadas 2026-11-28 por el usuario):
1. Modelo cabecera + detalle por cuota (estilo Lurín) con estado nuevo `DESCARGADO` en `EstadoCuenta`, en lugar
   de reutilizar `ANULADO` (así prescripción/exoneración no se confunde con la anulación de una DJ).
   (Recomendado.)
2. Derecho de descargo: tasa provisoria **S/ 5.00** en `tupa.DERECHO-DESCARGO`, ajustable editando
   la fila (sin UI de TUPA en v1); > 0 genera la cuota por cobrar en Caja. (Recomendado; la muni
   fija su arancel en producción.)
3. El derecho **no** se cobra en efectivo al emitir (evita acoplar Rentas con Caja y exigir caja
   abierta): queda `PENDIENTE` y se cobra con el flujo normal de ventanilla. (Recomendado.)
4. Cuotas elegibles: solo `PENDIENTE`. `COACTIVO` y `FRACCIONADO` quedan para specs de sus
   módulos. (Recomendado.)
5. Emitir, consultar y extornar con el mismo nivel `rentas.descargos` en v1. (Recomendado.)

## 4. Tareas
- [x] Rama actual `feat/rentas-v2-pendientes` (sin PR salvo pedido explícito); este commit de
  spec (`docs(specs)`) antes de tocar código.
- [ ] Fase A: migración `…_rentas_descargos` (modelos + nuevo estado `DESCARGADO` en `EstadoCuenta` +
  `auditoria_habilitar`), serie `DESC`, seed de tributo/tupa y `descargos.reglas.ts` con tests
  (selección válida, motivo/detalle, totales, reglas del extorno). `lint` + `test`.
- [ ] Fase B: `descargos.service.ts` + controller + registro en `RentasModule` (K1, K2 sin
  imprimible aún, K4, K5, K6) y revisión de todos los usos de `EstadoCuenta` para que `DESCARGADO`
  no cuente como saldo ni sea cobrable (estado de cuenta, caja, valores, coactivo). `lint` + `test`.
- [ ] Fase C: pantalla `/rentas/descargos` (emisión + consulta + extorno) y
  `/rentas/descargos/:id` imprimible; reemplazo del placeholder en `App.tsx`. `lint` + `build`.
- [ ] Fase D: seed en las 3 bases (Supabase, `muni_san_bartolo`, `muni_demo`), prueba manual en el
  laboratorio y commit por fase en la rama (sin PR).

## 5. Verificación
`cd frontend && npm run lint && npm run build` · `cd backend && npm run lint && npm run test` ·
login `admin/admin123` (`:5173` + `:3000`). Tests mínimos: selección con cuota no `PENDIENTE` →
error, cuota de otro contribuyente → error, `OTRO` sin detalle → error, total = Σ cuotas,
doble emisión concurrente → 409, extorno restaura `estadoAnterior` de cada cuota, derecho
`PENDIENTE` → `ANULADO` y derecho cobrado → 409. Manual: emitir descargo de 2 cuotas de predial →
ver documento `DESC 2026-000001` e imprimir → pagar el derecho en Caja → intentar extornar (409) →
extornar un segundo descargo sin pagar → cuotas de vuelta a `PENDIENTE` → consulta y
`/accesibilidad/auditoria`.
