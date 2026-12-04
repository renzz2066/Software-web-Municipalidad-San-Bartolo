import { EstadoCuenta, EstadoDescargo } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import {
  CuotaDescargable,
  derechoRestaurado,
  errorConcurrencia,
  errorCuotas,
  errorDerecho,
  errorEmision,
  errorExtorno,
  lineasRestauracion,
  referenciaDescargo,
  totalCoincide,
  totalDescargado,
} from './descargos.reglas.js';

const { PENDIENTE, CANCELADO, ANULADO, EXTORNADO, COACTIVO, DESCARGADO } = EstadoCuenta;

const cuota = (id: number, total: string, extra: Partial<CuotaDescargable> = {}): CuotaDescargable => ({
  id,
  contribuyenteId: 7,
  estado: PENDIENTE,
  total,
  ...extra,
});

describe('errorEmision', () => {
  const base = { contribuyenteId: 7, motivo: 'PRESCRIPCION', cuentaIds: [1, 2], totalEsperado: '100.00' };

  it('emisión válida', () => {
    expect(errorEmision(base)).toBeNull();
  });

  it('sin cuotas o con cuotas repetidas', () => {
    expect(errorEmision({ ...base, cuentaIds: [] })).toMatch(/al menos una/);
    expect(errorEmision({ ...base, cuentaIds: [1, 1] })).toMatch(/repetidas/);
  });

  it('motivo fuera de catálogo', () => {
    expect(errorEmision({ ...base, motivo: 'AMNISTIA_LIBRE' })).toMatch(/no válido/);
  });

  it('OTRO exige detalle (mínimo 10 caracteres)', () => {
    expect(errorEmision({ ...base, motivo: 'OTRO', detalle: '  corto ' })).toMatch(/detalle/);
    expect(errorEmision({ ...base, motivo: 'OTRO', detalle: 'Error de captura en 2024' })).toBeNull();
    expect(errorEmision({ ...base, motivo: 'PRESCRIPCION', detalle: null })).toBeNull();
  });

  it('detalle demasiado largo', () => {
    expect(errorEmision({ ...base, detalle: 'x'.repeat(501) })).toMatch(/500/);
  });

  it('sin contribuyente', () => {
    expect(errorEmision({ ...base, contribuyenteId: 0 })).toMatch(/contribuyente/);
  });
});

describe('errorCuotas', () => {
  it('acepta solo cuotas PENDIENTE del propio contribuyente', () => {
    expect(errorCuotas([cuota(1, '50.00'), cuota(2, '50.00')], 7)).toBeNull();
  });

  it('cuota no PENDIENTE → error', () => {
    const msg = errorCuotas([cuota(1, '50.00'), cuota(2, '50.00', { estado: DESCARGADO })], 7);
    expect(msg).toMatch(/ya no está pendiente \(descargado\)/);
    expect(errorCuotas([cuota(3, '10.00', { estado: COACTIVO })], 7)).toMatch(/coactivo/);
    expect(errorCuotas([cuota(3, '10.00', { estado: CANCELADO })], 7)).toMatch(/cancelado/);
    expect(errorCuotas([cuota(3, '10.00', { estado: EXTORNADO })], 7)).toMatch(/extornado/);
  });

  it('cuota de otro contribuyente → error', () => {
    expect(errorCuotas([cuota(9, '50.00', { contribuyenteId: 8 })], 7)).toMatch(/otro contribuyente/);
  });

  it('cuotas inexistentes tras la consulta → error', () => {
    expect(errorCuotas([], 7)).toMatch(/vuelve a consultar/);
  });
});

describe('totales', () => {
  it('total = Σ cuotas, con 2 decimales', () => {
    const total = totalDescargado([cuota(1, '33.33'), cuota(2, '66.66'), cuota(3, '0.01')]);
    expect(total.toFixed(2)).toBe('100.00');
  });

  it('el total del usuario debe coincidir con el del servidor', () => {
    expect(totalCoincide('100.00', totalDescargado([cuota(1, '33.33'), cuota(2, '66.67')]))).toBe(true);
    expect(totalCoincide('99.99', totalDescargado([cuota(1, '33.33'), cuota(2, '66.67')]))).toBe(false);
  });
});

describe('errorConcurrencia (doble emisión)', () => {
  it('si el updateMany no tomó todas las cuotas → 409', () => {
    expect(errorConcurrencia(2, 2)).toBeNull();
    expect(errorConcurrencia(2, 1)).toMatch(/vuelve a consultar/);
    expect(errorConcurrencia(2, 0)).toMatch(/vuelve a consultar/);
  });
});

describe('extorno (K4)', () => {
  it('motivo obligatorio y solo a un descargo VIGENTE', () => {
    expect(errorExtorno(EstadoDescargo.VIGENTE, 'Se emitió por error')).toBeNull();
    expect(errorExtorno(EstadoDescargo.VIGENTE, ' cort')).toMatch(/mínimo 5/);
    expect(errorExtorno(EstadoDescargo.VIGENTE, 'x'.repeat(201))).toMatch(/200/);
    expect(errorExtorno(EstadoDescargo.EXTORNADO, 'motivo válido')).toMatch(/ya está extornado/);
  });

  it('cada cuota vuelve a su estadoAnterior guardado', () => {
    const restauradas = lineasRestauracion([
      { cuentaCorrienteId: 11, estadoAnterior: PENDIENTE },
      { cuentaCorrienteId: 12, estadoAnterior: CANCELADO },
      { cuentaCorrienteId: 13, estadoAnterior: DESCARGADO },
    ]);
    expect(restauradas).toEqual([
      { cuentaId: 11, estado: PENDIENTE },
      { cuentaId: 12, estado: CANCELADO },
      { cuentaId: 13, estado: DESCARGADO },
    ]);
  });

  it('derecho PENDIENTE → ANULADO; derecho cobrado → 409', () => {
    expect(errorDerecho(PENDIENTE)).toBeNull();
    expect(derechoRestaurado(PENDIENTE)).toBe(ANULADO);
    expect(errorDerecho(CANCELADO)).toMatch(/Extorna antes el recibo/);
    expect(derechoRestaurado(CANCELADO)).toBeNull();
  });

  it('derecho ya extornado (sin cobro) y sin derecho (tasa 0)', () => {
    expect(errorDerecho(EXTORNADO)).toBeNull();
    expect(derechoRestaurado(EXTORNADO)).toBe(ANULADO);
    expect(errorDerecho(null)).toBeNull();
    expect(derechoRestaurado(null)).toBeNull();
  });
});

describe('referenciaDescargo (K2)', () => {
  it('forma "DESC 2026-000001"', () => {
    expect(referenciaDescargo(2026, '000001')).toBe('DESC 2026-000001');
  });
});
