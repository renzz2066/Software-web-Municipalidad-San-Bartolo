// Registro Tributario dividido en Personas, Predios y Declaraciones Juradas
// (specs/rentas-pantallas-lurin-v1.md). Mismos códigos que backend/src/niveles/niveles-rentas.ts.
export const NIVELES_REGISTRO = ['rentas.personas', 'rentas.predios', 'rentas.declaraciones']
// X1: Direcciones vive en Maestros y la usan las tres pantallas.
export const NIVELES_DIRECCIONES = ['rentas.maestros', ...NIVELES_REGISTRO]

const VIEJA = '/rentas/registro-tributario'

// M3: ruta vieja → ruta nueva, conservando el resto del camino.
export function rutaNueva(camino: string): string {
  const resto = camino.slice(VIEJA.length).replace(/^\/+/, '')
  const [seccion, ...cola] = resto.split('/')
  const sufijo = cola.filter(Boolean).length ? `/${cola.filter(Boolean).join('/')}` : ''
  switch (seccion) {
    case 'contribuyentes':
      return `/rentas/personas${sufijo}`
    case 'predios':
      return `/rentas/predios${sufijo}`
    case 'declaraciones':
      return sufijo ? `/rentas/declaraciones${sufijo}` : '/rentas/declaraciones/buscar'
    case 'direcciones':
      return `/rentas/maestros/direcciones${sufijo}`
    case 'valores':
      return `/rentas/declaraciones/valores${sufijo}`
    default:
      return '/rentas/personas'
  }
}
