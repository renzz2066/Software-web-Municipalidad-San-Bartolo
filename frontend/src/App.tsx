import type { ReactNode } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { Login } from './pages/Login'
import { Dashboard } from './pages/Dashboard'
import { Accesibilidad } from './pages/Accesibilidad'
import { Usuarios } from './pages/accesibilidad/Usuarios'
import { NuevoUsuario } from './pages/accesibilidad/NuevoUsuario'
import { EditarUsuario } from './pages/accesibilidad/EditarUsuario'
import { Roles } from './pages/accesibilidad/Roles'
import { NuevoRol } from './pages/accesibilidad/NuevoRol'
import { EditarRol } from './pages/accesibilidad/EditarRol'
import { Niveles } from './pages/accesibilidad/Niveles'
import { AccesosPorRol } from './pages/accesibilidad/AccesosPorRol'
import { Auditoria } from './pages/tablero/Auditoria'
import { PriorizacionCobranza } from './pages/tablero/PriorizacionCobranza'
import { ModuloPlaceholder } from './pages/accesibilidad/ModuloPlaceholder'
import { ModuloHub } from './pages/modulos/ModuloHub'
import { MODULOS } from './pages/modulos/catalogo'
import { Maestros } from './pages/rentas/maestros/Maestros'
import { CalculoMasivo } from './pages/rentas/calculo/CalculoMasivo'
import { Contribuyentes } from './pages/rentas/contribuyentes/Contribuyentes'
import { ContribuyenteForm } from './pages/rentas/contribuyentes/ContribuyenteForm'
import { FichaContribuyente } from './pages/rentas/contribuyentes/FichaContribuyente'
import { Direcciones } from './pages/rentas/direcciones/Direcciones'
import { FichaDireccion } from './pages/rentas/direcciones/FichaDireccion'
import { Declaraciones } from './pages/rentas/declaraciones/Declaraciones'
import { DjFormulario } from './pages/rentas/declaraciones/DjFormulario'
import { FichaDj } from './pages/rentas/declaraciones/FichaDj'
import { Prorrogas } from './pages/rentas/declaraciones/Prorrogas'
import { DeclaracionesContribuyente } from './pages/rentas/declaraciones/DeclaracionesContribuyente'
import { DeclaracionPredial } from './pages/rentas/declaraciones/DeclaracionPredial'
import { Predio } from './pages/rentas/predios/Predio'
import { Predios } from './pages/rentas/predios/Predios'
import { RedirigeDjV1 } from './pages/rentas/predios/RedirigeDjV1'
import { EstadoCuentaImprimible } from './pages/rentas/estado-cuenta/EstadoCuentaImprimible'
import { ControlRecaudacion } from './pages/rentas/valores/ControlRecaudacion'
import { ValorImprimible } from './pages/rentas/valores/ValorImprimible'
import { ConvenioImprimible } from './pages/rentas/fraccionamiento/ConvenioImprimible'
import { MemorandumImprimible } from './pages/rentas/transferencias/MemorandumImprimible'
import { Calculadora } from './pages/utilitarios/calculadora/Calculadora'
import { Calendario } from './pages/utilitarios/calendario/Calendario'
import { BuscadorUniversal } from './pages/utilitarios/buscador/BuscadorUniversal'
import { Exportar } from './pages/utilitarios/exportar/Exportar'
import { Cobro } from './pages/caja/Cobro'
import { Fiscalizacion } from './pages/rentas/fiscalizacion/Fiscalizacion'
import { Expediente } from './pages/rentas/fiscalizacion/Expediente'
import { FichaInspeccion } from './pages/rentas/fiscalizacion/FichaInspeccion'
import { RequerimientoImprimible } from './pages/rentas/fiscalizacion/RequerimientoImprimible'
import { ReciboImprimible } from './pages/caja/ReciboImprimible'
import { Extornos } from './pages/caja/Extornos'
import { Reportes } from './pages/caja/Reportes'
import { CierreCaja, CierreImprimible } from './pages/caja/CierreCaja'
import { Descargos } from './pages/rentas/descargos/Descargos'
import { DescargoImprimible } from './pages/rentas/descargos/DescargoImprimible'
import { AppShell } from './components/layout/AppShell'
import { RecepcionTransferencia } from './pages/coactiva/recepcion-transferencia/RecepcionTransferencia'
import { AsignarValores } from './pages/coactiva/asignar-valores/AsignarValores'
import { ProtectedRoute } from './routes/ProtectedRoute'
import { RequireNivel } from './routes/RequireNivel'
import { NIVELES_DIRECCIONES, NIVELES_REGISTRO } from './routes/registroTributario'
import { RedirigeRegistroTributario } from './routes/RedirigeRegistroTributario'

// Submódulos ya implementados; el resto muestra "En construcción".
const PAGINAS_SUBMODULO: Record<string, ReactNode> = {
  'tablero.auditoria': <Auditoria />,
  'tablero.priorizacion-cobranza': <PriorizacionCobranza />,
  'rentas.maestros': <Maestros />,
  'rentas.personas': <Contribuyentes />,
  'rentas.predios': <Predios />,
  'rentas.declaraciones': <DeclaracionesContribuyente />,
  'rentas.calculo-masivo': <CalculoMasivo />,
  'rentas.control-recaudacion': <ControlRecaudacion />,
  'rentas.fiscalizacion': <Fiscalizacion />,
  'rentas.descargos': <Descargos />,
  'utilitarios.calculadora': <Calculadora />,
  'utilitarios.calendario': <Calendario />,
  'utilitarios.buscador': <BuscadorUniversal />,
  'utilitarios.exportar': <Exportar />,
  'caja.cancelaciones': <Cobro />,
  'caja.extornos': <Extornos />,
  'caja.reportes': <Reportes />,
  'coactivo.recepcion': <RecepcionTransferencia />,
  'coactivo.asignar-valores': <AsignarValores />,
}

function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      {/* Zona autenticada: todo se muestra dentro de AppShell (barra lateral + barra superior).
          /login queda fuera y sin cambios; RequireNivel sigue por ruta. */}
      <Route element={<ProtectedRoute><AppShell /></ProtectedRoute>}>
        <Route
          path="/"
          element={<Dashboard />}
        />
        <Route
          path="/accesibilidad"
          element={
            <RequireNivel codigo="accesibilidad">
              <Accesibilidad />
            </RequireNivel>
          }
        />
        <Route
          path="/accesibilidad/usuarios"
          element={
            <RequireNivel codigo="accesibilidad.usuarios">
              <Usuarios />
            </RequireNivel>
          }
        />
        <Route
          path="/accesibilidad/usuarios/nuevo"
          element={
            <RequireNivel codigo="accesibilidad.usuarios">
              <NuevoUsuario />
            </RequireNivel>
          }
        />
        <Route
          path="/accesibilidad/usuarios/:id/editar"
          element={
            <RequireNivel codigo="accesibilidad.usuarios">
              <EditarUsuario />
            </RequireNivel>
          }
        />
        <Route
          path="/accesibilidad/roles"
          element={
            <RequireNivel codigo="accesibilidad.roles">
              <Roles />
            </RequireNivel>
          }
        />
        <Route
          path="/accesibilidad/roles/nuevo"
          element={
            <RequireNivel codigo="accesibilidad.roles">
              <NuevoRol />
            </RequireNivel>
          }
        />
        <Route
          path="/accesibilidad/roles/:id/editar"
          element={
            <RequireNivel codigo="accesibilidad.roles">
              <EditarRol />
            </RequireNivel>
          }
        />
        <Route
          path="/accesibilidad/niveles"
          element={
            <RequireNivel codigo="accesibilidad.niveles">
              <Niveles />
            </RequireNivel>
          }
        />
        <Route
          path="/accesibilidad/accesos-por-rol"
          element={
            <RequireNivel codigo="accesibilidad.accesos-por-rol">
              <AccesosPorRol />
            </RequireNivel>
          }
        />
        {/* Personas, Predios y Declaraciones Juradas (specs/rentas-pantallas-lurin-v1.md). Leer: cualquiera
            de los tres niveles; registrar o editar: el propio. */}
        <Route
          path="/rentas/personas/nuevo"
          element={
            <RequireNivel codigo="rentas.personas">
              <ContribuyenteForm />
            </RequireNivel>
          }
        />
        <Route
          path="/rentas/personas/:id"
          element={
            <RequireNivel codigo={NIVELES_REGISTRO}>
              <FichaContribuyente />
            </RequireNivel>
          }
        />
        <Route
          path="/rentas/personas/:id/editar"
          element={
            <RequireNivel codigo="rentas.personas">
              <ContribuyenteForm key="editar" />
            </RequireNivel>
          }
        />
        <Route
          path="/rentas/personas/:id/estado-cuenta"
          element={
            <RequireNivel codigo={NIVELES_REGISTRO}>
              <EstadoCuentaImprimible />
            </RequireNivel>
          }
        />
        <Route
          path="/rentas/predios/nuevo"
          element={
            <RequireNivel codigo="rentas.declaraciones">
              <RedirigeDjV1 />
            </RequireNivel>
          }
        />
        <Route
          path="/rentas/predios/:id"
          element={
            <RequireNivel codigo={NIVELES_REGISTRO}>
              <Predio />
            </RequireNivel>
          }
        />
        <Route
          path="/rentas/predios/:id/declaracion"
          element={
            <RequireNivel codigo="rentas.declaraciones">
              <RedirigeDjV1 />
            </RequireNivel>
          }
        />
        <Route
          path="/rentas/declaraciones/buscar"
          element={
            <RequireNivel codigo="rentas.declaraciones">
              <Declaraciones />
            </RequireNivel>
          }
        />
        <Route
          path="/rentas/declaraciones/nueva"
          element={
            <RequireNivel codigo="rentas.declaraciones">
              <DjFormulario key="nueva" />
            </RequireNivel>
          }
        />
        <Route
          path="/rentas/declaraciones/prorrogas"
          element={
            <RequireNivel codigo="rentas.declaraciones">
              <Prorrogas />
            </RequireNivel>
          }
        />
        <Route
          path="/rentas/declaraciones/declaracion-predial/:hrId/:dpId"
          element={
            <RequireNivel codigo={NIVELES_REGISTRO}>
              <DeclaracionPredial />
            </RequireNivel>
          }
        />
        <Route
          path="/rentas/declaraciones/valores/:id"
          element={
            <RequireNivel codigo={NIVELES_REGISTRO}>
              <ValorImprimible />
            </RequireNivel>
          }
        />
        <Route
          path="/rentas/declaraciones/:id"
          element={
            <RequireNivel codigo={NIVELES_REGISTRO}>
              <FichaDj />
            </RequireNivel>
          }
        />
        <Route
          path="/rentas/declaraciones/:id/editar"
          element={
            <RequireNivel codigo="rentas.declaraciones">
              <DjFormulario key="editar" />
            </RequireNivel>
          }
        />
        <Route
          path="/rentas/maestros/direcciones"
          element={
            <RequireNivel codigo={NIVELES_DIRECCIONES}>
              <Direcciones />
            </RequireNivel>
          }
        />
        <Route
          path="/rentas/maestros/direcciones/nueva"
          element={
            <RequireNivel codigo={NIVELES_DIRECCIONES}>
              <FichaDireccion key="nueva" />
            </RequireNivel>
          }
        />
        <Route
          path="/rentas/maestros/direcciones/:id"
          element={
            <RequireNivel codigo={NIVELES_DIRECCIONES}>
              <FichaDireccion />
            </RequireNivel>
          }
        />
        {/* M3: los enlaces viejos de Registro Tributario llevan a la ruta nueva. */}
        <Route path="/rentas/registro-tributario/*" element={<RedirigeRegistroTributario />} />
        <Route
          path="/rentas/control-recaudacion/valores/:id"
          element={
            <RequireNivel codigo="rentas.control-recaudacion">
              <ValorImprimible />
            </RequireNivel>
          }
        />
        <Route
          path="/rentas/control-recaudacion/convenios/:id"
          element={
            <RequireNivel codigo="rentas.control-recaudacion">
              <ConvenioImprimible />
            </RequireNivel>
          }
        />
        <Route
          path="/rentas/control-recaudacion/transferencias/:id"
          element={
            <RequireNivel codigo="rentas.control-recaudacion">
              <MemorandumImprimible />
            </RequireNivel>
          }
        />
        <Route
          path="/rentas/fiscalizacion/expedientes/:id"
          element={
            <RequireNivel codigo="rentas.fiscalizacion">
              <Expediente />
            </RequireNivel>
          }
        />
        <Route
          path="/rentas/fiscalizacion/expedientes/:id/fichas/:predioId"
          element={
            <RequireNivel codigo="rentas.fiscalizacion">
              <FichaInspeccion />
            </RequireNivel>
          }
        />
        <Route
          path="/rentas/fiscalizacion/valores/:id"
          element={
            <RequireNivel codigo="rentas.fiscalizacion">
              <ValorImprimible />
            </RequireNivel>
          }
        />
        <Route
          path="/rentas/fiscalizacion/expedientes/:id/requerimiento"
          element={
            <RequireNivel codigo="rentas.fiscalizacion">
              <RequerimientoImprimible />
            </RequireNivel>
          }
        />
        <Route
          path="/caja/cierre"
          element={
            <RequireNivel codigo="caja">
              <CierreCaja />
            </RequireNivel>
          }
        />
        <Route
          path="/caja/cierres/:id"
          element={
            <RequireNivel codigo="caja">
              <CierreImprimible />
            </RequireNivel>
          }
        />
        <Route
          path="/caja/recibos/:id"
          element={
            <RequireNivel codigo="caja">
              <ReciboImprimible />
            </RequireNivel>
          }
        />
        <Route
          path="/rentas/descargos/:id"
          element={
            <RequireNivel codigo="rentas.descargos">
              <DescargoImprimible />
            </RequireNivel>
          }
        />
        {MODULOS.map((modulo) => (
          <Route
            key={modulo.codigo}
            path={`/${modulo.codigo}`}
            element={
              <RequireNivel codigo={modulo.codigo}>
                <ModuloHub modulo={modulo} />
              </RequireNivel>
            }
          />
        ))}
        {MODULOS.flatMap((modulo) =>
          modulo.submodulos.map((sub) => (
            <Route
              key={`${modulo.codigo}.${sub.slug}`}
              path={`/${modulo.codigo}/${sub.slug}`}
              element={
                <RequireNivel codigo={`${modulo.codigo}.${sub.slug}`}>
                  {PAGINAS_SUBMODULO[`${modulo.codigo}.${sub.slug}`] ?? (
                    <ModuloPlaceholder
                      icono={sub.icono}
                      titulo={sub.titulo}
                      descripcion={modulo.titulo}
                      volverA={`/${modulo.codigo}`}
                      volverTexto={modulo.titulo}
                    />
                  )}
                </RequireNivel>
              }
            />
          )),
        )}
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

export default App
