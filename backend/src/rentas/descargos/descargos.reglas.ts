// Reglas puras de Descargos (specs/rentas-descargos-v1.md). Sin BD: se prueban con vitest.
// - Emisión: solo cuotas PENDIENTE del propio contribuyente (K1), motivo de catálogo y
//   detalle obligatorio con OTRO; el total que vio el usuario es el que se descarga.
// - Concurrente: si el updateMany no afecta las N cuotas esperadas, 409 (K1, patrón caja).
// - Extorno: motivo obligatorio, solo a un descargo VIGENTE; cada cuota vuelve a su
//   estadoAnterior guardado (no se adivina) y el derecho solo se anula si sigue PENDIENTE (K4).
import { EstadoCuenta, EstadoDescargo, Prisma } from '@prisma/client';

const D = Prisma.Decimal;
type Dec = Prisma.Decimal;
type Num = Dec | number | string;

const r2 = (x: Dec) => x.toDecimalPlaces(2, D.ROUND_HALF_UP);

// Catálogo de motivos (K1). OTRO deja trazabilidad con detalle obligatorio.
export const MOTIVOS_DESCARGO = ['PRESCRIPCION', 'EXONERACION', 'CORRECCION', 'OTRO'] as const;
export type MotivoDescargo = (typeof MOTIVOS_DESCARGO)[number];

export const MIN_DETALLE = 10;
export const MAX_DETALLE = 500;
export const MAX_MOTIVO_EXTORNO = 200;
export const MIN_MOTIVO_EXTORNO = 5;

export interface DatosEmision {
  contribuyenteId: number;
  motivo: string;
  detalle?: string | null;
  cuentaIds: number[];
  totalEsperado: Num; // total que vio el usuario en pantalla
}

export function errorEmision(d: DatosEmision): string | null {
  if (!d.contribuyenteId) return 'Elige un contribuyente';
  if (d.cuentaIds.length === 0) return 'Elige al menos una cuota';
  if (new Set(d.cuentaIds).size !== d.cuentaIds.length) return 'Hay cuotas repetidas en el descargo';
  if (!MOTIVOS_DESCARGO.includes(d.motivo as MotivoDescargo)) return 'Motivo de descargo no válido';
  const detalle = d.detalle?.trim() ?? '';
  if (d.motivo === 'OTRO' && detalle.length < MIN_DETALLE) {
    return `Con motivo OTRO indica el detalle del descargo (mínimo ${MIN_DETALLE} caracteres)`;
  }
  if (detalle.length > MAX_DETALLE) return `El detalle admite hasta ${MAX_DETALLE} caracteres`;
  return null;
}

export interface CuotaDescargable {
  id: number;
  contribuyenteId: number;
  estado: EstadoCuenta;
  total: Num; // liquidado de la cuota a la fecha (lo que se descarga)
}

// K1: solo cuotas PENDIENTE del propio contribuyente; lo demás → error para que la pantalla
// vuelva a consultar (otra emisión pudo haberse adelantado).
export function errorCuotas(cuotas: CuotaDescargable[], contribuyenteId: number): string | null {
  if (cuotas.length === 0) return 'Las cuotas seleccionadas ya no existen; vuelve a consultar';
  const ajena = cuotas.find((c) => c.contribuyenteId !== contribuyenteId);
  if (ajena) return `La cuota ${ajena.id} pertenece a otro contribuyente`;
  const otra = cuotas.find((c) => c.estado !== EstadoCuenta.PENDIENTE);
  if (otra) {
    return `La cuota ${otra.id} ya no está pendiente (${otra.estado.toLowerCase()}); vuelve a consultar`;
  }
  return null;
}

export const totalDescargado = (cuotas: Pick<CuotaDescargable, 'total'>[]): Dec =>
  r2(cuotas.reduce((a, c) => a.plus(new D(c.total)), new D(0)));

// El total que vio el usuario debe ser el que confirma el servidor (K1); si no, 409.
export const totalCoincide = (esperado: Num, calculado: Num) => r2(new D(esperado)).eq(r2(new D(calculado)));

// Doble emisión concurrente: el updateMany de K1 afecta menos filas que las pedidas (K1).
export function errorConcurrencia(esperado: number, actualizado: number): string | null {
  return actualizado === esperado ? null : 'Las cuotas cambiaron, vuelve a consultar';
}

export function errorExtorno(estado: EstadoDescargo, motivo?: string | null): string | null {
  const m = motivo?.trim() ?? '';
  if (m.length < MIN_MOTIVO_EXTORNO) return `Indica el motivo del extorno (mínimo ${MIN_MOTIVO_EXTORNO} caracteres)`;
  if (m.length > MAX_MOTIVO_EXTORNO) return `El motivo admite hasta ${MAX_MOTIVO_EXTORNO} caracteres`;
  if (estado !== EstadoDescargo.VIGENTE) return 'El descargo ya está extornado';
  return null;
}

// K4: el derecho se anula solo si sigue PENDIENTE; si ya fue cobrado, 409.
export function errorDerecho(derechoEstado: EstadoCuenta | null): string | null {
  if (derechoEstado === null) return null; // sin derecho (tasa 0)
  if (derechoEstado === EstadoCuenta.CANCELADO) {
    return 'Extorna antes el recibo del derecho en Caja';
  }
  return null;
}

// Estado al que vuelve la cuota de derecho al extornar (K4). null = no había cuota de derecho.
export function derechoRestaurado(derechoEstado: EstadoCuenta | null): EstadoCuenta | null {
  if (derechoEstado === null || derechoEstado === EstadoCuenta.CANCELADO) return null;
  return EstadoCuenta.ANULADO;
}

// Cada cuota vuelve a su estadoAnterior guardado en el detalle (K4; no se adivina).
export interface LineaRestauracion {
  cuentaId: number;
  estado: EstadoCuenta;
}

export const lineasRestauracion = (detalle: { cuentaCorrienteId: number; estadoAnterior: EstadoCuenta }[]): LineaRestauracion[] =>
  detalle.map((d) => ({ cuentaId: d.cuentaCorrienteId, estado: d.estadoAnterior }));

// Referencia impresa del documento (K2): "DESC 2026-000001".
export const referenciaDescargo = (anio: number, numero: string) => `DESC ${anio}-${numero}`;
