import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { PageHeader } from '../../../components/layout/PageHeader'
import { useAccesos } from '../../../context/AccesosContext'
import { api } from '../../../lib/api'
import { RUTA_DECLARACIONES, RUTA_PREDIOS } from '../contribuyentes/tipos'
import { exportarLista, TOPE_EXPORTACION } from '../exportarLista'
import { mensajeError } from '../maestros/maestrosApi'

// Rentas → Predios (specs/rentas-pantallas-lurin-v1.md, R1): registro de predios únicos. Un predio se
// inscribe con una DJ; aquí se consulta, se exporta y se abre su ficha (maestro y personas asociadas).

interface PredioFila {
  id: number
  codigoLegacy: string | null
  codigoCatastro: string | null
  tipo: 'URBANO' | 'RUSTICO'
  nombre: string | null
  estado: string
  areaTerreno: string | null
  frontis: string | null
  manzana: string | null
  lote: string | null
  zona: string | null
  urbanizacion: string | null
  via: string | null
  direccion: string | null
  titulares: number
}

interface Pagina {
  items: PredioFila[]
  total: number
  page: number
  pageSize: number
}

const m2 = (v: string | null) => (v === null ? '—' : Number(v).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }))

export function Predios() {
  const navigate = useNavigate()
  const { tiene } = useAccesos()
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const page = Number(params.get('page') ?? '1') || 1
  const [texto, setTexto] = useState(q)
  const [datos, setDatos] = useState<Pagina | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [exportando, setExportando] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)

  useEffect(() => {
    let vivo = true
    async function cargar() {
      setIsLoading(true)
      setError(null)
      try {
        const { data } = await api.get<Pagina>('/predios', { params: { q: q || undefined, page, pageSize: 20 } })
        if (vivo) setDatos(data)
      } catch (err) {
        if (vivo) setError(mensajeError(err))
      } finally {
        if (vivo) setIsLoading(false)
      }
    }
    void cargar()
    return () => {
      vivo = false
    }
  }, [q, page])

  function buscar(e: React.FormEvent) {
    e.preventDefault()
    const next = new URLSearchParams(params)
    if (texto.trim()) next.set('q', texto.trim())
    else next.delete('q')
    next.delete('page')
    setParams(next)
  }

  function irPagina(p: number) {
    const next = new URLSearchParams(params)
    next.set('page', String(p))
    setParams(next)
  }

  async function exportar() {
    setExportando(true)
    setAviso(null)
    try {
      const r = await exportarLista<PredioFila>(
        '/predios',
        { q: q || undefined },
        [
          { clave: 'tipo', titulo: 'Tipo', formato: (v) => (v === 'RUSTICO' ? 'Rústico' : 'Urbano') },
          { clave: 'id', titulo: 'Código' },
          { clave: 'codigoLegacy', titulo: 'Código SIMUN' },
          { clave: 'zona', titulo: 'Zona' },
          { clave: 'urbanizacion', titulo: 'Urbanización' },
          { clave: 'via', titulo: 'Vía' },
          { clave: 'direccion', titulo: 'Dirección predial' },
          { clave: 'areaTerreno', titulo: 'Área de terreno', formato: (v) => (v === null ? '' : String(v).replace('.', ',')) },
          { clave: 'frontis', titulo: 'Frontis', formato: (v) => (v === null ? '' : String(v).replace('.', ',')) },
          { clave: 'manzana', titulo: 'Manzana' },
          { clave: 'lote', titulo: 'Lote' },
          { clave: 'nombre', titulo: 'Nombre del predio' },
          { clave: 'codigoCatastro', titulo: 'Código catastral' },
          { clave: 'titulares', titulo: 'Titulares' },
        ],
        'predios',
      )
      if (r.total > r.filas) {
        setAviso(`Se exportaron ${r.filas} de ${r.total} predios (tope ${TOPE_EXPORTACION}). Afina la búsqueda para exportar el resto.`)
      }
    } catch (err) {
      setAviso(mensajeError(err))
    } finally {
      setExportando(false)
    }
  }

  const totalPaginas = datos ? Math.max(1, Math.ceil(datos.total / datos.pageSize)) : 1
  const abrir = (id: number) => navigate(`${RUTA_PREDIOS}/${id}`)

  return (
    <div className="p-4 sm:p-8">
      <div className="mx-auto max-w-content">
        <PageHeader
          titulo="Predios"
          descripcion="Registro de predios únicos. Un predio se inscribe con la DJ de su titular."
          volverA={{ etiqueta: 'Rentas', ruta: '/rentas' }}
          accion={
            tiene('rentas.declaraciones')
              ? { etiqueta: 'Inscribir predio', icono: 'bi bi-house-add', to: `${RUTA_DECLARACIONES}/nueva?motivo=INSCRIPCION` }
              : undefined
          }
        />

        <form onSubmit={buscar} role="search" className="mt-6 flex flex-wrap gap-2 rounded-panel border border-borde bg-white p-4">
          <label htmlFor="buscar-predio" className="sr-only">
            Buscar predio
          </label>
          <input
            id="buscar-predio"
            type="search"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="Código, código catastral, nombre o dirección"
            className="min-w-48 flex-1 rounded-md border border-slate-300 px-3 py-2 text-sm focus-visible:outline-3 focus-visible:outline-turquesa"
          />
          <button
            type="submit"
            className="rounded-md bg-mar px-4 py-2 text-sm font-medium text-white hover:brightness-110 focus-visible:outline-3 focus-visible:outline-turquesa"
          >
            <i aria-hidden="true" className="bi bi-search mr-1" />
            Buscar
          </button>
          <button
            type="button"
            onClick={() => void exportar()}
            disabled={exportando || !datos || datos.total === 0}
            className="ml-auto self-center rounded-md px-3 py-2 text-sm font-medium text-mar hover:bg-slate-100 hover:text-mar-profundo focus-visible:outline-3 focus-visible:outline-turquesa disabled:opacity-40"
          >
            <i aria-hidden="true" className="bi bi-file-earmark-spreadsheet mr-1" />
            {exportando ? 'Exportando…' : 'Exportar'}
          </button>
        </form>

        {aviso && (
          <p role="status" className="mt-3 rounded-md bg-amber-50 px-4 py-2 text-sm text-amber-800">
            {aviso}
          </p>
        )}

        <main className="mt-4 rounded-panel border border-borde bg-white">
          {isLoading ? (
            <p className="p-8 text-center text-sm text-slate-500" role="status">
              Buscando…
            </p>
          ) : error ? (
            <p role="alert" className="p-8 text-center text-sm font-medium text-ladrillo">
              {error}
            </p>
          ) : !datos || datos.items.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              <i aria-hidden="true" className="bi bi-house text-2xl text-slate-400" />
              <p className="mt-2">{q ? `Sin resultados para "${q}".` : 'Aún no hay predios registrados.'}</p>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[1100px] text-left text-sm">
                  <caption className="sr-only">Predios encontrados</caption>
                  <thead className="sticky top-0 bg-white">
                    <tr className="border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500">
                      <th scope="col" className="px-3 py-3">Tipo</th>
                      <th scope="col" className="px-3 py-3">Código</th>
                      <th scope="col" className="px-3 py-3">Zona</th>
                      <th scope="col" className="px-3 py-3">Urbanización</th>
                      <th scope="col" className="px-3 py-3">Vía</th>
                      <th scope="col" className="px-3 py-3">Dirección predial</th>
                      <th scope="col" className="px-3 py-3 text-right">Área m²</th>
                      <th scope="col" className="px-3 py-3 text-right">Frontis</th>
                      <th scope="col" className="px-3 py-3">Mz.</th>
                      <th scope="col" className="px-3 py-3">Lote</th>
                      <th scope="col" className="px-3 py-3">Nombre</th>
                      <th scope="col" className="px-3 py-3">Catastral</th>
                      <th scope="col" className="px-3 py-3">
                        <span className="sr-only">Personas asociadas</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {datos.items.map((p) => (
                      <tr
                        key={p.id}
                        tabIndex={0}
                        onClick={() => abrir(p.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') abrir(p.id)
                        }}
                        className="cursor-pointer border-b border-slate-100 hover:bg-slate-50 focus-visible:outline-3 focus-visible:outline-turquesa"
                      >
                        <td className="px-3 py-2">
                          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700" title={p.tipo === 'RUSTICO' ? 'Rústico' : 'Urbano'}>
                            {p.tipo === 'RUSTICO' ? 'PR' : 'PU'}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 font-mono text-xs text-mar">
                          {p.id}
                          {p.codigoLegacy && <span className="block text-slate-500">SIMUN {p.codigoLegacy}</span>}
                        </td>
                        <td className="px-3 py-2 text-slate-600">{p.zona ?? '—'}</td>
                        <td className="px-3 py-2 text-slate-600">{p.urbanizacion ?? '—'}</td>
                        <td className="px-3 py-2 text-slate-600">{p.via ?? '—'}</td>
                        <td className="px-3 py-2 font-medium text-mar-profundo">{p.direccion ?? '—'}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{m2(p.areaTerreno)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{m2(p.frontis)}</td>
                        <td className="px-3 py-2">{p.manzana ?? '—'}</td>
                        <td className="px-3 py-2">{p.lote ?? '—'}</td>
                        <td className="px-3 py-2 text-slate-600">{p.nombre ?? '—'}</td>
                        <td className="px-3 py-2 font-mono text-xs">{p.codigoCatastro ?? '—'}</td>
                        <td className="px-3 py-2 text-right">
                          <Link
                            to={`${RUTA_PREDIOS}/${p.id}#personas`}
                            onClick={(e) => e.stopPropagation()}
                            onKeyDown={(e) => e.stopPropagation()}
                            className="whitespace-nowrap rounded-md px-2 py-1 text-xs font-medium text-mar hover:bg-slate-100 focus-visible:outline-3 focus-visible:outline-turquesa"
                            aria-label={`Personas asociadas al predio ${p.id}`}
                          >
                            <i aria-hidden="true" className="bi bi-people mr-1" />
                            {p.titulares}
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <nav aria-label="Paginación" className="flex items-center justify-between px-4 py-3 text-sm text-slate-600">
                <span>
                  {datos.total} predio{datos.total === 1 ? '' : 's'} · página {datos.page} de {totalPaginas}
                </span>
                <span className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => irPagina(page - 1)}
                    disabled={page <= 1}
                    className="rounded-md px-3 py-1.5 hover:bg-slate-100 focus-visible:outline-3 focus-visible:outline-turquesa disabled:opacity-40"
                  >
                    Anterior
                  </button>
                  <button
                    type="button"
                    onClick={() => irPagina(page + 1)}
                    disabled={page >= totalPaginas}
                    className="rounded-md px-3 py-1.5 hover:bg-slate-100 focus-visible:outline-3 focus-visible:outline-turquesa disabled:opacity-40"
                  >
                    Siguiente
                  </button>
                </span>
              </nav>
            </>
          )}
        </main>
      </div>
    </div>
  )
}
