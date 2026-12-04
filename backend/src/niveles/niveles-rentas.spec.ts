import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { NivelGuard } from '../auth/guards/nivel.guard.js';
import { ContribuyentesController } from '../contribuyentes/contribuyentes.controller.js';
import { DeclaracionesController } from '../declaraciones/declaraciones.controller.js';
import { PrediosController } from '../predios/predios.controller.js';
import { EstadoCuentaController } from '../rentas/estado-cuenta/estado-cuenta.controller.js';
import { lecturaRegistro, NIVELES_REGISTRO } from './niveles-rentas.js';

// specs/rentas-pantallas-lurin-v1.md, M2 y D-a: leer con cualquiera de los tres niveles,
// escribir solo con el propio. Se prueba el guard real con la metadata real de los controladores.
function puede(niveles: string[], clase: { prototype: object }, metodo: string): boolean {
  const handler = (clase.prototype as Record<string, unknown>)[metodo] as () => unknown;
  const contexto = {
    getHandler: () => handler,
    getClass: () => clase,
    switchToHttp: () => ({ getRequest: () => ({ user: { niveles } }) }),
  } as unknown as ExecutionContext;
  return new NivelGuard(new Reflector()).canActivate(contexto);
}

const SOLO_PERSONAS = ['rentas.personas'];
const SOLO_PREDIOS = ['rentas.predios'];
const SOLO_DJ = ['rentas.declaraciones'];

describe('Niveles de Personas, Predios y DJ', () => {
  it('lecturaRegistro pone el nivel propio primero (la auditoría lo toma como módulo)', () => {
    expect(lecturaRegistro('rentas.predios')).toEqual(['rentas.predios', 'rentas.personas', 'rentas.declaraciones']);
    expect([...NIVELES_REGISTRO].sort()).toEqual([...lecturaRegistro('rentas.declaraciones')].sort());
  });

  it('cualquiera de los tres niveles lee personas, predios y DJ', () => {
    for (const niveles of [SOLO_PERSONAS, SOLO_PREDIOS, SOLO_DJ]) {
      expect(puede(niveles, ContribuyentesController, 'findOne')).toBe(true);
      expect(puede(niveles, PrediosController, 'buscar')).toBe(true);
      expect(puede(niveles, DeclaracionesController, 'findOne')).toBe(true);
      expect(puede(niveles, DeclaracionesController, 'hojaResumen')).toBe(true);
    }
  });

  it('solo Declaraciones Juradas escribe DJ', () => {
    expect(puede(SOLO_DJ, DeclaracionesController, 'anular')).toBe(true);
    expect(puede(SOLO_PERSONAS, DeclaracionesController, 'anular')).toBe(false);
    expect(puede(SOLO_PREDIOS, DeclaracionesController, 'registrar')).toBe(false);
    expect(puede(SOLO_PERSONAS, DeclaracionesController, 'liquidar')).toBe(false);
  });

  it('solo Personas escribe personas y solo Predios escribe el maestro del predio', () => {
    expect(puede(SOLO_PERSONAS, ContribuyentesController, 'create')).toBe(true);
    expect(puede(SOLO_DJ, ContribuyentesController, 'cambiarEstado')).toBe(false);
    expect(puede(SOLO_PREDIOS, PrediosController, 'actualizarMaestro')).toBe(true);
    expect(puede(SOLO_PERSONAS, PrediosController, 'actualizarMaestro')).toBe(false);
  });

  it('sin ninguno de los tres (ni el nivel viejo) no entra', () => {
    expect(puede(['rentas.registro-tributario'], ContribuyentesController, 'findOne')).toBe(false);
    expect(puede([], PrediosController, 'buscar')).toBe(false);
  });

  it('Descargos (K6) busca al contribuyente y ve su deuda, pero no lo edita', () => {
    const SOLO_DESCARGOS = ['rentas.descargos'];
    expect(puede(SOLO_DESCARGOS, ContribuyentesController, 'buscar')).toBe(true);
    expect(puede(SOLO_DESCARGOS, EstadoCuentaController, 'generar')).toBe(true);
    expect(puede(SOLO_DESCARGOS, ContribuyentesController, 'findOne')).toBe(false);
    expect(puede(SOLO_DESCARGOS, ContribuyentesController, 'create')).toBe(false);
    for (const niveles of [SOLO_PERSONAS, SOLO_PREDIOS, SOLO_DJ]) {
      expect(puede(niveles, ContribuyentesController, 'buscar')).toBe(true);
      expect(puede(niveles, EstadoCuentaController, 'generar')).toBe(true);
    }
    expect(puede(['rentas.registro-tributario'], EstadoCuentaController, 'generar')).toBe(false);
  });
});
