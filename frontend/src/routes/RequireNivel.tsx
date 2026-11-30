import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { useAccesos } from '../context/AccesosContext'

// Con una lista basta con UNO de los códigos (igual que @RequireNivel del backend).
export function RequireNivel({ codigo, children }: { codigo: string | string[]; children: ReactNode }) {
  const { tiene, isLoading } = useAccesos()

  if (isLoading) {
    return null
  }

  const codigos = Array.isArray(codigo) ? codigo : [codigo]
  if (!codigos.some((c) => tiene(c))) {
    return <Navigate to="/" replace />
  }

  return <>{children}</>
}
