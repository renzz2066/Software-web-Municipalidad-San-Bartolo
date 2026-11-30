import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { api } from '../../../lib/api'
import { useAccesos } from '../../../context/AccesosContext'
import { mensajeError } from '../maestros/maestrosApi'
import { PageHeader } from '../../../components/layout/PageHeader'
import { exportarLista, TOPE_EXPORTACION } from '../exportarLista'
import {
  ESTILO_ESTADO,
  ETIQUETA_ESTADO,
  RUTA_PERSONAS,
  TIPOS_PERSONA,
  documentoTexto,
  type ContribuyenteResumen,
  type EstadoPersona,
} from './tipos'

// Rentas → Personas (specs/rentas-pantallas-lurin-v1.md, P1 y P2): lista de personas únicas con
// leyenda de estados, exportación y auditoría por fila.

interface Pagina {
  items: ContribuyenteResumen[]
  total: number
  page: number
  pageSize: number
}

const TIPO_CORTO: Record<string, string> = { NATURAL: 'Natural', JURIDICA: 'Jurídica', SUCESION: 'Sucesión' }
const ESTADOS: EstadoPersona[] = ['HABILITADO', 'PENDIENTE', 'INHABILITADO']

export function Contribuyentes() {
  const navigate = useNavigate()
  const { tiene } = useAccesos()
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const page = Number(params.get('page') ?? '1') || 1
  // Filtro de estado (P16): por defecto sin inhabilitados; TODOS los incluye.
  const filtro = params.get('estado') ?? ''
  const [texto, setTexto] = useState(q)
  const [datos, setDatos] = useState<Pagina | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [exportando, setExportando] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)
  const verAuditoria = tiene('tablero.auditoria')

  const filtrosApi = {
    q: q || undefined,
    ...(filtro === 'TODOS' ? { incluirInhabilitados: 'true' } : filtro ? { estado: filtro } : {}),
  }

  useEffect(() => {
    let cancelled = false
    async function cargar() {
      setIsLoading(true)
      setError(null)
      try {
        const { data } = await api.get<Pagina>('/contribuyentes', {
          params: {
            q: q || undefined,
            page,
            pageSize: 20,
            ...(filtro === 'TODOS' ? { incluirInhabilitados: 'true' } : filtro ? { estado: filtro } : {}),
          },
        })
        if (!cancelled) setDatos(data)
      } catch (err) {
        if (!cancelled) setError(mensajeError(err))
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }
    void cargar()
    return () => {
      cancelled = true
    }
  }, [q, page, filtro])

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

  function filtrar(valor: string) {
    const next = new URLSearchParams(params)
    if (!valor) next.delete('estado')
    else next.set('estado', valor)
    next.delete('page')
    setParams(next)
  }

  async function exportar() {
    setExportando(true)
    setAviso(null)
    try {
      const r = await exportarLista<ContribuyenteResumen>(
        '/contribuyentes',
        filtrosApi,
        [
          { clave: 'id', titulo: 'Código' },
          { clave: 'codigoLegacy', titulo: 'Código SIMUN' },
          { clave: 'tipoPersona', titulo: 'Tipo', formato: (v) => TIPOS_PERSONA.find((t) => t.value === v)?.label ?? String(v ?? '') },
          { clave: 'tipoDoc', titulo: 'Tipo de documento' },
          { clave: 'numDoc', titulo: 'Documento' },
          { clave: 'nombreCompleto', titulo: 'Nombre o razón social' },
          { clave: 'distrito', titulo: 'Distrito' },
          { clave: 'direccionFiscal', titulo: 'Dirección fiscal' },
          { clave: 'estado', titulo: 'Estado', formato: (v) => ETIQUETA_ESTADO[v as EstadoPersona] ?? '' },
        ],
        'personas',
      )
      if (r.total > r.filas) {
        setAviso(`Se exportaron ${r.filas} de ${r.total} personas (tope ${TOPE_EXPORTACION}). Afina la búsqueda para exportar el resto.`)
      }
    } catch (err) {
      setAviso(mensajeError(err))
    } finally {
      setExportando(false)
    }
  }

  const totalPaginas = datos ? Math.max(1, Math.ceil(datos.total / datos.pageSize)) : 1

  return (
    <div className="p-4 sm:p-8">
      <div className="mx-auto max-w-content">
        <PageHeader
          titulo="Personas"
          descripcion="Personas únicas del sistema: contribuyentes, sus documentos, contactos y relacionados."
          volverA={{ etiqueta: 'Rentas', ruta: '/rentas' }}
          accion={
            tiene('rentas.personas')
              ? { etiqueta: 'Nueva persona', icono: 'bi bi-person-plus', to: `${RUTA_PERSONAS}/nuevo` }
              : undefined
          }
        />

        <form
          onSubmit={buscar}
          role="search"
          className="mt-6 flex flex-wrap gap-2 rounded-panel border border-borde bg-white p-4"
        >
          <label htmlFor="buscar" className="sr-only">
            Buscar persona
          </label>
          <input
            id="buscar"
            type="search"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="DNI, RUC, nombre, dirección o código SIMUN"
            className="min-w-48 flex-1 rounded-md border border-slate-300 px-3 py-2 text-sm focus-visible:outline-3 focus-visible:outline-turquesa"
          />
          <button
            type="submit"
            className="rounded-md bg-mar px-4 py-2 text-sm font-medium text-white hover:brightness-110 focus-visible:outline-3 focus-visible:outline-turquesa"
          >
            <i aria-hidden="true" className="bi bi-search mr-1" />
            Buscar
          </button>
          <label className="flex items-center gap-2 text-sm text-slate-600">
            Mostrar
            <select
              value={filtro}
              onChange={(e) => filtrar(e.target.value)}
              className="rounded-md border border-slate-300 px-2 py-2 text-sm focus-visible:outline-3 focus-visible:outline-turquesa"
            >
              <option value="">Habilitados y pendientes</option>
              <option value="PENDIENTE">Solo pendientes de revisar</option>
              <option value="INHABILITADO">Solo inhabilitados</option>
              <option value="TODOS">Todos</option>
            </select>
          </label>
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

        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-600" aria-label="Leyenda de estados">
          <span className="font-semibold uppercase tracking-wider text-slate-500">Leyenda</span>
          {ESTADOS.map((e) => (
            <span key={e} className={`rounded-md px-2 py-1 font-semibold ${ESTILO_ESTADO[e]}`}>
              {ETIQUETA_ESTADO[e]}
            </span>
          ))}
        </div>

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
              <i aria-hidden="true" className="bi bi-people text-2xl text-slate-400" />
              <p className="mt-2">{q ? `Sin resultados para "${q}".` : 'Aún no hay personas registradas.'}</p>
              {tiene('rentas.personas') && (
                <Link to={`${RUTA_PERSONAS}/nuevo`} className="mt-2 inline-block font-medium text-mar hover:text-mar-profundo">
                  Registrar persona
                </Link>
              )}
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[960px] text-left text-sm">
                  <caption className="sr-only">Personas encontradas</caption>
                  <thead className="sticky top-0 bg-white">
                    <tr className="border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500">
                      <th scope="col" className="px-4 py-3">Código</th>
                      <th scope="col" className="px-4 py-3">Tipo</th>
                      <th scope="col" className="px-4 py-3">Documento</th>
                      <th scope="col" className="px-4 py-3">Nombre o razón social</th>
                      <th scope="col" className="px-4 py-3">Distrito</th>
                      <th scope="col" className="px-4 py-3">Dirección fiscal</th>
                      <th scope="col" className="px-4 py-3">Estado</th>
                      {verAuditoria && (
                        <th scope="col" className="px-4 py-3">
                          <span className="sr-only">Auditoría</span>
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {datos.items.map((c) => (
                      <tr
                        key={c.id}
                        tabIndex={0}
                        onClick={() => navigate(`${RUTA_PERSONAS}/${c.id}`)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') navigate(`${RUTA_PERSONAS}/${c.id}`)
                        }}
                        className={`cursor-pointer border-b border-slate-100 hover:bg-slate-50 focus-visible:outline-3 focus-visible:outline-turquesa ${
                          c.estado === 'INHABILITADO' ? 'text-slate-500' : ''
                        }`}
                      >
                        <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-slate-700">
                          {c.id}
                          {c.codigoLegacy && <span className="block text-slate-500">SIMUN {c.codigoLegacy}</span>}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-slate-600">{TIPO_CORTO[c.tipoPersona] ?? c.tipoPersona}</td>
                        <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-slate-700">{documentoTexto(c)}</td>
                        <td className="px-4 py-3 font-medium text-mar-profundo">{c.nombreCompleto}</td>
                        <td className="whitespace-nowrap px-4 py-3 text-slate-600">{c.distrito ?? '—'}</td>
                        <td className="px-4 py-3 text-slate-600">{c.direccionFiscal ?? '—'}</td>
                        <td className="px-4 py-3">
                          <span className={`rounded-md px-2 py-1 text-xs font-semibold ${ESTILO_ESTADO[c.estado]}`}>
                            {ETIQUETA_ESTADO[c.estado]}
                          </span>
                        </td>
                        {verAuditoria && (
                          <td className="px-4 py-3 text-right">
                            <Link
                              to={`/tablero/auditoria?tabla=contribuyentes&registroId=${c.id}`}
                              onClick={(e) => e.stopPropagation()}
                              onKeyDown={(e) => e.stopPropagation()}
                              className="rounded-md px-2 py-1 text-xs font-medium text-mar hover:bg-slate-100 focus-visible:outline-3 focus-visible:outline-turquesa"
                              aria-label={`Auditoría de ${c.nombreCompleto}`}
                            >
                              <i aria-hidden="true" className="bi bi-clock-history mr-1" />
                              Auditoría
                            </Link>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <nav aria-label="Paginación" className="flex items-center justify-between px-4 py-3 text-sm text-slate-600">
                <span>
                  {datos.total} persona{datos.total === 1 ? '' : 's'} · página {datos.page} de {totalPaginas}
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
