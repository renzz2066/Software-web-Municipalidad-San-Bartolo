// Registro tributario dividido en tres pantallas (specs/rentas-pantallas-lurin-v1.md, M2).
// Leer: basta con cualquiera de los tres (las pantallas se consultan entre sí).
// Escribir: solo con el nivel propio de cada pantalla.
export const NIVEL_PERSONAS = 'rentas.personas';
export const NIVEL_PREDIOS = 'rentas.predios';
export const NIVEL_DECLARACIONES = 'rentas.declaraciones';

export const NIVELES_REGISTRO = [NIVEL_PERSONAS, NIVEL_PREDIOS, NIVEL_DECLARACIONES] as const;

// Lista para @RequireNivel de lectura: el nivel propio va primero porque la auditoría
// registra el primero como módulo del cambio.
export function lecturaRegistro(propio: (typeof NIVELES_REGISTRO)[number]): string[] {
  return [propio, ...NIVELES_REGISTRO.filter((n) => n !== propio)];
}
