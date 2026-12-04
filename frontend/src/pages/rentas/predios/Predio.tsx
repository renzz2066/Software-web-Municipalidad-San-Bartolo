import { useEffect, useState } from 'react'
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom'
import { PageHeader } from '../../../components/layout/PageHeader'
import { api } from '../../../lib/api'
import { CLASIFICACIONES, COMPONENTES_CORTOS, ESTADOS_CONSERVACION, MATERIALES, etiqueta } from '../catalogosConstruccion'
import { RUTA_PERSONAS, RUTA_PREDIOS } from '../contribuyentes/tipos'
import { RUTA_DJ } from '../declaraciones/djApi'
import { nombreDe, useCatalogo } from '../catalogos/catalogosApi'
import { mensajeError } from '../maestros/maestrosApi'
import { BeneficiosPredio } from './BeneficiosPredio'
import { MaestroPredio } from './MaestroPredio'
import { MultaDJ } from './MultaDJ'
import { PersonasPredio } from './PersonasPredio'
import { direccion, etiquetaMotivo, type PredioApi } from './tipos'

// Detalle del predio: maestro (Fase 3: identificación, linderos, arbitrios, beneficios), titulares y
// personas por año, construcción e historial de DDJJ. Ubicación, área y construcción entran por una DJ.

export function Predio() {
  const { id } = useParams()
  // R2 (specs/rentas-pantallas-lurin-v1.md): vuelve a la persona si se llegó desde su ficha
  // (?persona=<id>); si no, a la lista de Predios.
  const [params] = useSearchParams()
  const desdePersona = params.get('persona')
  const [predio, setPredio] = useState<PredioApi | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [recarga, setRecarga] = useState(0)
  const condiciones = useCatalogo('CONDICION_PROPIEDAD')

  useEffect(() => {
    let cancelled = false
    async function cargar() {
      try {
        const { data } = await api.get<PredioApi>(`/predios/${id}`)
        if (!cancelled) setPredio(data)
      } catch (err) {
        if (!cancelled) setError(mensajeError(err))
      }
    }
    void cargar()
    return () => {
      cancelled = true
    }
  }, [id, recarga])

  // "Personas asociadas" de la lista de Predios abre la ficha en esa sección (#personas).
  const { hash } = useLocation()
  const cargado = predio !== null
  useEffect(() => {
    if (cargado && hash) document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start' })
  }, [cargado, hash])

  const origen = desdePersona ? predio?.contribuyentes.find((t) => String(t.contribuyente.id) === desdePersona)?.contribuyente : undefined
  const activo = predio?.estado !== 'BAJA'
  // La DJ presentada (v2) es de una persona: rectificación, venta y baja las presenta el titular principal.
  const principal = predio?.contribuyentes.find((t) => t.esPrincipal)?.contribuyente.id ?? predio?.contribuyentes[0]?.contribuyente.id

  return (
    <div className="p-4 sm:p-8">
      <div className="mx-auto max-w-content">
        <PageHeader
          titulo={predio ? (predio.nombre ?? predio.direccion?.direccion ?? direccion(predio)) : 'Predio'}
          volverA={
            desdePersona
              ? { etiqueta: origen?.nombreCompleto ?? 'Ficha de la persona', ruta: `${RUTA_PERSONAS}/${desdePersona}` }
              : { etiqueta: 'Predios', ruta: RUTA_PREDIOS }
          }
        />

        {error ? (
          <p role="alert" className="mt-6 rounded-panel border border-borde bg-white p-8 text-center text-sm font-medium text-ladrillo">
            {error}
          </p>
        ) : !predio ? (
          <p role="status" className="mt-6 text-center text-sm text-slate-500">
            Cargando predio…
          </p>
        ) : (
          <>
            <div className="mt-4 rounded-panel border border-borde bg-white p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="font-mono text-xs text-slate-500">
                    Predio #{predio.id}
                    {predio.codigoLegacy && ` · SIMUN ${predio.codigoLegacy}`}
                    {predio.codigoCatastro && ` · Catastro ${predio.codigoCatastro}`}
                    {predio.tipo === 'RUSTICO' && ' · Rústico'}
                  </p>
                  {predio.nombre && predio.direccion && <p className="text-sm text-slate-600">{predio.direccion.direccion}</p>}
                  <p className="text-sm text-slate-600">
                    {predio.zona ? `Zona ${predio.zona.codigo} · ` : ''}Uso {predio.usoPredio ?? '—'} · Terreno {predio.areaTerreno ?? '—'} m² ·
                    Construido {predio.areaConstruida ?? '—'} m²
                  </p>
                  {!activo && (
                    <p className="mt-2 inline-block rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">DADO DE BAJA</p>
                  )}
                </div>
                {activo && (
                  <div className="flex flex-wrap gap-2">
                    {(['RECTIFICACION', 'COMPRA', 'VENTA', 'BAJA'] as const).map((m) => (
                      <Link
                        key={m}
                        to={`${RUTA_DJ}/nueva?predio=${predio.id}&motivo=${m}${m !== 'COMPRA' && principal ? `&contribuyente=${principal}` : ''}`}
                        className={`rounded-md px-3 py-1.5 text-sm font-medium focus-visible:outline-3 focus-visible:outline-turquesa ${
                          m === 'RECTIFICACION'
                            ? 'bg-mar-profundo text-white hover:brightness-110'
                            : 'border border-mar-profundo/30 text-mar-profundo hover:bg-mar/5'
                        }`}
                      >
                        DJ {etiquetaMotivo(m).toLowerCase()}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <Seccion titulo="Titulares">
              {predio.contribuyentes.length === 0 ? (
                <Vacio texto="Sin titulares vigentes." />
              ) : (
                <ul className="divide-y divide-slate-100">
                  {predio.contribuyentes.map((t) => (
                    <li key={t.contribuyente.id} className="flex items-center justify-between px-4 py-3 text-sm">
                      <Link to={`${RUTA_PERSONAS}/${t.contribuyente.id}`} className="font-medium text-mar-profundo hover:underline">
                        {t.contribuyente.nombreCompleto}
                        <span className="ml-2 font-mono text-xs text-slate-500">
                          {t.contribuyente.tipoDoc} {t.contribuyente.numDoc}
                        </span>
                      </Link>
                      <span className="text-right">
                        <span className="font-semibold">{Number(t.porcentaje)}%</span>
                        {t.condicion && <span className="block text-xs text-slate-500">{nombreDe(condiciones, t.condicion)}</span>}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Seccion>

            <Seccion id="personas" titulo="Personas asociadas por año">
              <PersonasPredio predioId={predio.id} recarga={recarga} />
            </Seccion>

            <Seccion titulo="Datos del predio">
              <MaestroPredio predio={predio} editable={activo} alCambiar={() => setRecarga((r) => r + 1)} />
            </Seccion>

            <Seccion titulo="Inafectación y exoneración">
              <BeneficiosPredio predioId={predio.id} beneficios={predio.beneficios ?? []} editable={activo} alCambiar={() => setRecarga((r) => r + 1)} />
            </Seccion>

            <Seccion titulo="Construcción">
              {predio.pisos.length === 0 ? (
                <Vacio texto="Terreno sin construcción declarada." />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[720px] text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500">
                        <th scope="col" className="px-4 py-2">Nivel</th>
                        <th scope="col" className="px-4 py-2">Año</th>
                        <th scope="col" className="px-4 py-2">Clasificación</th>
                        <th scope="col" className="px-4 py-2">Material</th>
                        <th scope="col" className="px-4 py-2">Conservación</th>
                        <th scope="col" className="px-4 py-2" title={COMPONENTES_CORTOS.join(', ')}>
                          Categorías
                        </th>
                        <th scope="col" className="px-4 py-2 text-right">Área m²</th>
                      </tr>
                    </thead>
                    <tbody>
                      {predio.pisos.map((p) => (
                        <tr key={p.id} className="border-b border-slate-100">
                          <td className="px-4 py-2">{p.nivel}</td>
                          <td className="px-4 py-2">{p.anioConstruccion ?? '—'}</td>
                          <td className="px-4 py-2">{etiqueta(CLASIFICACIONES, p.clasificacion)}</td>
                          <td className="px-4 py-2">{etiqueta(MATERIALES, p.material)}</td>
                          <td className="px-4 py-2">{etiqueta(ESTADOS_CONSERVACION, p.estadoConservacion)}</td>
                          <td className="px-4 py-2 font-mono tracking-widest">{p.categorias ?? '—'}</td>
                          <td className="px-4 py-2 text-right">{p.areaConstruida}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {predio.otrasInstalaciones.length > 0 && (
                <ul className="border-t border-slate-100 px-4 py-3 text-sm text-slate-600">
                  {predio.otrasInstalaciones.map((o) => (
                    <li key={o.id}>
                      {o.descripcion}
                      {o.cantidad && ` · ${o.cantidad} ${o.unidad ?? ''}`}
                    </li>
                  ))}
                </ul>
              )}
            </Seccion>

            <Seccion titulo="Historial de declaraciones juradas">
              {!predio.declaraciones?.length ? (
                <Vacio texto="Sin declaraciones." />
              ) : (
                <ol className="divide-y divide-slate-100">
                  {predio.declaraciones.map((dj) => (
                    <li key={dj.id} className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-3 text-sm">
                      <span>
                        <span className="font-semibold text-mar-profundo">{etiquetaMotivo(dj.motivo)}</span>
                        <span className="text-slate-500"> · año {dj.anio} · por {dj.contribuyente.nombreCompleto}</span>
                        {dj.observacion && <span className="block text-xs text-slate-500">{dj.observacion}</span>}
                        {dj.extemporanea && <MultaDJ dj={dj} alCambiar={() => setRecarga((r) => r + 1)} />}
                      </span>
                      <span className="font-mono text-xs text-slate-500">
                        DJ {dj.id} · {dj.fecha.slice(0, 10)}
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </Seccion>
          </>
        )}
      </div>
    </div>
  )
}

function Seccion({ id, titulo, children }: { id?: string; titulo: string; children: React.ReactNode }) {
  return (
    <section id={id} className="mt-6 scroll-mt-4 rounded-panel border border-borde bg-white" aria-label={titulo}>
      <h2 className="border-b border-slate-100 px-4 py-3 font-semibold text-mar-profundo">{titulo}</h2>
      {children}
    </section>
  )
}

function Vacio({ texto }: { texto: string }) {
  return <p className="p-6 text-center text-sm text-slate-500">{texto}</p>
}
