import { isAxiosError } from 'axios'
import { useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { PageHeader } from '../../../components/layout/PageHeader'
import { BuscadorContribuyente } from '../contribuyentes/BuscadorContribuyente'
import { soles } from '../contribuyentes/tipos'
import { hoyIso, useEstadoCuenta } from '../estado-cuenta/estadoCuentaApi'
import type { EstadoCuenta, LineaEstado } from '../estado-cuenta/estadoCuentaApi'
import { TablaEstadoCuenta } from '../estado-cuenta/TablaEstadoCuenta'
import { mensajeError } from '../maestros/maestrosApi'
import { DETALLE_MAX, DETALLE_MIN, emitirDescargo, etiquetaMotivo, MOTIVOS_DESCARGO, type MotivoDescargo, RUTA_DESCARGOS, useDescargos, useDerecho } from './descargosApi'

// Rentas → Descargos (specs/rentas-descargos-v1.md, K1 y K5): emitir un documento DESC que
// descarga cuotas PENDIENTE con motivo, y consultar los emitidos. El detalle y el extorno (K4)
// viven en el documento imprimible.

const ESTILO_CAMPO =
  'mt-1 rounded-md border border-slate-300 px-3 py-2 text-sm focus-visible:outline-3 focus-visible:outline-turquesa'
const ESTILO_ETIQUETA = 'block text-xs font-semibold uppercase tracking-wider text-slate-500'
const ESTILO_PRIMARIO =
  'rounded-md bg-mar-profundo px-5 py-2 text-sm font-semibold text-white hover:brightness-110 focus-visible:outline-3 focus-visible:outline-turquesa disabled:opacity-40'
const ESTILO_SECUNDARIO =
  'rounded-md border border-mar-profundo/30 px-4 py-2 text-sm font-medium text-mar-profundo hover:bg-mar/5 focus-visible:outline-3 focus-visible:outline-turquesa disabled:opacity-40'

// Solo las cuotas PENDIENTE son descargables (decisión 4): el estado de cuenta trae también
// COACTIVO/FRACCIONADO, que se excluyen aquí y sus totales se recalculan para la vista.
function vistaDescargable(datos: EstadoCuenta): { vista: EstadoCuenta; excluidas: number } {
  const lineas = datos.lineas.filter((l) => l.estado === 'PENDIENTE')
  const suma = (f: (l: LineaEstado) => string) => lineas.reduce((a, l) => a + Number(f(l)), 0).toFixed(2)
  const porAnio = new Map<number, number>()
  for (const l of lineas) porAnio.set(l.anio, (porAnio.get(l.anio) ?? 0) + Number(l.total))
  return {
    vista: {
      ...datos,
      lineas,
      totales: {
        insoluto: suma((l) => l.insoluto),
        reajuste: suma((l) => l.reajuste),
        mora: suma((l) => l.mora),
        derechoEmision: suma((l) => l.derechoEmision),
        total: suma((l) => l.total),
      },
      porAnio: [...porAnio].map(([anio, total]) => ({ anio, total: total.toFixed(2) })),
    },
    excluidas: datos.lineas.length - lineas.length,
  }
}

const fechaCorta = (f: string) => new Date(f).toLocaleDateString('es-PE', { timeZone: 'America/Lima' })

export function Descargos() {
  const navigate = useNavigate()
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const contribuyenteId = params.get('contribuyente') ?? undefined
  const [recarga, setRecarga] = useState(0)
  const { datos, error, isLoading } = useEstadoCuenta(contribuyenteId, hoyIso(), recarga)
  const derecho = useDerecho()

  // Emisión (K1)
  const [elegidas, setElegidas] = useState<Set<number>>(new Set())
  const [motivo, setMotivo] = useState<MotivoDescargo>('PRESCRIPCION')
  const [detalle, setDetalle] = useState('')
  const [errorEmision, setErrorEmision] = useState<string | null>(null)
  const [procesando, setProcesando] = useState(false)

  // Consulta (K5): los filtros viven en la URL para volver desde el documento.
  const [fAnio, setFAnio] = useState(params.get('anio') ?? '')
  const [fNumero, setFNumero] = useState(params.get('numero') ?? '')
  const [fMotivo, setFMotivo] = useState(params.get('motivo') ?? '')
  const [fFecha, setFFecha] = useState(params.get('fecha') ?? '')
  const soloContribuyente = params.get('solo') === '1'
  const { descargos, error: errorConsulta } = useDescargos({
    anio: params.get('anio') ?? '',
    numero: params.get('numero') ?? '',
    motivo: params.get('motivo') ?? '',
    fecha: params.get('fecha') ?? '',
    contribuyenteId: soloContribuyente ? contribuyenteId : undefined,
  })

  const { vista, excluidas } = datos ? vistaDescargable(datos) : { vista: null, excluidas: 0 }
  const lineasElegidas = vista?.lineas.filter((l) => elegidas.has(l.id)) ?? []
  const totalElegido = lineasElegidas.reduce((a, l) => a + Number(l.total), 0)
  const hayFiltros = !!(fAnio || fNumero || fMotivo || fFecha)

  function elegirContribuyente(id: number | null) {
    setElegidas(new Set())
    setDetalle('')
    setErrorEmision(null)
    const p = new URLSearchParams(params)
    if (id) p.set('contribuyente', String(id))
    else {
      p.delete('contribuyente')
      p.delete('solo')
    }
    setParams(p)
  }

  function cambiarSeleccion(ids: number[], marcar: boolean) {
    setErrorEmision(null)
    setElegidas((prev) => {
      const s = new Set(prev)
      ids.forEach((id) => (marcar ? s.add(id) : s.delete(id)))
      return s
    })
  }

  // Un 409 = la deuda cambió (otra emisión se adelantó): se limpia y se vuelve a consultar.
  function trasError(err: unknown) {
    setErrorEmision(mensajeError(err))
    if (isAxiosError(err) && err.response?.status === 409) {
      setElegidas(new Set())
      setRecarga((r) => r + 1)
    }
  }

  async function emitir() {
    if (elegidas.size === 0) {
      setErrorEmision('Elige al menos una cuota')
      return
    }
    const texto = detalle.trim()
    if (motivo === 'OTRO' && texto.length < DETALLE_MIN) {
      setErrorEmision(`Con motivo OTRO indica el detalle del descargo (mínimo ${DETALLE_MIN} caracteres)`)
      return
    }
    if (texto.length > DETALLE_MAX) {
      setErrorEmision(`El detalle admite hasta ${DETALLE_MAX} caracteres`)
      return
    }
    setProcesando(true)
    setErrorEmision(null)
    try {
      const doc = await emitirDescargo({
        contribuyenteId: Number(contribuyenteId),
        motivo,
        detalle: texto || undefined,
        cuentaIds: [...elegidas],
        totalEsperado: Number(totalElegido.toFixed(2)),
      })
      navigate(`${RUTA_DESCARGOS}/${doc.id}`, { state: { original: true, volverA: RUTA_DESCARGOS, avisos: doc.avisos ?? [] } })
    } catch (err) {
      trasError(err)
    } finally {
      setProcesando(false)
    }
  }

  function aplicarFiltros(e: React.FormEvent) {
    e.preventDefault()
    const p = new URLSearchParams(params)
    for (const k of ['anio', 'numero', 'motivo', 'fecha']) p.delete(k)
    if (fAnio.trim()) p.set('anio', fAnio.trim())
    if (fNumero.trim()) p.set('numero', fNumero.trim())
    if (fMotivo) p.set('motivo', fMotivo)
    if (fFecha) p.set('fecha', fFecha)
    setParams(p)
  }

  function limpiarFiltros() {
    setFAnio('')
    setFNumero('')
    setFMotivo('')
    setFFecha('')
    const p = new URLSearchParams(params)
    for (const k of ['anio', 'numero', 'motivo', 'fecha']) p.delete(k)
    setParams(p)
  }

  function alternarSolo() {
    const p = new URLSearchParams(params)
    if (soloContribuyente) p.delete('solo')
    else p.set('solo', '1')
    setParams(p)
  }

  const c = datos?.contribuyente
  const volverA = `${location.pathname}${location.search}`

  return (
    <div className="p-4 sm:p-8">
      <div className="mx-auto max-w-content">
        <PageHeader
          titulo="Descargos"
          descripcion="Emite un documento con correlativo DESC que descarga cuotas pendientes por prescripción, exoneración o corrección. El derecho TUPA queda por cobrar en Caja."
          volverA={{ etiqueta: 'Rentas', ruta: '/rentas' }}
        />

        {/* ---- Emitir (K1) ---- */}
        <section aria-labelledby="desc-emision" className="mt-6 rounded-panel border border-borde bg-white p-6">
          <h2 id="desc-emision" className="text-sm font-bold uppercase tracking-wider text-mar-profundo">
            Emitir descargo
          </h2>

          <div className="mt-4">
            {contribuyenteId ? (
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Contribuyente</p>
                  <p className="font-semibold text-mar-profundo">{c?.nombreCompleto ?? '…'}</p>
                  {c && (
                    <p className="font-mono text-xs text-slate-500">
                      {c.tipoDoc} {c.numDoc}
                      {c.codigoLegacy && ` · SIMUN ${c.codigoLegacy}`}
                      {c.direccionFiscal && <span className="font-sans"> · {c.direccionFiscal}</span>}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => elegirContribuyente(null)}
                  className={ESTILO_SECUNDARIO}
                >
                  Cambiar contribuyente
                </button>
              </div>
            ) : (
              <BuscadorContribuyente id="desc-buscar" label="Buscar contribuyente" alElegir={(x) => elegirContribuyente(x.id)} />
            )}
          </div>

          {contribuyenteId && (
            <div className="mt-4">
              <h3 className="text-sm font-bold uppercase tracking-wider text-mar-profundo">Cuotas a descargar</h3>
              {excluidas > 0 && (
                <p role="status" className="mt-3 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800">
                  Solo se descargan cuotas PENDIENTE: {excluidas} {excluidas === 1 ? 'cuota está' : 'cuotas están'} en coactivo o fraccionado y no se incluyen (se resuelven en su módulo).
                </p>
              )}
              <div className="mt-3">
                {error ? (
                  <p role="alert" className="text-sm font-medium text-ladrillo">
                    {error}
                  </p>
                ) : isLoading || !vista ? (
                  <p role="status" className="text-sm text-slate-500">
                    Calculando deuda…
                  </p>
                ) : (
                  <TablaEstadoCuenta datos={vista} seleccion={{ ids: elegidas, alCambiar: cambiarSeleccion }} />
                )}
              </div>

              {vista && vista.lineas.length > 0 && (
                <>
                  <div className="mt-4 grid gap-4 sm:grid-cols-[240px_1fr]">
                    <div>
                      <label htmlFor="desc-motivo" className={ESTILO_ETIQUETA}>
                        Motivo
                      </label>
                      <select id="desc-motivo" value={motivo} onChange={(e) => setMotivo(e.target.value as MotivoDescargo)} className={ESTILO_CAMPO}>
                        {MOTIVOS_DESCARGO.map((m) => (
                          <option key={m.value} value={m.value}>
                            {m.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="desc-detalle" className={ESTILO_ETIQUETA}>
                        Detalle{motivo === 'OTRO' ? ' (obligatorio)' : ' (opcional)'}
                      </label>
                      <textarea
                        id="desc-detalle"
                        rows={2}
                        maxLength={DETALLE_MAX}
                        value={detalle}
                        onChange={(e) => setDetalle(e.target.value)}
                        placeholder={motivo === 'OTRO' ? `Explica el motivo del descargo (mínimo ${DETALLE_MIN} caracteres)` : 'Observaciones del documento'}
                        className={ESTILO_CAMPO}
                      />
                    </div>
                  </div>

                  {derecho && (
                    <p role="status" className="mt-3 text-sm text-slate-600">
                      {derecho.generaCuota ? (
                        <>
                          Derecho TUPA {derecho.codigo}: <span className="font-semibold text-mar-profundo">{soles(derecho.tasa)}</span> por documento — queda por cobrar en Caja.
                        </>
                      ) : (
                        <>Sin derecho: el arancel vigente del TUPA {derecho.codigo} está inactivo o es 0.</>
                      )}
                    </p>
                  )}

                  {errorEmision && (
                    <p role="alert" className="mt-3 rounded-md bg-ladrillo/5 px-3 py-2 text-sm font-medium text-ladrillo">
                      {errorEmision}
                    </p>
                  )}

                  <div className="sticky bottom-0 mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white pt-4">
                    <p className="text-sm text-slate-600" aria-live="polite">
                      {elegidas.size === 0 ? (
                        'Ninguna cuota elegida'
                      ) : (
                        <>
                          {elegidas.size} {elegidas.size === 1 ? 'cuota' : 'cuotas'} ·{' '}
                          <span className="font-semibold text-mar-profundo">{soles(totalElegido)}</span>
                        </>
                      )}
                    </p>
                    <button type="button" onClick={() => void emitir()} disabled={elegidas.size === 0 || procesando} className={ESTILO_PRIMARIO}>
                      <i aria-hidden="true" className="bi bi-file-earmark-minus mr-1" />
                      {procesando ? 'Emitiendo…' : 'Emitir descargo'}
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        </section>

        {/* ---- Consulta (K5) ---- */}
        <section aria-labelledby="desc-consulta" className="mt-6 rounded-panel border border-borde bg-white p-6">
          <h2 id="desc-consulta" className="text-sm font-bold uppercase tracking-wider text-mar-profundo">
            Consulta de descargos
          </h2>

          <form onSubmit={aplicarFiltros} className="mt-4 flex flex-wrap items-end gap-4">
            <div>
              <label htmlFor="desc-f-anio" className={ESTILO_ETIQUETA}>
                Año
              </label>
              <input
                id="desc-f-anio"
                type="number"
                min={1900}
                max={2100}
                placeholder="2026"
                value={fAnio}
                onChange={(e) => setFAnio(e.target.value)}
                className={ESTILO_CAMPO}
              />
            </div>
            <div>
              <label htmlFor="desc-f-numero" className={ESTILO_ETIQUETA}>
                N.° de descargo
              </label>
              <input
                id="desc-f-numero"
                type="search"
                placeholder="2026-000001"
                value={fNumero}
                onChange={(e) => setFNumero(e.target.value)}
                className={ESTILO_CAMPO}
              />
            </div>
            <div>
              <label htmlFor="desc-f-motivo" className={ESTILO_ETIQUETA}>
                Motivo
              </label>
              <select id="desc-f-motivo" value={fMotivo} onChange={(e) => setFMotivo(e.target.value)} className={ESTILO_CAMPO}>
                <option value="">Todos</option>
                {MOTIVOS_DESCARGO.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="desc-f-fecha" className={ESTILO_ETIQUETA}>
                Fecha
              </label>
              <input id="desc-f-fecha" type="date" value={fFecha} onChange={(e) => setFFecha(e.target.value)} className={ESTILO_CAMPO} />
            </div>
            <div className="flex gap-2">
              <button type="submit" className={ESTILO_SECUNDARIO}>
                <i aria-hidden="true" className="bi bi-search mr-1" />
                Buscar
              </button>
              <button type="button" onClick={limpiarFiltros} disabled={!hayFiltros && !soloContribuyente} className={ESTILO_SECUNDARIO}>
                Limpiar
              </button>
            </div>
          </form>

          {contribuyenteId && (
            <label className="mt-3 flex items-center gap-2 text-sm text-slate-600">
              <input
                type="checkbox"
                checked={soloContribuyente}
                onChange={alternarSolo}
                className="h-4 w-4 accent-mar-profundo focus-visible:outline-3 focus-visible:outline-turquesa"
              />
              Solo los descargos de {c?.nombreCompleto ?? 'este contribuyente'}
            </label>
          )}

          <div className="mt-4">
            {errorConsulta ? (
              <p role="alert" className="text-sm font-medium text-ladrillo">
                {errorConsulta}
              </p>
            ) : !descargos ? (
              <p role="status" className="text-sm text-slate-500">
                Cargando descargos…
              </p>
            ) : descargos.length === 0 ? (
              <div className="p-6 text-center text-sm text-slate-500">
                <i aria-hidden="true" className="bi bi-file-earmark-minus block text-3xl text-slate-300" />
                <p className="mt-2">Sin descargos{hayFiltros ? ' con esos filtros' : ''}.</p>
                {hayFiltros && (
                  <button type="button" onClick={limpiarFiltros} className="mt-3 font-medium text-mar underline hover:text-mar-profundo focus-visible:outline-3 focus-visible:outline-turquesa">
                    Limpiar filtros
                  </button>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[940px] text-left text-sm">
                  <caption className="sr-only">Descargos emitidos</caption>
                  <thead>
                    <tr className="border-b border-slate-300 text-xs uppercase tracking-wider text-slate-500">
                      <th scope="col" className="px-2 py-2">Descargo</th>
                      <th scope="col" className="px-2 py-2">Fecha</th>
                      <th scope="col" className="px-2 py-2">Motivo</th>
                      <th scope="col" className="px-2 py-2">Contribuyente</th>
                      <th scope="col" className="px-2 py-2">Emisor</th>
                      <th scope="col" className="px-2 py-2 text-right">Cuotas</th>
                      <th scope="col" className="px-2 py-2 text-right">Total deuda</th>
                      <th scope="col" className="px-2 py-2">Estado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {descargos.map((d) => (
                      <tr key={d.id} className={`border-b border-slate-100 ${d.estado === 'EXTORNADO' ? 'text-slate-400' : ''}`}>
                        <td className="whitespace-nowrap px-2 py-1.5">
                          <Link
                            to={`${RUTA_DESCARGOS}/${d.id}`}
                            state={{ volverA }}
                            className="font-mono font-medium text-mar hover:text-mar-profundo hover:underline focus-visible:outline-3 focus-visible:outline-turquesa"
                          >
                            DESC {d.numero}
                          </Link>
                        </td>
                        <td className="whitespace-nowrap px-2 py-1.5">{fechaCorta(d.fecha)}</td>
                        <td className="px-2 py-1.5">
                          {etiquetaMotivo(d.motivo)}
                          {d.detalle && <span className="line-clamp-2 block text-xs text-slate-500">{d.detalle}</span>}
                        </td>
                        <td className="px-2 py-1.5">
                          {d.contribuyente.nombreCompleto}
                          <span className="block font-mono text-xs text-slate-500">
                            {d.contribuyente.tipoDoc} {d.contribuyente.numDoc}
                          </span>
                        </td>
                        <td className="px-2 py-1.5 text-xs">{d.emisor ?? '—'}</td>
                        <td className="px-2 py-1.5 text-right">{d.cuotas}</td>
                        <td className={`whitespace-nowrap px-2 py-1.5 text-right font-medium ${d.estado === 'EXTORNADO' ? 'line-through' : ''}`}>
                          {soles(d.totalDeuda)}
                        </td>
                        <td className="px-2 py-1.5">
                          {d.estado === 'EXTORNADO' ? (
                            <span className="rounded bg-ladrillo/5 px-1.5 py-0.5 text-xs font-semibold text-ladrillo">EXTORNADO</span>
                          ) : (
                            <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-xs font-semibold text-emerald-700">VIGENTE</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-slate-300 font-semibold text-mar-profundo">
                      <th scope="row" colSpan={6} className="px-2 py-2 text-left">
                        {descargos.length} {descargos.length === 1 ? 'descargo' : 'descargos'}
                      </th>
                      <td className="px-2 py-2 text-right">
                        {soles(descargos.filter((d) => d.estado === 'VIGENTE').reduce((a, d) => a + Number(d.totalDeuda), 0))}
                      </td>
                      <td />
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  )
}
