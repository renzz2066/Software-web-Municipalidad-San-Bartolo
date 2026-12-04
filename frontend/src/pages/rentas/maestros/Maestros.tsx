import { useCallback, useEffect, useMemo, useState } from 'react'
import { PageHeader } from '../../../components/layout/PageHeader'
import { api } from '../../../lib/api'
import { useCatalogo } from '../catalogos/catalogosApi'
import { CLASIFICACIONES, CONCEPTOS_ARBITRIO, ESTADOS_CONSERVACION, MATERIALES } from '../catalogosConstruccion'
import { Catalogo } from './Catalogo'
import { CatalogosV2 } from './CatalogosV2'
import { RUTA_DIRECCIONES } from '../direcciones/direccionesApi'
import { FormFraccionamiento } from './FormFraccionamiento'
import { TablaEditable, type Columna } from './TablaEditable'
import { mensajeError, type ResumenAnio, type Urbanizacion, type Via, type Zona } from './maestrosApi'

// Maestros de Rentas (specs/rentas-nucleo-v1.md, C4): parámetros por año + ubicación.
// Feriados y fraccionamiento: specs/rentas-valores-v1.md (decisiones 2 y 3).
// Fiscalizadores e infracciones: specs/rentas-fiscalizacion-v1.md (decisiones 2 y 5).
// Catálogos y reglas de la muni: specs/rentas-nucleo-v2.md (Fase 0). Tarifas por criterio (L07) y
// aranceles rústicos (V07): Fase 5. Incremento por pisos (V03) y obras complementarias (V05): Fase 7.

const ANIO_ACTUAL = new Date().getFullYear()
const ANIOS = Array.from({ length: 8 }, (_, i) => ANIO_ACTUAL + 1 - i)

const PESTANAS = [
  { id: 'uit', titulo: 'UIT' },
  { id: 'escala', titulo: 'Escala predial' },
  { id: 'aranceles', titulo: 'Aranceles' },
  { id: 'rusticos', titulo: 'Aranceles rústicos' },
  { id: 'valores', titulo: 'Valores unitarios' },
  { id: 'obras', titulo: 'Obras complementarias' },
  { id: 'depreciacion', titulo: 'Depreciación' },
  { id: 'tarifas', titulo: 'Tarifas arbitrios' },
  { id: 'mora', titulo: 'TIM / IPM' },
  { id: 'fraccionamiento', titulo: 'Fraccionamiento' },
  { id: 'feriados', titulo: 'Feriados' },
  { id: 'fiscalizacion', titulo: 'Fiscalización' },
  { id: 'ubicacion', titulo: 'Ubicación' },
  { id: 'catalogos', titulo: 'Catálogos y reglas' },
] as const

type PestanaId = (typeof PESTANAS)[number]['id']

const COMPONENTES = [
  ['MUROS_COLUMNAS', 'Muros y columnas'],
  ['TECHOS', 'Techos'],
  ['PISOS', 'Pisos'],
  ['PUERTAS_VENTANAS', 'Puertas y ventanas'],
  ['REVESTIMIENTOS', 'Revestimientos'],
  ['BANOS', 'Baños'],
  ['INSTALACIONES', 'Instalaciones eléctricas y sanitarias'],
].map(([value, label]) => ({ value, label }))

const CATEGORIAS = 'ABCDEFGHI'.split('').map((c) => ({ value: c, label: c }))

const COL_ESCALA: Columna[] = [
  { key: 'tramo', label: 'Tramo', tipo: 'numero', decimales: 0 },
  { key: 'desdeUit', label: 'Desde (UIT)', tipo: 'numero' },
  { key: 'hastaUit', label: 'Hasta (UIT)', tipo: 'numero', opcional: true, placeholder: 'Sin tope' },
  { key: 'tasa', label: 'Tasa (%)', tipo: 'numero', decimales: 4 },
]

const COL_RUSTICOS: Columna[] = [
  { key: 'categoria', label: 'Categoría', tipo: 'texto' },
  { key: 'clasificacion', label: 'Clasificación de tierras', tipo: 'texto', opcional: true, placeholder: 'Cualquiera' },
  { key: 'valorHa', label: 'Arancel (S/ por ha)', tipo: 'numero' },
]

// V05: valores unitarios de obras complementarias (Reglamento Nacional de Tasaciones), por unidad.
const COL_OBRAS: Columna[] = [
  { key: 'codigo', label: 'Código', tipo: 'texto' },
  { key: 'descripcion', label: 'Descripción', tipo: 'texto' },
  { key: 'unidad', label: 'Unidad', tipo: 'texto', placeholder: 'm2, ml, m3, und' },
  { key: 'valor', label: 'Valor (S/ por unidad)', tipo: 'numero' },
]

// L07: sobre qué se cobra la tasa anual de cada concepto.
const UNIDADES = [
  { value: 'PREDIO', label: 'Por predio' },
  { value: 'M2', label: 'Por m² del uso' },
  { value: 'ML', label: 'Por metro de frontis' },
]

const COL_VALORES: Columna[] = [
  { key: 'componente', label: 'Componente', tipo: 'select', opciones: COMPONENTES },
  { key: 'categoria', label: 'Categoría', tipo: 'select', opciones: CATEGORIAS },
  { key: 'valor', label: 'Valor (S/ por m²)', tipo: 'numero' },
]

const COL_DEPRECIACION: Columna[] = [
  { key: 'clasificacion', label: 'Clasificación', tipo: 'select', opciones: CLASIFICACIONES },
  { key: 'material', label: 'Material', tipo: 'select', opciones: MATERIALES },
  { key: 'antiguedadHasta', label: 'Antigüedad hasta (años)', tipo: 'numero', decimales: 0 },
  { key: 'estadoConservacion', label: 'Conservación', tipo: 'select', opciones: ESTADOS_CONSERVACION },
  { key: 'porcentaje', label: 'Depreciación (%)', tipo: 'numero' },
]

const COL_FERIADOS: Columna[] = [
  { key: 'fecha', label: 'Fecha', tipo: 'fecha' },
  { key: 'descripcion', label: 'Descripción', tipo: 'texto' },
]

const COL_INFRACCIONES: Columna[] = [
  { key: 'codigo', label: 'Código (art.num)', tipo: 'texto', placeholder: '176.1' },
  { key: 'descripcion', label: 'Infracción', tipo: 'texto' },
  {
    key: 'base',
    label: 'Base',
    tipo: 'select',
    opciones: [
      { value: 'UIT', label: '% de la UIT' },
      { value: 'TRIBUTO_OMITIDO', label: '% del tributo omitido' },
    ],
  },
  { key: 'porcentajeNatural', label: '% persona natural', tipo: 'numero' },
  { key: 'porcentajeJuridica', label: '% persona jurídica', tipo: 'numero' },
]

const COL_MORA: Columna[] = [
  { key: 'vigenciaDesde', label: 'Vigente desde', tipo: 'fecha' },
  { key: 'valor', label: 'Valor', tipo: 'numero', decimales: 5 },
  { key: 'ordenanza', label: 'Norma', tipo: 'texto', opcional: true },
]

export function Maestros() {
  const [anio, setAnio] = useState(ANIO_ACTUAL)
  const [pestana, setPestana] = useState<PestanaId>('uit')
  const [resumen, setResumen] = useState<ResumenAnio | null>(null)
  const [zonas, setZonas] = useState<Zona[]>([])
  const [urbs, setUrbs] = useState<Urbanizacion[]>([])
  const [vias, setVias] = useState<Via[]>([])
  const [error, setError] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [refreshKey, setRefreshKey] = useState(0)
  const refrescar = useCallback(() => setRefreshKey((k) => k + 1), [])

  useEffect(() => {
    let cancelled = false
    async function cargar() {
      setError(null)
      try {
        const [r, z, u, v] = await Promise.all([
          api.get<ResumenAnio>(`/rentas/maestros/resumen/${anio}`),
          api.get<Zona[]>('/rentas/maestros/zonas'),
          api.get<Urbanizacion[]>('/rentas/maestros/urbanizaciones'),
          api.get<Via[]>('/rentas/maestros/vias'),
        ])
        if (cancelled) return
        setResumen(r.data)
        setZonas(z.data)
        setUrbs(u.data)
        setVias(v.data)
      } catch (err) {
        if (!cancelled) setError(mensajeError(err))
      }
    }
    void cargar()
    return () => {
      cancelled = true
    }
  }, [anio, refreshKey])

  const colAranceles = useMemo<Columna[]>(
    () => [
      {
        key: 'viaId',
        label: 'Vía',
        tipo: 'select',
        opciones: vias.map((v) => ({ value: String(v.id), label: `${v.tipoVia} ${v.nombre}` })),
      },
      {
        key: 'urbanizacionId',
        label: 'Urbanización',
        tipo: 'select',
        opcional: true,
        placeholder: 'Todas',
        opciones: urbs.map((u) => ({ value: String(u.id), label: u.nombre })),
      },
      { key: 'valorM2', label: 'Arancel (S/ por m²)', tipo: 'numero' },
    ],
    [vias, urbs],
  )

  const frecuencias = useCatalogo('FRECUENCIA_BARRIDO')
  const parques = useCatalogo('UBICACION_PARQUE')
  const colTarifas = useMemo<Columna[]>(
    () => [
      { key: 'concepto', label: 'Concepto', tipo: 'select', opciones: CONCEPTOS_ARBITRIO },
      {
        key: 'zonaId',
        label: 'Zona',
        tipo: 'select',
        opcional: true,
        placeholder: 'Todas',
        opciones: zonas.map((z) => ({ value: String(z.id), label: `${z.codigo} · ${z.nombre}` })),
      },
      { key: 'uso', label: 'Uso del predio', tipo: 'texto', opcional: true, placeholder: 'Todos' },
      {
        key: 'frecuencia',
        label: 'Frecuencia de barrido',
        tipo: 'select',
        opcional: true,
        placeholder: 'Todas',
        opciones: frecuencias.map((f) => ({ value: f.codigo, label: f.nombre })),
      },
      {
        key: 'ubicacionParque',
        label: 'Ubicación respecto a parques',
        tipo: 'select',
        opcional: true,
        placeholder: 'Todas',
        opciones: parques.map((p) => ({ value: p.codigo, label: p.nombre })),
      },
      { key: 'unidad', label: 'Se cobra', tipo: 'select', opcional: true, placeholder: 'Por predio', opciones: UNIDADES },
      { key: 'tasa', label: 'Monto anual (S/)', tipo: 'numero' },
    ],
    [zonas, frecuencias, parques],
  )

  async function abrirAnio() {
    const hacia = anio + 1
    if (!window.confirm(`Se copiarán los parámetros de ${anio} a ${hacia} (solo las tablas vacías en ${hacia}). ¿Continuar?`)) {
      return
    }
    setAviso(null)
    setError(null)
    try {
      const { data } = await api.post<{ copiados: Record<string, number> }>('/rentas/maestros/abrir-anio', {
        desde: anio,
        hacia,
      })
      const total = Object.values(data.copiados).reduce((a, b) => a + b, 0)
      setAviso(`Año ${hacia} abierto: ${total} filas copiadas. Registra la UIT ${hacia} antes de calcular.`)
      setAnio(hacia)
    } catch (err) {
      setError(mensajeError(err))
    }
  }

  const bloqueado = resumen?.bloqueado ?? false

  return (
    <div className="p-4 sm:p-8">
      <div className="mx-auto max-w-content">
        <PageHeader
          titulo="Maestros de Rentas"
          descripcion="Parámetros del año para calcular predial y arbitrios."
          volverA={{ etiqueta: 'Rentas', ruta: '/rentas' }}
          accion={{ etiqueta: 'Direcciones únicas', icono: 'bi bi-geo-alt', to: RUTA_DIRECCIONES }}
        />

        <div className="mt-4 rounded-panel border border-borde bg-white p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-end gap-2">
              <div>
                <label htmlFor="anio" className="block text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Año fiscal
                </label>
                <select
                  id="anio"
                  value={anio}
                  onChange={(e) => setAnio(Number(e.target.value))}
                  className="mt-1 rounded-md border border-slate-300 px-3 py-2 text-sm focus-visible:outline-3 focus-visible:outline-turquesa"
                >
                  {ANIOS.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={() => void abrirAnio()}
                className="rounded-md border border-mar-profundo/30 px-4 py-2 text-sm font-medium text-mar-profundo hover:bg-mar/5 focus-visible:outline-3 focus-visible:outline-turquesa"
              >
                <i aria-hidden="true" className="bi bi-calendar-plus mr-1" />
                Abrir año {anio + 1}
              </button>
            </div>
          </div>

          {resumen && (
            <dl className="mt-4 grid grid-cols-2 gap-2 text-sm sm:grid-cols-7">
              <Dato titulo="UIT" valor={resumen.uit ? `S/ ${resumen.uit.valor}` : 'Falta'} falta={!resumen.uit} />
              <Dato titulo="Tramos" valor={resumen.conteos.escalaPredial} falta={!resumen.conteos.escalaPredial} />
              <Dato titulo="Aranceles" valor={resumen.conteos.aranceles} falta={!resumen.conteos.aranceles} />
              <Dato titulo="Valores unit." valor={resumen.conteos.valoresUnitarios} falta={!resumen.conteos.valoresUnitarios} />
              <Dato titulo="Depreciación" valor={resumen.conteos.depreciaciones} falta={!resumen.conteos.depreciaciones} />
              <Dato titulo="Tarifas" valor={resumen.conteos.tarifasArbitrios} falta={!resumen.conteos.tarifasArbitrios} />
              <Dato titulo="Ar. rústicos" valor={resumen.conteos.arancelesRusticos ?? 0} falta={false} />
            </dl>
          )}
          {bloqueado && (
            <p role="status" className="mt-4 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800">
              <i aria-hidden="true" className="bi bi-lock mr-1" />
              {anio} ya tiene deuda calculada: sus parámetros son de solo lectura.
            </p>
          )}
          {aviso && (
            <p role="status" className="mt-4 text-sm font-medium text-emerald-700">
              {aviso}
            </p>
          )}
          {error && (
            <p role="alert" className="mt-4 text-sm font-medium text-ladrillo">
              {error}
            </p>
          )}
        </div>

        <nav aria-label="Tablas de maestros" className="mt-6 flex gap-1 overflow-x-auto" role="tablist">
          {PESTANAS.map((p) => (
            <button
              key={p.id}
              type="button"
              role="tab"
              aria-selected={pestana === p.id}
              onClick={() => setPestana(p.id)}
              className={`whitespace-nowrap rounded-t-md px-4 py-2 text-sm font-medium focus-visible:outline-3 focus-visible:outline-turquesa ${
                pestana === p.id ? 'bg-white text-mar-profundo' : 'text-slate-600 hover:bg-white/60'
              }`}
            >
              {p.titulo}
            </button>
          ))}
        </nav>

        <main role="tabpanel" className="rounded-panel border border-borde bg-white p-6">
          {pestana === 'uit' && <FormUit key={`${anio}-${resumen?.uit?.valor ?? ''}`} anio={anio} resumen={resumen} bloqueado={bloqueado} alGuardar={refrescar} />}
          {pestana === 'escala' && (
            <TablaEditable
              url={`/rentas/maestros/escala-predial/${anio}`}
              columnas={COL_ESCALA}
              bloqueado={bloqueado}
              ayuda="Tramos sobre la base imponible en UIT. D.L. 776: hasta 15 UIT 0.2%, de 15 a 60 UIT 0.6%, más de 60 UIT 1.0%."
              alGuardar={refrescar}
            />
          )}
          {pestana === 'aranceles' && (
            <TablaEditable
              url={`/rentas/maestros/aranceles/${anio}`}
              columnas={colAranceles}
              bloqueado={bloqueado}
              ayuda="Arancel urbano por vía. Si la vía cruza varias urbanizaciones con distinto valor, registra una fila por urbanización."
              alGuardar={refrescar}
            />
          )}
          {pestana === 'rusticos' && (
            <TablaEditable
              url={`/rentas/maestros/aranceles-rusticos/${anio}`}
              columnas={COL_RUSTICOS}
              bloqueado={bloqueado}
              ayuda="Arancel de predios rústicos por categoría de tierras (V07), en soles por hectárea. Sin clasificación = vale para cualquier clasificación de esa categoría."
              alGuardar={refrescar}
            />
          )}
          {pestana === 'valores' && (
            <TablaEditable
              url={`/rentas/maestros/valores-unitarios/${anio}`}
              columnas={COL_VALORES}
              bloqueado={bloqueado}
              ayuda="Cuadro de valores unitarios oficiales de edificación (categorías A a I)."
              alGuardar={refrescar}
            />
          )}
          {pestana === 'obras' && (
            <TablaEditable
              url={`/rentas/maestros/valores-obras/${anio}`}
              columnas={COL_OBRAS}
              bloqueado={bloqueado}
              ayuda="Obras complementarias e instalaciones fijas (V05). Valor oficial = cantidad × valor × factor de oficialización (pestaña UIT), depreciado con la tabla de depreciación del año. Una obra de la DJ sin código usa su valor declarado."
              alGuardar={refrescar}
            />
          )}
          {pestana === 'depreciacion' && (
            <TablaEditable
              url={`/rentas/maestros/depreciaciones/${anio}`}
              columnas={COL_DEPRECIACION}
              bloqueado={bloqueado}
              ayuda="Porcentaje según clasificación, material, antigüedad (tope del rango) y estado de conservación."
              alGuardar={refrescar}
            />
          )}
          {pestana === 'tarifas' && (
            <TablaEditable
              url={`/rentas/maestros/tarifas-arbitrios/${anio}`}
              columnas={colTarifas}
              bloqueado={bloqueado}
              ayuda="Cada concepto con los criterios de su ordenanza (L07): zona, uso, frecuencia de barrido y parques; vacío = todos. Gana la tarifa más específica. «Se cobra» dice si el monto anual es por predio, por m² del uso o por metro de frontis. El cálculo v1 solo usa las tarifas por predio sin frecuencia ni parques."
              alGuardar={refrescar}
            />
          )}
          {pestana === 'mora' && (
            <div className="space-y-8">
              <section>
                <h2 className="mb-2 font-semibold text-mar-profundo">TIM (% mensual)</h2>
                <TablaEditable url="/rentas/maestros/tasas-mora/TIM" columnas={COL_MORA} conOrdenanza={false} />
              </section>
              <section>
                <h2 className="mb-2 font-semibold text-mar-profundo">IPM (índice del mes)</h2>
                <TablaEditable
                  url="/rentas/maestros/tasas-mora/IPM"
                  columnas={COL_MORA}
                  conOrdenanza={false}
                  ayuda="Se usa para reajustar las cuotas 2 a 4 del predial."
                />
              </section>
            </div>
          )}
          {pestana === 'fraccionamiento' && <FormFraccionamiento key={anio} anio={anio} />}
          {pestana === 'feriados' && (
            <TablaEditable
              url={`/rentas/maestros/feriados/${anio}`}
              columnas={COL_FERIADOS}
              conOrdenanza={false}
              ayuda={`Feriados de ${anio} para contar días hábiles (plazo de reclamo de una RD). Sábados y domingos ya se descuentan solos.`}
            />
          )}
          {pestana === 'fiscalizacion' && (
            <div className="space-y-8">
              <Catalogo
                titulo="Fiscalizadores"
                url="/rentas/maestros/fiscalizadores"
                campos={[
                  { key: 'nombre', label: 'Apellidos y nombres', maxLength: 100 },
                  { key: 'dni', label: 'DNI / CE', maxLength: 12 },
                ]}
                interruptor={{ key: 'activo', label: 'Activo' }}
              />
              <section>
                <h2 className="mb-2 font-semibold text-mar-profundo">Infracciones y multas {anio}</h2>
                <TablaEditable
                  url={`/rentas/maestros/infracciones/${anio}`}
                  columnas={COL_INFRACCIONES}
                  ayuda="Código Tributario arts. 176 y 178. La multa es el % de la UIT del año o del tributo omitido; la sucesión usa el % de persona natural. Una infracción ya usada en una resolución de multa no se puede quitar."
                />
              </section>
            </div>
          )}
          {pestana === 'catalogos' && <CatalogosV2 />}
          {pestana === 'ubicacion' && (
            <div className="grid gap-8 lg:grid-cols-3">
              <Catalogo
                titulo="Zonas"
                url="/rentas/maestros/zonas"
                campos={[
                  { key: 'codigo', label: 'Código', maxLength: 5 },
                  { key: 'nombre', label: 'Nombre', maxLength: 100 },
                ]}
                alCambiar={refrescar}
              />
              <Catalogo
                titulo="Urbanizaciones"
                url="/rentas/maestros/urbanizaciones"
                campos={[
                  { key: 'codigo', label: 'Código', maxLength: 10 },
                  { key: 'nombre', label: 'Nombre', maxLength: 100 },
                ]}
                alCambiar={refrescar}
              />
              <Catalogo
                titulo="Vías"
                url="/rentas/maestros/vias"
                campos={[
                  { key: 'tipoVia', label: 'Tipo', maxLength: 10 },
                  { key: 'nombre', label: 'Nombre', maxLength: 100 },
                ]}
                alCambiar={refrescar}
              />
            </div>
          )}
        </main>
      </div>
    </div>
  )
}

function Dato({ titulo, valor, falta }: { titulo: string; valor: string | number; falta: boolean }) {
  return (
    <div className={`rounded-md px-3 py-2 ${falta ? 'bg-ladrillo/5 text-ladrillo' : 'bg-mar-profundo/5 text-mar-profundo'}`}>
      <dt className="text-xs uppercase tracking-wider opacity-70">{titulo}</dt>
      <dd className="font-semibold">{falta ? 'Falta' : valor}</dd>
    </div>
  )
}

function FormUit({
  anio,
  resumen,
  bloqueado,
  alGuardar,
}: {
  anio: number
  resumen: ResumenAnio | null
  bloqueado: boolean
  alGuardar: () => void
}) {
  const [valor, setValor] = useState(resumen?.uit?.valor ?? '')
  const [derechoEmision, setDerechoEmision] = useState(resumen?.uit?.derechoEmision ?? '0')
  const [ordenanza, setOrdenanza] = useState(resumen?.uit?.ordenanza ?? '')
  const [desdePiso, setDesdePiso] = useState(resumen?.uit?.incrementoDesdePiso?.toString() ?? '')
  const [incrementoPct, setIncrementoPct] = useState(resumen?.uit?.incrementoPisoPct ?? '')
  const [factor, setFactor] = useState(resumen?.uit?.factorOficializacion ?? '')
  const [isSaving, setIsSaving] = useState(false)
  const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null)

  async function guardar(e: React.FormEvent) {
    e.preventDefault()
    const n = Number(valor)
    if (Number(derechoEmision) < 0) {
      setMensaje({ ok: false, texto: 'El derecho de emisión no puede ser negativo' })
      return
    }
    if (!valor || !Number.isFinite(n) || n <= 0) {
      setMensaje({ ok: false, texto: 'Ingresa un valor de UIT mayor que 0' })
      return
    }
    if (Boolean(desdePiso) !== Boolean(incrementoPct)) {
      setMensaje({ ok: false, texto: 'El incremento por pisos lleva el piso desde el que aplica y su %, o ninguno' })
      return
    }
    setIsSaving(true)
    setMensaje(null)
    try {
      await api.put(`/rentas/maestros/uit/${anio}`, {
        valor: n,
        derechoEmision: Number(derechoEmision) || 0,
        incrementoDesdePiso: desdePiso ? Number(desdePiso) : null,
        incrementoPisoPct: incrementoPct ? Number(incrementoPct) : null,
        factorOficializacion: factor ? Number(factor) : null,
        ordenanza: ordenanza.trim() || undefined,
      })
      setMensaje({ ok: true, texto: 'UIT guardada.' })
      alGuardar()
    } catch (err) {
      setMensaje({ ok: false, texto: mensajeError(err) })
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <form onSubmit={(e) => void guardar(e)} className="grid max-w-xl gap-4 sm:grid-cols-2">
      <div>
        <label htmlFor="uit-valor" className="block text-xs font-semibold uppercase tracking-wider text-slate-500">
          UIT {anio} (S/)
        </label>
        <input
          id="uit-valor"
          type="number"
          inputMode="decimal"
          step="0.01"
          min="0"
          value={valor}
          disabled={bloqueado || isSaving}
          onChange={(e) => setValor(e.target.value)}
          className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus-visible:outline-3 focus-visible:outline-turquesa disabled:bg-slate-100"
        />
      </div>
      <div>
        <label htmlFor="uit-emision" className="block text-xs font-semibold uppercase tracking-wider text-slate-500">
          Derecho de emisión (S/ por contribuyente)
        </label>
        <input
          id="uit-emision"
          type="number"
          inputMode="decimal"
          step="0.01"
          min="0"
          value={derechoEmision}
          disabled={bloqueado || isSaving}
          onChange={(e) => setDerechoEmision(e.target.value)}
          className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus-visible:outline-3 focus-visible:outline-turquesa disabled:bg-slate-100"
        />
      </div>
      <div>
        <label htmlFor="uit-ord" className="block text-xs font-semibold uppercase tracking-wider text-slate-500">
          Norma (D.S.)
        </label>
        <input
          id="uit-ord"
          value={ordenanza}
          maxLength={60}
          disabled={bloqueado || isSaving}
          onChange={(e) => setOrdenanza(e.target.value)}
          placeholder="Ej. D.S. N° 260-2025-EF"
          className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus-visible:outline-3 focus-visible:outline-turquesa disabled:bg-slate-100"
        />
      </div>
      <fieldset className="grid gap-4 rounded-md border border-slate-200 p-3 sm:col-span-2 sm:grid-cols-3">
        <legend className="px-1 text-xs text-slate-500">RM de valores unitarios {anio} (vacío = no aplica)</legend>
        <div>
          <label htmlFor="uit-piso" className="block text-xs font-semibold uppercase tracking-wider text-slate-500">
            Incremento desde el piso
          </label>
          <input id="uit-piso" type="number" inputMode="numeric" step="1" min="2" value={desdePiso} disabled={bloqueado || isSaving} onChange={(e) => setDesdePiso(e.target.value)} placeholder="Ej. 5" className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus-visible:outline-3 focus-visible:outline-turquesa disabled:bg-slate-100" />
        </div>
        <div>
          <label htmlFor="uit-incpct" className="block text-xs font-semibold uppercase tracking-wider text-slate-500">
            % de incremento
          </label>
          <input id="uit-incpct" type="number" inputMode="decimal" step="0.01" min="0" value={incrementoPct} disabled={bloqueado || isSaving} onChange={(e) => setIncrementoPct(e.target.value)} placeholder="Ej. 5" className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus-visible:outline-3 focus-visible:outline-turquesa disabled:bg-slate-100" />
        </div>
        <div>
          <label htmlFor="uit-factor" className="block text-xs font-semibold uppercase tracking-wider text-slate-500">
            Factor de oficialización (obras)
          </label>
          <input id="uit-factor" type="number" inputMode="decimal" step="0.0001" min="0" value={factor} disabled={bloqueado || isSaving} onChange={(e) => setFactor(e.target.value)} placeholder="Ej. 0.68" className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus-visible:outline-3 focus-visible:outline-turquesa disabled:bg-slate-100" />
        </div>
        <p className="text-xs text-slate-500 sm:col-span-3">
          V03: el valor unitario de cada nivel desde ese piso sube el % antes de depreciar (sótanos y azoteas no cuentan). V05: factor que convierte el valor de las obras complementarias a valor oficial.
        </p>
      </fieldset>
      <div className="sm:col-span-2">
        {mensaje && (
          <p role={mensaje.ok ? 'status' : 'alert'} className={`mb-3 text-sm font-medium ${mensaje.ok ? 'text-emerald-700' : 'text-ladrillo'}`}>
            {mensaje.texto}
          </p>
        )}
        <button
          type="submit"
          disabled={bloqueado || isSaving}
          className="rounded-md bg-mar-profundo px-4 py-2 text-sm font-medium text-white hover:brightness-110 focus-visible:outline-3 focus-visible:outline-turquesa disabled:opacity-40"
        >
          {isSaving ? 'Guardando…' : 'Guardar UIT'}
        </button>
      </div>
    </form>
  )
}
