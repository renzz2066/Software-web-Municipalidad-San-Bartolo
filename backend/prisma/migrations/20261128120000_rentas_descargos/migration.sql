-- Descargos de deuda (specs/rentas-descargos-v1.md, Fase A). Estilo Lurín S_DESCARGOS:
-- cabecera (correlativo DESC) + detalle por cuota. Nada se borra: el extorno restaura.
-- Parte 1: generado por prisma migrate diff (from lab -> schema).

CREATE TYPE "EstadoDescargo" AS ENUM ('VIGENTE', 'EXTORNADO');

-- AlterEnum
ALTER TYPE "EstadoCuenta" ADD VALUE 'DESCARGADO';

-- AlterTable
ALTER TABLE "cuenta_corriente" ADD COLUMN     "descargoId" INTEGER;

-- CreateTable
CREATE TABLE "descargos" (
    "id" SERIAL NOT NULL,
    "anio" INTEGER NOT NULL,
    "numero" VARCHAR(6) NOT NULL,
    "contribuyenteId" INTEGER NOT NULL,
    "motivo" VARCHAR(20) NOT NULL,
    "detalle" VARCHAR(500),
    "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "totalDeuda" DECIMAL(12,2) NOT NULL,
    "derecho" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "estado" "EstadoDescargo" NOT NULL DEFAULT 'VIGENTE',
    "motivoExtorno" VARCHAR(200),
    "extornadoPorId" INTEGER,
    "fechaExtorno" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "creadoPorId" INTEGER,

    CONSTRAINT "descargos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "descargo_cuotas" (
    "id" SERIAL NOT NULL,
    "descargoId" INTEGER NOT NULL,
    "cuentaCorrienteId" INTEGER NOT NULL,
    "importe" DECIMAL(12,2) NOT NULL,
    "estadoAnterior" "EstadoCuenta" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "descargo_cuotas_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "descargos_contribuyenteId_fecha_idx" ON "descargos"("contribuyenteId", "fecha");

-- CreateIndex
CREATE INDEX "descargos_motivo_idx" ON "descargos"("motivo");

-- CreateIndex
CREATE INDEX "descargos_estado_idx" ON "descargos"("estado");

-- CreateIndex
CREATE UNIQUE INDEX "descargos_anio_numero_key" ON "descargos"("anio", "numero");

-- CreateIndex
CREATE INDEX "descargo_cuotas_descargoId_idx" ON "descargo_cuotas"("descargoId");

-- CreateIndex
CREATE INDEX "descargo_cuotas_cuentaCorrienteId_idx" ON "descargo_cuotas"("cuentaCorrienteId");

-- CreateIndex
CREATE INDEX "cuenta_corriente_descargoId_idx" ON "cuenta_corriente"("descargoId");

-- AddForeignKey
ALTER TABLE "cuenta_corriente" ADD CONSTRAINT "cuenta_corriente_descargoId_fkey" FOREIGN KEY ("descargoId") REFERENCES "descargos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "descargos" ADD CONSTRAINT "descargos_contribuyenteId_fkey" FOREIGN KEY ("contribuyenteId") REFERENCES "contribuyentes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "descargos" ADD CONSTRAINT "descargos_extornadoPorId_fkey" FOREIGN KEY ("extornadoPorId") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "descargos" ADD CONSTRAINT "descargos_creadoPorId_fkey" FOREIGN KEY ("creadoPorId") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "descargo_cuotas" ADD CONSTRAINT "descargo_cuotas_descargoId_fkey" FOREIGN KEY ("descargoId") REFERENCES "descargos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "descargo_cuotas" ADD CONSTRAINT "descargo_cuotas_cuentaCorrienteId_fkey" FOREIGN KEY ("cuentaCorrienteId") REFERENCES "cuenta_corriente"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Parte 2: auditoría (triggers PG, specs/auditoria-v1.md). Un descargo mueve deuda.
SELECT auditoria_habilitar('descargos');
SELECT auditoria_habilitar('descargo_cuotas');
