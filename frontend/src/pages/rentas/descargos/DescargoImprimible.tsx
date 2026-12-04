import { useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { PageHeader } from '../../../components/layout/PageHeader'
import { api } from '../../../lib/api'
import { soles } from '../contribuyentes/tipos'
import { mensajeError } from '../maestros/maestrosApi'
import { direccionPredio } from '../valores/valoresApi'
import { NombreMuni } from '../../../muni/MuniContext'
import { etiquetaMotivo, extornarDescargo, type Descargo, MOTIVO_EXTORNO_MAX, MOTIVO_EXTORNO_MIN, RUTA_DESCARGOS } from './descargosApi'

// Documento de descargo para imprimir en A5 o guardar como PDF (specs/rentas-descargos-v1.md, K2).
// Solo la vista que sigue a la emisión es el original; toda otra apertura imprime "COPIA".
// Desde aquí se extorna (K4): cada cuota vuelve a su estadoAnterior y el derecho se resuelve.

interface EstadoPagina {
  original?: boolean
  volverA?: string
  avisos?: string[]
}

// Estado del derecho de descargo para la línea impresa (K3/K4).
const estadoDerecho = (e: string) =>
  e === 'CANCELADO' ? 'pagado en Caja' : e === 'ANULADO' ? 'anulado' : e === 'PENDIENTE' ? 'por cobrar en Caja' : e.toLowerCase()

export function DescargoImprimible() {
  const { id } = useParams()
  const location = useLocation()
  const estado = location.state as EstadoPagina | null
  const original = estado?.original === true
  const [descargo, setDescargo] = useState<Descargo | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    async function cargar() {
      try {
        const { data } = await api.get<Descargo>(`/descargos/${id}`)
        if (!cancelled) setDescargo(data)
      } catch (err) {
        if (!cancelled) setError(mensajeError(err))
      }
    }
    void cargar()
    return () => {
      cancelled = true
    }
  }, [id])

  const d = descargo
  const extornado = d?.estado === 'EXTORNADO'
  const derechoPagado = d?.derechoCuota?.estado === 'CANCELADO'

  return (
    <div className="p-4 sm:p-8 print:bg-white print:p-0">
      <style>{'@page { size: A5; margin: 8mm; }'}</style>
      <div className="mx-auto max-w-content">
        <PageHeader
          titulo="Documento de descargo"
          descripcion={d ? d.referencia : undefined}
          volverA={{ etiqueta: 'Descargos', ruta: estado?.volverA ?? RUTA_DESCARGOS }}
          accion={{ etiqueta: 'Imprimir / PDF', icono: 'bi bi-printer', onClick: () => window.print(), disabled: !d }}
        />

        <div className="mt-4 flex flex-wrap justify-end gap-2 print:hidden">
          <Link to={RUTA_DESCARGOS} className="rounded-md border border-mar-profundo/30 px-4 py-2 text-sm font-medium text-mar-profundo hover:bg-mar/5 focus-visible:outline-3 focus-visible:outline-turquesa">
            Nuevo descargo
          </Link>
        </div>

        {original && d && !extornado && (
          <p role="status" className="mt-3 rounded-md bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-800 print:hidden">
            Descargo emitido: {d.referencia}. El derecho queda por cobrar en Caja.
          </p>
        )}
        {(estado?.avisos ?? []).map((a) => (
          <p key={a} role="status" className="mt-3 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800 print:hidden">
            {a}
          </p>
        ))}

        <main className="relative mt-4 overflow-hidden rounded-panel border border-borde bg-white p-6 text-sm print:mt-0 print:rounded-none print:border-0 print:p-0 print:text-xs">
          {error ? (
            <p role="alert" className="font-medium text-ladrillo">
              {error}
            </p>
          ) : !d ? (
            <p role="status" className="text-slate-500">
              Cargando documento…
            </p>
          ) : (
            <>
              {(extornado || !original) && (
                <p
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 flex items-center justify-center text-7xl font-black tracking-widest text-slate-900/10 -rotate-12"
                >
                  {extornado ? 'EXTORNADO' : 'COPIA'}
                </p>
              )}
              <header className="flex items-start justify-between gap-4 border-b border-slate-300 pb-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <NombreMuni />
                  </p>
                  <h1 className="text-lg font-bold text-mar-profundo">Documento de descargo</h1>
                  {!original && !extornado && <p className="text-xs font-semibold text-slate-600">COPIA</p>}
                </div>
                <div className="text-right">
                  <p className="font-mono text-base font-bold text-mar-profundo">{d.referencia}</p>
                  <p className="text-xs text-slate-600">{new Date(d.fecha).toLocaleString('es-PE', { timeZone: 'America/Lima' })}</p>
                </div>
              </header>

              <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
                <dt className="text-slate-500">Contribuyente</dt>
                <dd className="font-semibold">{d.contribuyente.nombreCompleto}</dd>
                <dt className="text-slate-500">Documento</dt>
                <dd className="font-mono">
                  {d.contribuyente.tipoDoc} {d.contribuyente.numDoc}
                  {d.contribuyente.codigoLegacy && ` · Cód. ${d.contribuyente.codigoLegacy}`}
                </dd>
                <dt className="text-slate-500">Domicilio fiscal</dt>
                <dd>{d.contribuyente.direccionFiscal ?? '—'}</dd>
                <dt className="text-slate-500">Motivo</dt>
                <dd className="font-semibold">{etiquetaMotivo(d.motivo)}</dd>
              </dl>

              {d.detalle && <p className="mt-2 rounded-md bg-slate-50 px-3 py-2 text-xs">{d.detalle}</p>}

              <table className="mt-3 w-full text-left">
                <caption className="sr-only">Cuotas descargadas del documento {d.referencia}</caption>
                <thead>
                  <tr className="border-b border-slate-300 text-xs uppercase text-slate-500">
                    <th scope="col" className="py-1 pr-2">Año</th>
                    <th scope="col" className="px-1 py-1">Tributo / Predio</th>
                    <th scope="col" className="px-1 py-1 text-right">Cuota</th>
                    <th scope="col" className="py-1 pl-1 text-right">Importe</th>
                  </tr>
                </thead>
                <tbody>
                  {d.lineas.map((l) => (
                    <tr key={l.id} className="border-b border-slate-100 align-top">
                      <td className="py-1 pr-2">{l.anio}</td>
                      <td className="px-1 py-1">
                        {l.tributo.nombre}
                        {l.predio && <span className="block text-xs text-slate-500">{direccionPredio(l.predio)}</span>}
                      </td>
                      <td className="px-1 py-1 text-right">{l.cuota || 'Anual'}</td>
                      <td className="py-1 pl-1 text-right font-medium">{Number(l.importe).toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-slate-400 text-base font-bold text-mar-profundo">
                    <th scope="row" colSpan={3} className="py-1.5 text-left">
                      Total descargado
                    </th>
                    <td className="whitespace-nowrap py-1.5 text-right">{soles(d.totalDeuda)}</td>
                  </tr>
                </tfoot>
              </table>

              <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 border-t border-slate-200 pt-2 text-xs">
                <dt className="text-slate-500">Derecho (TUPA DESCARGO)</dt>
                <dd>
                  {Number(d.derecho) > 0
                    ? `${soles(d.derecho)}${d.derechoCuota ? ` — ${estadoDerecho(d.derechoCuota.estado)}` : ''}`
                    : 'Sin derecho'}
                </dd>
                <dt className="text-slate-500">Emisor</dt>
                <dd>
                  {d.emisor ? `${d.emisor.nombre ?? d.emisor.usuario} (${d.emisor.usuario})` : '—'}
                </dd>
              </dl>

              {extornado && d.extorno && (
                <p className="mt-3 rounded-md border border-ladrillo/40 bg-ladrillo/5 px-3 py-2 text-xs text-ladrillo">
                  Extornado el {d.extorno.fecha ? new Date(d.extorno.fecha).toLocaleString('es-PE', { timeZone: 'America/Lima' }) : '—'}
                  {d.extorno.por && ` por ${d.extorno.por}`}. Motivo: {d.extorno.motivo}
                </p>
              )}

              <footer className="mt-4 text-center text-[10px] text-slate-500">
                Descargo de deuda conforme al motivo indicado. Las cuotas detalladas quedan dadas de baja en la cuenta corriente del contribuyente.
              </footer>
            </>
          )}
        </main>

        {d && <PanelExtorno descargo={d} derechoPagado={derechoPagado} alExtornar={setDescargo} />}
      </div>
    </div>
  )
}

// Extorno del descargo con motivo obligatorio (K4). Nunca borra: restaura cada cuota a su
// estadoAnterior y anula el derecho solo si sigue pendiente; si ya fue cobrado, el backend 409.
function PanelExtorno({ descargo, derechoPagado, alExtornar }: { descargo: Descargo; derechoPagado: boolean; alExtornar: (d: Descargo) => void }) {
  const [abierto, setAbierto] = useState(false)
  const [confirmando, setConfirmando] = useState(false)
  const [motivo, setMotivo] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [procesando, setProcesando] = useState(false)

  if (descargo.estado !== 'VIGENTE') return null

  function revisar() {
    if (motivo.trim().length < MOTIVO_EXTORNO_MIN) {
      setError(`Indica el motivo del extorno (mínimo ${MOTIVO_EXTORNO_MIN} caracteres)`)
      return
    }
    if (derechoPagado) {
      setError('El derecho ya fue cobrado: extorna antes el recibo del derecho en Caja.')
      return
    }
    setError(null)
    setConfirmando(true)
  }

  async function extornar() {
    setProcesando(true)
    setError(null)
    try {
      const data = await extornarDescargo(descargo.id, motivo.trim())
      alExtornar(data)
    } catch (err) {
      setError(mensajeError(err))
      setConfirmando(false)
    } finally {
      setProcesando(false)
    }
  }

  if (!abierto) {
    return (
      <div className="mt-3 flex justify-end print:hidden">
        <button
          type="button"
          onClick={() => setAbierto(true)}
          className="rounded-md border border-ladrillo/40 px-4 py-2 text-sm font-medium text-ladrillo hover:bg-ladrillo/5 focus-visible:outline-3 focus-visible:outline-turquesa"
        >
          <i aria-hidden="true" className="bi bi-arrow-counterclockwise mr-1" />
          Extornar descargo
        </button>
      </div>
    )
  }

  return (
    <section aria-labelledby="desc-extorno-titulo" className="mt-3 rounded-xl bg-white p-5 ring-2 ring-ladrillo/40 print:hidden">
      <h2 id="desc-extorno-titulo" className="text-sm font-bold uppercase tracking-wider text-ladrillo">
        Extornar {descargo.referencia}
      </h2>
      <p className="mt-1 text-sm text-slate-600">
        Cada una de las {descargo.lineas.length} {descargo.lineas.length === 1 ? 'cuota vuelve' : 'cuotas vuelve'} al estado que tenía antes del descargo
        {Number(descargo.derecho) > 0 ? ' y el derecho pendiente se anula' : ''}. El documento queda registrado como extornado; nada se borra.
      </p>
      {derechoPagado && (
        <p role="alert" className="mt-2 rounded-md bg-ladrillo/5 px-3 py-2 text-sm font-medium text-ladrillo">
          El derecho ya fue cobrado en Caja: extorna primero ese recibo.
        </p>
      )}
      <label htmlFor="desc-extorno-motivo" className="mt-3 block text-xs font-semibold uppercase tracking-wider text-slate-500">
        Motivo
      </label>
      <textarea
        id="desc-extorno-motivo"
        rows={2}
        maxLength={MOTIVO_EXTORNO_MAX}
        value={motivo}
        disabled={confirmando}
        onChange={(e) => setMotivo(e.target.value)}
        className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus-visible:outline-3 focus-visible:outline-turquesa disabled:bg-slate-50"
      />
      {error && (
        <p role="alert" className="mt-2 text-sm font-medium text-ladrillo">
          {error}
        </p>
      )}
      <div className="mt-3 flex flex-wrap justify-end gap-2">
        <button
          type="button"
          onClick={() => (confirmando ? setConfirmando(false) : setAbierto(false))}
          disabled={procesando}
          className="rounded-md border border-mar-profundo/30 px-4 py-2 text-sm font-medium text-mar-profundo hover:bg-mar/5 focus-visible:outline-3 focus-visible:outline-turquesa disabled:opacity-40"
        >
          {confirmando ? 'Volver' : 'Cancelar'}
        </button>
        {confirmando ? (
          <button
            type="button"
            onClick={() => void extornar()}
            disabled={procesando}
            className="rounded-md bg-ladrillo px-4 py-2 text-sm font-semibold text-white hover:brightness-110 focus-visible:outline-3 focus-visible:outline-turquesa disabled:opacity-40"
          >
            {procesando ? 'Extornando…' : 'Confirmar extorno'}
          </button>
        ) : (
          <button
            type="button"
            onClick={revisar}
            className="rounded-md bg-ladrillo px-4 py-2 text-sm font-semibold text-white hover:brightness-110 focus-visible:outline-3 focus-visible:outline-turquesa"
          >
            Extornar
          </button>
        )}
      </div>
    </section>
  )
}
