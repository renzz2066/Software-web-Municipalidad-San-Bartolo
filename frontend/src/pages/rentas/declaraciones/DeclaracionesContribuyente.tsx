import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { PageHeader } from '../../../components/layout/PageHeader'
import { useAccesos } from '../../../context/AccesosContext'
import { api } from '../../../lib/api'
import { nombreDe, useCatalogo } from '../catalogos/catalogosApi'
import { BuscadorContribuyente } from '../contribuyentes/BuscadorContribuyente'
import { ESTILO_ESTADO, ETIQUETA_ESTADO, RUTA_PERSONAS, RUTA_PREDIOS, TIPOS_PERSONA, documentoTexto, type ContribuyenteResumen } from '../contribuyentes/tipos'
import { mensajeError } from '../maestros/maestrosApi'
import {
  ESTILO_DETERMINACION,
  ETIQUETA_DETERMINACION,
  soles,
  type HojaDetalle,
  type HojaResumen,
} from './determinacionApi'
import { ESTILO_ESTADO_DJ, ETIQUETA_ESTADO_DJ, RUTA_DJ, SUB_MOTIVO_OBJECION, type DjResumen } from './djApi'
import { PestanasDj } from './PestanasDj'

// Rentas → Declaraciones Juradas (specs/rentas-pantallas-lurin-v1.md, D1): se elige al contribuyente
// y se ven (a) sus DJ presentadas, (b) sus DJ procesadas por año (HR) y (c) los predios del año elegido.
// El contribuyente y el año viven en la URL (?contribuyente=&hr=) para volver al mismo punto.

export function DeclaracionesContribuyente() {
  const navigate = useNavigate()
  const { tiene } = useAccesos()
  const [params, setParams] = useSearchParams()
  const contribuyenteId = Number(params.get('contribuyente')) || null
  const hrId = Number(params.get('hr')) || null
  const puedeRegistrar = tiene('rentas.declaraciones')

  function elegir(c: ContribuyenteResumen) {
    setParams({ contribuyente: String(c.id) })
  }

  function elegirHoja(id: number) {
    const next = new URLSearchParams(params)
    if (hrId === id) next.delete('hr')
    else next.set('hr', String(id))
    setParams(next, { replace: true })
  }

  return (
    <div className="p-4 sm:p-8">
      <div className="mx-auto max-w-content">
        <PageHeader
          titulo="Declaraciones Juradas"
          descripcion="Impuesto predial y arbitrios: inscripción, rectificación y baja por contribuyente."
          volverA={{ etiqueta: 'Rentas', ruta: '/rentas' }}
          accion={
            puedeRegistrar
              ? {
                  etiqueta: 'Nueva DJ',
                  icono: 'bi bi-file-earmark-plus',
                  to: `${RUTA_DJ}/nueva${contribuyenteId ? `?contribuyente=${contribuyenteId}` : ''}`,
                }
              : undefined
          }
        />
        <PestanasDj />

        {!contribuyenteId ? (
          <section aria-label="Elegir contribuyente" className="mt-6 rounded-panel border border-borde bg-white p-6">
            <BuscadorContribuyente id="contribuyente-dj" label="Contribuyente" alElegir={elegir} />
            <p className="mt-4 text-sm text-slate-500">
              <i aria-hidden="true" className="bi bi-info-circle mr-1" />
              Elige al contribuyente para ver sus declaraciones. Si aún no existe, regístralo en{' '}
              <Link to={RUTA_PERSONAS} className="font-medium text-mar hover:underline">
                Personas
              </Link>
              .
            </p>
          </section>
        ) : (
          <>
            <CabeceraContribuyente key={`c${contribuyenteId}`} id={contribuyenteId} alCambiar={() => setParams({})} />
            <DjPresentadas key={`d${contribuyenteId}`} contribuyenteId={contribuyenteId} alAbrir={(id) => navigate(`${RUTA_DJ}/${id}`)} />
            <DjProcesadas key={`h${contribuyenteId}`} contribuyenteId={contribuyenteId} elegida={hrId} alElegir={elegirHoja} />
            {hrId && <PrediosDeclarados key={hrId} hrId={hrId} />}
          </>
        )}
      </div>
    </div>
  )
}

function Panel({ titulo, id, children, accion }: { titulo: string; id: string; children: React.ReactNode; accion?: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="mt-6 rounded-panel border border-borde bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
        <h2 id={id} className="font-semibold text-mar-profundo">
          {titulo}
        </h2>
        {accion}
      </div>
      {children}
    </section>
  )
}

function Estado({ texto, error }: { texto?: string; error?: string | null }) {
  if (error) {
    return (
      <p role="alert" className="p-6 text-center text-sm font-medium text-ladrillo">
        {error}
      </p>
    )
  }
  return (
    <p role="status" className="p-6 text-center text-sm text-slate-500">
      {texto ?? 'Cargando…'}
    </p>
  )
}

// ---- Contribuyente elegido ----

function CabeceraContribuyente({ id, alCambiar }: { id: number; alCambiar: () => void }) {
  const [c, setC] = useState<ContribuyenteResumen | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let vivo = true
    api
      .get<ContribuyenteResumen>(`/contribuyentes/${id}`)
      .then(({ data }) => vivo && setC(data))
      .catch((err) => vivo && setError(mensajeError(err)))
    return () => {
      vivo = false
    }
  }, [id])

  if (!c) return <div className="mt-6 rounded-panel border border-borde bg-white"><Estado error={error} /></div>

  return (
    <section aria-label="Contribuyente" className="mt-6 rounded-panel border border-borde bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="font-mono text-xs text-slate-500">
            Código {c.id}
            {c.codigoLegacy && ` · SIMUN ${c.codigoLegacy}`} · {TIPOS_PERSONA.find((t) => t.value === c.tipoPersona)?.label}
          </p>
          <p className="font-serif text-lg text-mar-profundo">{c.nombreCompleto}</p>
          <p className="text-sm text-slate-600">
            <span className="font-mono">{documentoTexto(c)}</span> · {c.direccionFiscal ?? 'Sin domicilio fiscal'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className={`rounded-md px-2 py-1 text-xs font-semibold ${ESTILO_ESTADO[c.estado]}`}>{ETIQUETA_ESTADO[c.estado]}</span>
          <Link
            to={`${RUTA_PERSONAS}/${c.id}`}
            className="rounded-md px-3 py-1.5 text-sm font-medium text-mar hover:bg-slate-100 focus-visible:outline-3 focus-visible:outline-turquesa"
          >
            <i aria-hidden="true" className="bi bi-person-lines-fill mr-1" />
            Ficha
          </Link>
          <button
            type="button"
            onClick={alCambiar}
            className="rounded-md px-3 py-1.5 text-sm font-medium text-mar hover:bg-slate-100 focus-visible:outline-3 focus-visible:outline-turquesa"
          >
            <i aria-hidden="true" className="bi bi-arrow-left-right mr-1" />
            Cambiar contribuyente
          </button>
        </div>
      </div>
    </section>
  )
}

// ---- (a) DJ presentadas ----

function DjPresentadas({ contribuyenteId, alAbrir }: { contribuyenteId: number; alAbrir: (id: number) => void }) {
  const motivos = useCatalogo('MOTIVO_DJ')
  const [page, setPage] = useState(1)
  const [datos, setDatos] = useState<{ items: DjResumen[]; total: number; pageSize: number } | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let vivo = true
    api
      .get<{ items: DjResumen[]; total: number; pageSize: number }>('/declaraciones', { params: { contribuyenteId, page, pageSize: 10 } })
      .then(({ data }) => vivo && setDatos(data))
      .catch((err) => vivo && setError(mensajeError(err)))
    return () => {
      vivo = false
    }
  }, [contribuyenteId, page])

  const totalPaginas = datos ? Math.max(1, Math.ceil(datos.total / datos.pageSize)) : 1

  return (
    <Panel titulo="DJ presentadas" id="titulo-dj-presentadas">
      {!datos || error ? (
        <Estado error={error} />
      ) : datos.items.length === 0 ? (
        <p className="p-6 text-center text-sm text-slate-500">
          <i aria-hidden="true" className="bi bi-file-earmark-text mr-1" />
          Este contribuyente aún no presentó declaraciones juradas.
        </p>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <caption className="sr-only">DJ presentadas por el contribuyente</caption>
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500">
                  <th scope="col" className="px-4 py-2">N° DJ</th>
                  <th scope="col" className="px-4 py-2">Recepción</th>
                  <th scope="col" className="px-4 py-2">Motivo</th>
                  <th scope="col" className="px-4 py-2 text-right">Predios</th>
                  <th scope="col" className="px-4 py-2">Estado</th>
                </tr>
              </thead>
              <tbody>
                {datos.items.map((d) => (
                  <tr
                    key={d.id}
                    tabIndex={0}
                    onClick={() => alAbrir(d.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') alAbrir(d.id)
                    }}
                    className="cursor-pointer border-b border-slate-100 hover:bg-slate-50 focus-visible:outline-3 focus-visible:outline-turquesa"
                  >
                    <td className="whitespace-nowrap px-4 py-2 font-mono text-mar">{d.numeroTexto}</td>
                    <td className="whitespace-nowrap px-4 py-2 text-slate-600">{d.fechaPresentacion.slice(0, 10)}</td>
                    <td className="px-4 py-2">
                      {nombreDe(motivos, d.motivo)}
                      {d.subMotivo === SUB_MOTIVO_OBJECION && <span className="ml-1 text-xs text-amber-800">objeción (J09)</span>}
                    </td>
                    <td className="px-4 py-2 text-right tabular-nums">{d._count.anexos}</td>
                    <td className="px-4 py-2">
                      <span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${ESTILO_ESTADO_DJ[d.estado]}`}>{ETIQUETA_ESTADO_DJ[d.estado]}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <nav aria-label="Paginación de DJ presentadas" className="flex items-center justify-between px-4 py-2 text-sm text-slate-600">
            <span>
              {datos.total} DJ · Abre una para editarla, anularla o liquidarla.
            </span>
            {totalPaginas > 1 && (
              <span className="flex gap-1">
                <button
                  type="button"
                  onClick={() => setPage(page - 1)}
                  disabled={page <= 1}
                  className="rounded-md px-3 py-1 hover:bg-slate-100 focus-visible:outline-3 focus-visible:outline-turquesa disabled:opacity-40"
                >
                  Anterior
                </button>
                <button
                  type="button"
                  onClick={() => setPage(page + 1)}
                  disabled={page >= totalPaginas}
                  className="rounded-md px-3 py-1 hover:bg-slate-100 focus-visible:outline-3 focus-visible:outline-turquesa disabled:opacity-40"
                >
                  Siguiente
                </button>
              </span>
            )}
          </nav>
        </>
      )}
    </Panel>
  )
}

// ---- (b) DJ procesadas por año (HR) ----

function DjProcesadas({ contribuyenteId, elegida, alElegir }: { contribuyenteId: number; elegida: number | null; alElegir: (id: number) => void }) {
  const [filas, setFilas] = useState<HojaResumen[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let vivo = true
    api
      .get<HojaResumen[]>('/declaraciones/determinaciones', { params: { contribuyenteId } })
      .then(({ data }) => vivo && setFilas(data))
      .catch((err) => vivo && setError(mensajeError(err)))
    return () => {
      vivo = false
    }
  }, [contribuyenteId])

  return (
    <Panel titulo="DJ procesadas por año" id="titulo-dj-procesadas">
      {!filas || error ? (
        <Estado error={error} />
      ) : filas.length === 0 ? (
        <p className="p-6 text-center text-sm text-slate-500">
          <i aria-hidden="true" className="bi bi-journal-text mr-1" />
          Aún sin años procesados: se crean al liquidar una DJ o con la determinación anual.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <caption className="sr-only">Hojas resumen por año; elige una para ver sus predios</caption>
            <thead>
              <tr className="border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500">
                <th scope="col" className="px-4 py-2">Año</th>
                <th scope="col" className="px-4 py-2">Origen</th>
                <th scope="col" className="px-4 py-2 text-right">Predios</th>
                <th scope="col" className="px-4 py-2 text-right">Base afecta</th>
                <th scope="col" className="px-4 py-2 text-right">Impuesto anual</th>
                <th scope="col" className="px-4 py-2 text-right">Trimestral</th>
                <th scope="col" className="px-4 py-2 text-right">Emisión</th>
                <th scope="col" className="px-4 py-2 text-right">Arbitrios</th>
                <th scope="col" className="px-4 py-2">Estado</th>
              </tr>
            </thead>
            <tbody>
              {filas.map((h) => (
                <tr
                  key={h.id}
                  tabIndex={0}
                  aria-selected={elegida === h.id}
                  onClick={() => alElegir(h.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') alElegir(h.id)
                  }}
                  className={`cursor-pointer border-b border-slate-100 focus-visible:outline-3 focus-visible:outline-turquesa ${
                    elegida === h.id ? 'bg-arena-suave' : 'hover:bg-slate-50'
                  }`}
                >
                  <td className="px-4 py-2 font-serif">{h.anio}</td>
                  <td className="px-4 py-2">
                    {h.dj ? <span className="font-mono text-mar">DJ {h.dj.numeroTexto}</span> : <span className="text-slate-600">Masiva</span>}
                  </td>
                  <td className="px-4 py-2 text-right tabular-nums">{h.predios}</td>
                  <td className="px-4 py-2 text-right tabular-nums">{soles(h.baseAfecta)}</td>
                  <td className="px-4 py-2 text-right tabular-nums">{soles(h.impuesto)}</td>
                  <td className="px-4 py-2 text-right tabular-nums">{soles(Number(h.impuesto) / 4)}</td>
                  <td className="px-4 py-2 text-right tabular-nums">{soles(h.derechoEmision)}</td>
                  <td className="px-4 py-2 text-right tabular-nums">{soles(h.arbitrios)}</td>
                  <td className="px-4 py-2">
                    <span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${ESTILO_DETERMINACION[h.estado]}`}>{ETIQUETA_DETERMINACION[h.estado]}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="px-4 py-2 text-xs text-slate-500">Elige un año para ver sus predios declarados.</p>
        </div>
      )}
    </Panel>
  )
}

// ---- (c) Predios declarados del año ----

function PrediosDeclarados({ hrId }: { hrId: number }) {
  const navigate = useNavigate()
  const usos = useCatalogo('USO_PREDIO')
  const [hoja, setHoja] = useState<HojaDetalle | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let vivo = true
    api
      .get<HojaDetalle>(`/declaraciones/determinaciones/${hrId}`)
      .then(({ data }) => vivo && setHoja(data))
      .catch((err) => vivo && setError(mensajeError(err)))
    return () => {
      vivo = false
    }
  }, [hrId])

  const abrir = (dpId: number) => navigate(`${RUTA_DJ}/declaracion-predial/${hrId}/${dpId}`)

  return (
    <Panel
      titulo={hoja ? `Predios declarados ${hoja.anio}${hoja.dj ? ` · DJ ${hoja.dj.numeroTexto}` : ' · masiva'}` : 'Predios declarados'}
      id="titulo-predios-declarados"
    >
      {!hoja || error ? (
        <Estado error={error} />
      ) : hoja.predios.length === 0 ? (
        <p className="p-6 text-center text-sm text-slate-500">Este año no tiene predios.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[880px] text-left text-sm">
            <caption className="sr-only">Predios del año; abre uno para ver su declaración predial</caption>
            <thead>
              <tr className="border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500">
                <th scope="col" className="px-4 py-2">Predio</th>
                <th scope="col" className="px-4 py-2">Origen</th>
                <th scope="col" className="px-4 py-2">Tipo</th>
                <th scope="col" className="px-4 py-2 text-right">% prop.</th>
                <th scope="col" className="px-4 py-2">Uso</th>
                <th scope="col" className="px-4 py-2 text-right">Autoavalúo</th>
                <th scope="col" className="px-4 py-2 text-right">Valor afecto</th>
                <th scope="col" className="px-4 py-2 text-right">Arbitrios</th>
                <th scope="col" className="px-4 py-2">Ubicación</th>
              </tr>
            </thead>
            <tbody>
              {hoja.predios.map((p) => (
                <tr
                  key={p.id}
                  tabIndex={0}
                  onClick={() => abrir(p.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') abrir(p.id)
                  }}
                  className="cursor-pointer border-b border-slate-100 hover:bg-slate-50 focus-visible:outline-3 focus-visible:outline-turquesa"
                >
                  <td className="whitespace-nowrap px-4 py-2 font-mono text-mar">
                    <Link to={`${RUTA_PREDIOS}/${p.predioId}`} onClick={(e) => e.stopPropagation()} className="hover:underline">
                      #{p.predioId}
                    </Link>
                    {p.codigo && <span className="block text-xs text-slate-500">SIMUN {p.codigo}</span>}
                  </td>
                  <td className="px-4 py-2">
                    <span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${p.declarado ? 'bg-ok-fondo text-ok' : 'bg-slate-100 text-slate-600'}`}>
                      {p.declarado ? 'Declarado' : 'Automático'}
                    </span>
                    <span className="block text-xs text-slate-500">{p.origen}</span>
                  </td>
                  <td className="px-4 py-2">{p.tipo === 'RUSTICO' ? 'Rústico' : 'Urbano'}</td>
                  <td className="px-4 py-2 text-right tabular-nums">{Number(p.porcentaje).toFixed(2)}</td>
                  <td className="px-4 py-2">{p.uso ? nombreDe(usos, p.uso) : '—'}</td>
                  <td className="px-4 py-2 text-right tabular-nums">
                    {p.error ? (
                      <span className="text-ladrillo" title={p.error}>Sin valorizar</span>
                    ) : p.autoavaluo === null && !p.afectoPredial ? (
                      <span className="text-slate-500" title="No era titular al 1 de enero (J10)">No afecto</span>
                    ) : (
                      soles(p.autoavaluo)
                    )}
                  </td>
                  <td className="px-4 py-2 text-right tabular-nums">{soles(p.valorAfecto)}</td>
                  <td className="px-4 py-2 text-right tabular-nums">{soles(p.arbitrios)}</td>
                  <td className="px-4 py-2 text-slate-600">{p.direccion ?? p.nombre ?? '—'}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="text-sm">
                <td colSpan={5} className="px-4 py-2 text-xs text-slate-500">
                  {hoja.predios.length} predio{hoja.predios.length === 1 ? '' : 's'} · Declarado = vino en la DJ de este año; Automático = copiado del año anterior.
                </td>
                {(['autoavaluo', 'valorAfecto', 'arbitrios'] as const).map((k) => (
                  <td key={k} className="px-4 py-2 text-right font-semibold tabular-nums">
                    {soles(hoja.predios.reduce((s, p) => s + Number(p[k] ?? 0), 0))}
                  </td>
                ))}
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </Panel>
  )
}
