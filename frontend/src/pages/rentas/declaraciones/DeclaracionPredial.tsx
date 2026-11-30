import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { PageHeader } from '../../../components/layout/PageHeader'
import { api } from '../../../lib/api'
import { CLASIFICACIONES, COMPONENTES_CORTOS, ESTADOS_CONSERVACION, MATERIALES, etiqueta } from '../catalogosConstruccion'
import { nombreDe, useCatalogo } from '../catalogos/catalogosApi'
import { RUTA_PREDIOS } from '../contribuyentes/tipos'
import { mensajeError } from '../maestros/maestrosApi'
import { soles, type HojaDetalle } from './determinacionApi'
import { RUTA_DJ } from './djApi'

// Declaración predial de un predio en un año, en solo lectura (specs/rentas-pantallas-lurin-v1.md, D2):
// lo declarado que usó la determinación (DeterminacionPredio.datos) y su valorización.

type Pestana = 'niveles' | 'obras' | 'usos' | 'rusticos'

export function DeclaracionPredial() {
  const { hrId, dpId } = useParams()
  const [hoja, setHoja] = useState<HojaDetalle | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pestana, setPestana] = useState<Pestana>('niveles')
  const condiciones = useCatalogo('CONDICION_PROPIEDAD')
  const usos = useCatalogo('USO_PREDIO')
  const subUsos = useCatalogo('SUB_USO_PREDIO')
  const frecuencias = useCatalogo('FRECUENCIA_BARRIDO')
  const parques = useCatalogo('UBICACION_PARQUE')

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

  const p = hoja?.predios.find((x) => String(x.id) === dpId)
  const volver = hoja
    ? { etiqueta: 'Declaraciones Juradas', ruta: `${RUTA_DJ}?contribuyente=${hoja.contribuyenteId}&hr=${hoja.id}` }
    : { etiqueta: 'Declaraciones Juradas', ruta: RUTA_DJ }

  if (error || (hoja && !p)) {
    return (
      <div className="p-4 sm:p-8">
        <div className="mx-auto max-w-content">
          <PageHeader titulo="Declaración predial" volverA={volver} />
          <p role="alert" className="mt-6 rounded-panel border border-borde bg-white p-8 text-center text-sm font-medium text-ladrillo">
            {error ?? 'Este predio no está en la hoja resumen.'}
          </p>
        </div>
      </div>
    )
  }
  if (!hoja || !p) {
    return (
      <p role="status" className="p-8 text-center text-sm text-slate-500">
        Cargando declaración predial…
      </p>
    )
  }

  const d = p.datos.declarado
  const m = p.datos.maestro
  const rustico = p.tipo === 'RUSTICO'
  const pestanas: { id: Pestana; texto: string; cantidad: number; oculta?: boolean }[] = [
    { id: 'niveles', texto: 'Niveles de construcción', cantidad: d.niveles.length },
    { id: 'obras', texto: 'Obras complementarias', cantidad: d.obras.length },
    { id: 'usos', texto: 'Usos del predio', cantidad: d.usos.length },
    { id: 'rusticos', texto: 'Aranceles rústicos', cantidad: d.rusticos.length, oculta: !rustico },
  ]

  return (
    <div className="p-4 sm:p-8">
      <div className="mx-auto max-w-content">
        <PageHeader
          titulo={`Declaración predial ${hoja.anio}`}
          descripcion={p.direccion ?? p.nombre ?? `Predio #${p.predioId}`}
          volverA={volver}
        />

        <section aria-label="Cabecera" className="mt-4 rounded-panel border border-borde bg-white p-4">
          <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-4">
            <Dato etiqueta="Predio">
              <Link to={`${RUTA_PREDIOS}/${p.predioId}`} className="font-mono text-mar hover:underline">
                #{p.predioId}
              </Link>
              {p.codigo && <span className="ml-1 font-mono text-xs text-slate-500">SIMUN {p.codigo}</span>}
            </Dato>
            <Dato etiqueta="Tipo">{rustico ? 'Rústico' : 'Urbano'}</Dato>
            <Dato etiqueta="Origen">
              {p.declarado ? 'Declarado' : 'Automático'} <span className="text-xs text-slate-500">({p.origen})</span>
            </Dato>
            <Dato etiqueta="Hoja resumen">{hoja.dj ? `DJ ${hoja.dj.numeroTexto}` : 'Masiva'}</Dato>
            <Dato etiqueta="Condición">{p.condicion ? nombreDe(condiciones, p.condicion) : '—'}</Dato>
            <Dato etiqueta="% de propiedad">{Number(p.porcentaje).toFixed(2)}</Dato>
            <Dato etiqueta="Uso">{p.uso ? nombreDe(usos, p.uso) : '—'}</Dato>
            <Dato etiqueta="Afecto al predial">{p.afectoPredial ? 'Sí' : 'No (no era titular al 1 de enero)'}</Dato>
          </dl>
        </section>

        <section aria-label="Ubicación y arbitrios" className="mt-4 rounded-panel border border-borde bg-white p-4">
          <h2 className="font-semibold text-mar-profundo">Ubicación y parámetros de arbitrios</h2>
          <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-4">
            <Dato etiqueta="Zona">{p.zona ?? '—'}</Dato>
            <Dato etiqueta="Urbanización">{p.urbanizacion ?? '—'}</Dato>
            <Dato etiqueta="Vía">{p.via ?? '—'}</Dato>
            <Dato etiqueta="Arancel x m²">{p.datos.arancel ? soles(p.datos.arancel) : '—'}</Dato>
            <Dato etiqueta="Frecuencia de barrido">{m.frecuenciaBarrido ? nombreDe(frecuencias, m.frecuenciaBarrido) : '—'}</Dato>
            <Dato etiqueta="Ubicación de parques">{m.ubicacionParque ? nombreDe(parques, m.ubicacionParque) : '—'}</Dato>
            <Dato etiqueta="Frontis (ml)">{m.frontis ?? '—'}</Dato>
            <Dato etiqueta="Exoneración">{Number(p.exoneracion) > 0 ? `${Number(p.exoneracion).toFixed(2)} %` : 'Ninguna'}</Dato>
          </dl>
        </section>

        <section aria-label="Detalle declarado" className="mt-4 rounded-panel border border-borde bg-white">
          <div role="tablist" aria-label="Detalle del predio" className="flex flex-wrap gap-1 border-b border-slate-100 px-2 pt-2">
            {pestanas
              .filter((t) => !t.oculta)
              .map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  id={`tab-${t.id}`}
                  aria-selected={pestana === t.id}
                  aria-controls={`panel-${t.id}`}
                  onClick={() => setPestana(t.id)}
                  className={`-mb-px rounded-t-md border px-3 py-2 text-sm font-medium focus-visible:outline-3 focus-visible:outline-turquesa ${
                    pestana === t.id ? 'border-slate-200 border-b-white bg-white text-mar-profundo' : 'border-transparent text-slate-600 hover:text-mar-profundo'
                  }`}
                >
                  {t.texto} <span className="text-xs text-slate-500">({t.cantidad})</span>
                </button>
              ))}
          </div>
          <div role="tabpanel" id={`panel-${pestana}`} aria-labelledby={`tab-${pestana}`} className="overflow-x-auto">
            {pestana === 'niveles' && <Niveles datos={p.datos} />}
            {pestana === 'obras' && <Obras datos={p.datos} />}
            {pestana === 'usos' && (
              <Tabla
                vacio="Sin usos declarados."
                columnas={['Uso', 'Sub-uso', 'Área m²', 'Frontis', '% part.', 'Inicio', 'Fin']}
                derecha={[2, 3, 4]}
                filas={d.usos.map((u) => [
                  `${nombreDe(usos, u.uso)}${u.predominante ? ' (predominante)' : ''}`,
                  u.subUso ? nombreDe(subUsos, u.subUso) : '—',
                  u.area.toFixed(2),
                  u.frontis?.toFixed(2) ?? '—',
                  u.participacion?.toFixed(2) ?? '—',
                  u.fechaInicio?.slice(0, 10) ?? '—',
                  u.fechaFin?.slice(0, 10) ?? '—',
                ])}
              />
            )}
            {pestana === 'rusticos' && (
              <Tabla
                vacio="Sin aranceles rústicos."
                columnas={['Categoría', 'Clasificación', 'Hectáreas']}
                derecha={[2]}
                filas={d.rusticos.map((r) => [r.categoria, r.clasificacion ?? '—', r.hectareas.toFixed(4)])}
              />
            )}
          </div>
        </section>

        <section aria-label="Valorización" className="mt-4 rounded-panel border border-borde bg-white p-4">
          <h2 className="font-semibold text-mar-profundo">Valorización del año</h2>
          {p.error && (
            <p role="alert" className="mt-2 text-sm font-medium text-ladrillo">
              {p.error}
            </p>
          )}
          <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-4">
            <Dato etiqueta="Área de terreno">{d.areaTerreno.toFixed(2)} m²</Dato>
            <Dato etiqueta="Área común">{d.areaComun !== null ? `${d.areaComun.toFixed(2)} m²` : '—'}</Dato>
            <Dato etiqueta="Valor del terreno" monto>{soles(p.terreno)}</Dato>
            <Dato etiqueta="Valor de construcción" monto>{soles(p.construccion)}</Dato>
            <Dato etiqueta="Obras complementarias" monto>{soles(p.obras)}</Dato>
            <Dato etiqueta="Autoavalúo" monto>{soles(p.autoavaluo)}</Dato>
            <Dato etiqueta="Valor afecto" monto>{soles(p.valorAfecto)}</Dato>
            <Dato etiqueta="Arbitrios del año" monto>{soles(p.arbitrios)}</Dato>
          </dl>
        </section>
      </div>
    </div>
  )
}

function Dato({ etiqueta, children, monto }: { etiqueta: string; children: React.ReactNode; monto?: boolean }) {
  return (
    <div>
      <dt className="text-xs font-semibold uppercase tracking-wider text-slate-500">{etiqueta}</dt>
      <dd className={`mt-0.5 ${monto ? 'font-serif tabular-nums text-mar-profundo' : 'text-slate-700'}`}>{children}</dd>
    </div>
  )
}

function Tabla({ columnas, filas, derecha = [], vacio, pie }: { columnas: string[]; filas: React.ReactNode[][]; derecha?: number[]; vacio: string; pie?: React.ReactNode }) {
  if (filas.length === 0) return <p className="p-6 text-center text-sm text-slate-500">{vacio}</p>
  return (
    <table className="w-full min-w-[720px] text-left text-sm">
      <thead>
        <tr className="border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500">
          {columnas.map((c, i) => (
            <th key={c} scope="col" className={`px-4 py-2 ${derecha.includes(i) ? 'text-right' : ''}`}>
              {c}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {filas.map((f, j) => (
          <tr key={j} className="border-b border-slate-100">
            {f.map((celda, i) => (
              <td key={i} className={`px-4 py-2 ${derecha.includes(i) ? 'text-right tabular-nums' : ''}`}>
                {celda}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
      {pie && <tfoot>{pie}</tfoot>}
    </table>
  )
}

// Niveles declarados junto a su valorización (misma posición en las dos listas).
function Niveles({ datos }: { datos: HojaDetalle['predios'][number]['datos'] }) {
  const niveles = datos.declarado.niveles
  const total = datos.niveles.reduce((s, v) => s + Number(v.valor), 0)
  return (
    <Tabla
      vacio="Terreno sin construcción declarada."
      columnas={['Nivel', 'Año', 'Clasificación', 'Material', 'Conservación', 'Categorías', 'Área propia', 'Área común', 'Valor unit.', 'Incr. %', 'Deprec. %', 'Valor']}
      derecha={[6, 7, 8, 9, 10, 11]}
      filas={niveles.map((n, i) => {
        const v = datos.niveles[i]
        return [
          n.nivel,
          n.anioConstruccion ?? '—',
          etiqueta(CLASIFICACIONES, n.clasificacion),
          etiqueta(MATERIALES, n.material),
          etiqueta(ESTADOS_CONSERVACION, n.estadoConservacion),
          <span key="c" className="font-mono tracking-widest" title={COMPONENTES_CORTOS.join(', ')}>
            {n.categorias}
          </span>,
          n.areaPropia.toFixed(2),
          n.areaComun?.toFixed(2) ?? '—',
          v ? soles(v.valorUnitario) : '—',
          v?.incremento ?? '—',
          v?.depreciacion ?? '—',
          v ? soles(v.valor) : '—',
        ]
      })}
      pie={
        <tr>
          <td colSpan={11} className="px-4 py-2 text-right text-xs font-semibold uppercase tracking-wider text-slate-500">
            Total construcción
          </td>
          <td className="px-4 py-2 text-right font-semibold tabular-nums">{soles(total)}</td>
        </tr>
      }
    />
  )
}

function Obras({ datos }: { datos: HojaDetalle['predios'][number]['datos'] }) {
  const valorizadas = datos.obras ?? []
  const total = valorizadas.reduce((s, v) => s + Number(v.valor), 0)
  return (
    <Tabla
      vacio="Sin obras complementarias."
      columnas={['Código', 'Descripción', 'Año', 'Material', 'Conservación', 'Cantidad', 'Valor unit.', 'Factor', 'Deprec. %', 'Valor']}
      derecha={[5, 6, 7, 8, 9]}
      filas={datos.declarado.obras.map((o, i) => {
        const v = valorizadas[i]
        return [
          o.codigo ?? '—',
          o.descripcion,
          o.anioConstruccion ?? '—',
          o.material ? etiqueta(MATERIALES, o.material) : '—',
          o.estadoConservacion ? etiqueta(ESTADOS_CONSERVACION, o.estadoConservacion) : '—',
          o.cantidad,
          v?.valorUnitario ? soles(v.valorUnitario) : o.valorDeclarado !== null ? 'Declarado' : '—',
          v?.factor ?? '—',
          v?.depreciacion ?? '—',
          v ? soles(v.valor) : soles(o.valorDeclarado),
        ]
      })}
      pie={
        valorizadas.length > 0 ? (
          <tr>
            <td colSpan={9} className="px-4 py-2 text-right text-xs font-semibold uppercase tracking-wider text-slate-500">
              Total obras
            </td>
            <td className="px-4 py-2 text-right font-semibold tabular-nums">{soles(total)}</td>
          </tr>
        ) : undefined
      }
    />
  )
}
