import { api } from '../../lib/api'
import { aCsv, descargarCsv, nombreArchivo, type ColumnaCsv } from '../../lib/exportarCsv'

// Exportar de las listas de Personas y Predios (specs/rentas-pantallas-lurin-v1.md, P2 y R1):
// una sola consulta con los filtros actuales, hasta TOPE filas.
export const TOPE_EXPORTACION = 5000

export async function exportarLista<T extends object>(
  url: string,
  params: Record<string, unknown>,
  columnas: ColumnaCsv[],
  base: string,
): Promise<{ filas: number; total: number }> {
  const { data } = await api.get<{ items: T[]; total: number }>(url, {
    params: { ...params, page: 1, pageSize: TOPE_EXPORTACION },
  })
  const hoy = new Date().toISOString().slice(0, 10)
  descargarCsv(nombreArchivo(base, `-${hoy}`), aCsv(data.items as Record<string, unknown>[], columnas))
  return { filas: data.items.length, total: data.total }
}
