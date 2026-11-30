import { Navigate, useLocation } from 'react-router-dom'
import { rutaNueva } from './registroTributario'

// M3 (specs/rentas-pantallas-lurin-v1.md): los enlaces viejos conservan consulta y ancla.
export function RedirigeRegistroTributario() {
  const { pathname, search, hash } = useLocation()
  return <Navigate to={`${rutaNueva(pathname)}${search}${hash}`} replace />
}
