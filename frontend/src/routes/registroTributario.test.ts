import { describe, expect, it } from 'vitest'
import { rutaNueva } from './registroTributario'

// M3 (specs/rentas-pantallas-lurin-v1.md): los enlaces viejos de Registro Tributario siguen sirviendo.
describe('rutaNueva', () => {
  it.each([
    ['/rentas/registro-tributario', '/rentas/personas'],
    ['/rentas/registro-tributario/', '/rentas/personas'],
    ['/rentas/registro-tributario/contribuyentes/12', '/rentas/personas/12'],
    ['/rentas/registro-tributario/contribuyentes/12/estado-cuenta', '/rentas/personas/12/estado-cuenta'],
    ['/rentas/registro-tributario/contribuyentes/nuevo', '/rentas/personas/nuevo'],
    ['/rentas/registro-tributario/predios/7', '/rentas/predios/7'],
    ['/rentas/registro-tributario/declaraciones', '/rentas/declaraciones/buscar'],
    ['/rentas/registro-tributario/declaraciones/', '/rentas/declaraciones/buscar'],
    ['/rentas/registro-tributario/declaraciones/prorrogas', '/rentas/declaraciones/prorrogas'],
    ['/rentas/registro-tributario/declaraciones/5/editar', '/rentas/declaraciones/5/editar'],
    ['/rentas/registro-tributario/direcciones/3', '/rentas/maestros/direcciones/3'],
    ['/rentas/registro-tributario/valores/9', '/rentas/declaraciones/valores/9'],
    ['/rentas/registro-tributario/desconocido/1', '/rentas/personas'],
  ])('%s → %s', (vieja, nueva) => {
    expect(rutaNueva(vieja)).toBe(nueva)
  })
})
