import { useEffect, useState } from 'react'
import { api } from '../../../lib/api'
import { mensajeError } from '../maestros/maestrosApi'

// Descargos de deuda (specs/rentas-descargos-v1.md): POST /descargos (emitir, K1–K3),
// GET /descargos?anio=&numero=&contribuyenteId=&motivo=&fecha= (consulta K5),
// GET /descargos/:id, GET /descargos/derecho (tasa del preview) y
// POST /descargos/:id/extornar (K4).

export const RUTA_DESCARGOS = '/rentas/descargos'

export type MotivoDescargo = 'PRESCRIPCION' | 'EXONERACION' | 'CORRECCION' | 'OTRO'

export const MOTIVOS_DESCARGO: { value: MotivoDescargo; label: string }[] = [
  { value: 'PRESCRIPCION', label: 'Prescripción' },
  { value: 'EXONERACION', label: 'Exoneración' },
  { value: 'CORRECCION', label: 'Corrección' },
  { value: 'OTRO', label: 'Otro (con detalle)' },
]

export const etiquetaMotivo = (m: string) => MOTIVOS_DESCARGO.find((x) => x.value === m)?.label ?? m

// Límites del backend (descargos.reglas.ts): el cliente valida antes de enviar.
export const MOTIVO_EXTORNO_MIN = 5
export const MOTIVO_EXTORNO_MAX = 200
export const DETALLE_MIN = 10
export const DETALLE_MAX = 500

export interface DerechoDescargo {
  codigo: string
  glosa: string
  tasa: string
  activo: boolean
  tributo: { id: number; nombre: string; activo: boolean } | null
  generaCuota: boolean
}

export interface DescargoListado {
  id: number
  numero: string // 2026-000001
  fecha: string
  motivo: string
  detalle: string | null
  estado: 'VIGENTE' | 'EXTORNADO'
  totalDeuda: string
  derecho: string
  emisor: string | null
  cuotas: number
  contribuyente: { id: number; tipoDoc: string; numDoc: string; nombreCompleto: string }
}

export interface LineaDescargo {
  id: number
  cuentaId: number
  anio: number
  cuota: number
  tributo: { codigo: string; nombre: string; tipo: string }
  predio: { id: number; numero: string | null; manzana: string | null; lote: string | null; via: { tipoVia: string; nombre: string } | null } | null
  importe: string
  estadoAnterior: string
  estado: string
}

export interface Descargo {
  id: number
  anio: number
  numero: string
  referencia: string // DESC 2026-000001 (K2)
  fecha: string
  motivo: string
  detalle: string | null
  totalDeuda: string
  derecho: string
  estado: 'VIGENTE' | 'EXTORNADO'
  contribuyente: { id: number; tipoDoc: string; numDoc: string; nombreCompleto: string; direccionFiscal: string | null; codigoLegacy: string | null }
  emisor: { id: number; usuario: string; nombre: string | null } | null
  extorno: { motivo: string | null; fecha: string | null; por: string | null } | null
  derechoCuota: { id: number; estado: string; importe: string; tributo: { codigo: string; nombre: string } } | null
  lineas: LineaDescargo[]
  avisos?: string[]
}

export interface FiltrosDescargos {
  anio?: string
  numero?: string
  motivo?: string
  fecha?: string
  contribuyenteId?: string
}

// GET /descargos: los filtros viven en la URL para volver desde el documento.
export function useDescargos(filtros: FiltrosDescargos, recarga = 0) {
  const [descargos, setDescargos] = useState<DescargoListado[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const { anio, numero, motivo, fecha, contribuyenteId } = filtros

  useEffect(() => {
    let cancelled = false
    async function cargar() {
      setError(null)
      try {
        const { data } = await api.get<DescargoListado[]>('/descargos', {
          params: { anio: anio || undefined, numero: numero || undefined, motivo: motivo || undefined, fecha: fecha || undefined, contribuyenteId: contribuyenteId || undefined },
        })
        if (!cancelled) setDescargos(data)
      } catch (err) {
        if (!cancelled) setError(mensajeError(err))
      }
    }
    void cargar()
    return () => {
      cancelled = true
    }
  }, [anio, numero, motivo, fecha, contribuyenteId, recarga])

  return { descargos, error }
}

// GET /descargos/derecho: tasa TUPA vigente para el preview de la emisión.
export function useDerecho() {
  const [derecho, setDerecho] = useState<DerechoDescargo | null>(null)

  useEffect(() => {
    let cancelled = false
    async function cargar() {
      try {
        const { data } = await api.get<DerechoDescargo>('/descargos/derecho')
        if (!cancelled) setDerecho(data)
      } catch {
        // Sin el derecho la emisión sigue posible (tasa 0); el preview lo muestra como —.
      }
    }
    void cargar()
    return () => {
      cancelled = true
    }
  }, [])

  return derecho
}

export interface EntradaEmision {
  contribuyenteId: number
  motivo: MotivoDescargo
  detalle?: string
  cuentaIds: number[]
  totalEsperado: number
}

// POST /descargos: devuelve el documento con su detalle y los avisos (p. ej. cuotas en OP/RD).
export async function emitirDescargo(entrada: EntradaEmision) {
  const { data } = await api.post<Descargo>('/descargos', entrada)
  return data
}

// POST /descargos/:id/extornar: motivo obligatorio (mínimo 5).
export async function extornarDescargo(id: number, motivo: string) {
  const { data } = await api.post<Descargo>(`/descargos/${id}/extornar`, { motivo })
  return data
}
