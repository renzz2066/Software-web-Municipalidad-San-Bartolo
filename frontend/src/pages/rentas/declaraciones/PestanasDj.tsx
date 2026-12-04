import { NavLink } from 'react-router-dom'
import { RUTA_DJ } from './djApi'

// Pestañas de Declaraciones Juradas (specs/rentas-pantallas-lurin-v1.md, D1 y D3).
const PESTANAS = [
  { ruta: RUTA_DJ, texto: 'Por contribuyente', icono: 'bi bi-person-vcard' },
  { ruta: `${RUTA_DJ}/buscar`, texto: 'Buscar por número', icono: 'bi bi-search' },
  { ruta: `${RUTA_DJ}/prorrogas`, texto: 'Prórrogas', icono: 'bi bi-calendar-plus' },
]

export function PestanasDj() {
  return (
    <nav aria-label="Secciones de Declaraciones Juradas" className="mt-4 flex flex-wrap gap-1 border-b border-borde">
      {PESTANAS.map((p) => (
        <NavLink
          key={p.ruta}
          to={p.ruta}
          end
          className={({ isActive }) =>
            `-mb-px rounded-t-md border px-3 py-2 text-sm font-medium focus-visible:outline-3 focus-visible:outline-turquesa ${
              isActive
                ? 'border-borde border-b-arena-claro bg-arena-claro text-mar-profundo'
                : 'border-transparent text-slate-600 hover:text-mar-profundo'
            }`
          }
        >
          <i aria-hidden="true" className={`${p.icono} mr-1`} />
          {p.texto}
        </NavLink>
      ))}
    </nav>
  )
}
