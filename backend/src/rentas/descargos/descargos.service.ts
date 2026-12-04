import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { EstadoCuenta, EstadoDescargo, EstadoValor, Prisma } from '@prisma/client';
import type { AuthenticatedUser } from '../../auth/types/jwt-payload.type.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { hoyLima } from '../fechas.js';
import { reservarCorrelativos } from '../correlativos.js';
import { cargarTasas, liquidarCuenta } from '../estado-cuenta/tasas.js';
import {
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

type Tx = Prisma.TransactionClient;

const OPCIONES_TX = { maxWait: 10_000, timeout: 30_000 };
const MAX_DESCARGOS = 200;
const TUPA_DERECHO = 'DESCARGO'; // arancel provisorio (decisión 2)
const TRIBUTO_DERECHO = 'DESCARGO'; // Tributo.codigo admite 10 caracteres
const VALOR_CON_TRAMITE: EstadoValor[] = [EstadoValor.EMITIDO, EstadoValor.NOTIFICADO, EstadoValor.COACTIVO];

export interface EntradaDescargo {
  contribuyenteId: number;
  motivo: string;
  detalle?: string | null;
  cuentaIds: number[];
  totalEsperado: number; // total que vio el usuario en pantalla
}

export interface FiltrosDescargos {
  anio?: number;
  numero?: string; // "2026-000001" o "1"
  contribuyenteId?: number;
  motivo?: string;
  fecha?: string; // AAAA-MM-DD
}

const SELECT_CUOTA = {
  id: true,
  contribuyenteId: true,
  estado: true,
  anioFiscal: true,
  cuota: true,
  importe: true,
  derechoEmision: true,
  fechaVencimiento: true,
  tributo: { select: { codigo: true, nombre: true, tipo: true } },
  valorDetalles: {
    where: { valor: { estado: { in: VALOR_CON_TRAMITE } } },
    select: { valor: { select: { tipo: true, anio: true, numero: true } } },
    take: 1,
  },
} as const;

const n2 = (x: Prisma.Decimal) => x.toFixed(2);
const nombreDe = (u: { nombres: string; apellidos: string } | null) => (u ? `${u.nombres} ${u.apellidos}`.trim() : null);

// Descargo de deuda (specs/rentas-descargos-v1.md, K1–K5). Estilo Lurín S_DESCARGOS: un documento
// con correlativo DESC que baja cuotas PENDIENTE → DESCARGADO y, si el TUPA tiene tasa, genera la
// cuota del derecho por cobrar en Caja. Nada se borra: el extorno restaura el estado exacto de
// cada cuota (estadoAnterior) y resuelve el derecho (K4).
@Injectable()
export class DescargosService {
  constructor(private readonly prisma: PrismaService) {}

  // Tasa vigente del derecho para el preview de la emisión (K1).
  async derecho() {
    const [tupa, tributo] = await Promise.all([
      this.prisma.tupa.findUnique({ where: { codigo: TUPA_DERECHO } }),
      this.prisma.tributo.findUnique({ where: { codigo: TRIBUTO_DERECHO }, select: { id: true, nombre: true, activo: true } }),
    ]);
    const tasa = tupa?.activo ? tupa.tasa : null;
    return {
      codigo: TUPA_DERECHO,
      glosa: tupa?.glosa ?? 'Derecho por emisión de documento de descargo',
      tasa: n2(tupa?.tasa ?? new Prisma.Decimal(0)),
      activo: tupa?.activo ?? false,
      tributo: tributo ?? null,
      // Sin tupa activa, sin tasa o sin tributo no se genera cuota: el derecho queda en 0 (decisión 2).
      generaCuota: tasa !== null && tasa.gt(0) && (tributo?.activo ?? false),
    };
  }

  // Emisión (K1–K3): valida, reclama las cuotas con updateMany…PENDIENTE (patrón caja, 409 si otra
  // emisión se adelantó) y crea el documento + detalle + cuota de derecho en una sola transacción.
  async emitir(entrada: EntradaDescargo, usuario: AuthenticatedUser) {
    const error = errorEmision(entrada);
    if (error) {
      throw new BadRequestException(error);
    }
    const fecha = hoyLima();
    const anio = Number(fecha.slice(0, 4));
    const ids = [...new Set(entrada.cuentaIds)];
    const { id, enValor } = await this.prisma.$transaction(async (tx) => {
      const [{ ipm, tim }, cuentas] = await Promise.all([cargarTasas(tx), this.cuotas(tx, ids)]);
      if (cuentas.length !== ids.length) {
        throw new BadRequestException('Alguna cuota ya no existe; vuelve a consultar');
      }
      // Lo que se descarga es lo liquidado a hoy (mismas reglas que el estado de cuenta).
      const cuotas = cuentas.map((c) => ({ id: c.id, contribuyenteId: c.contribuyenteId, estado: c.estado, total: liquidarCuenta(c, fecha, ipm, tim).total }));
      const errorEstado = errorCuotas(cuotas, entrada.contribuyenteId);
      if (errorEstado) {
        throw new ConflictException(errorEstado);
      }
      const total = totalDescargado(cuotas);
      if (!totalCoincide(entrada.totalEsperado, total)) {
        throw new ConflictException(`La deuda cambió: a la fecha el total es S/ ${total}. Vuelve a consultar antes de emitir`);
      }

      const tupa = await tx.tupa.findUnique({ where: { codigo: TUPA_DERECHO } });
      const derecho = tupa?.activo ? tupa.tasa : new Prisma.Decimal(0);

      const [numero] = await reservarCorrelativos(tx, 'DESC', anio);
      // Reclama cada cuota solo si sigue PENDIENTE: dos emisiones nunca bajan la misma (K1).
      const { count } = await tx.cuentaCorriente.updateMany({
        where: { id: { in: ids }, estado: EstadoCuenta.PENDIENTE },
        data: { estado: EstadoCuenta.DESCARGADO },
      });
      const conflicto = errorConcurrencia(ids.length, count);
      if (conflicto) {
        throw new ConflictException(conflicto);
      }

      const descargo = await tx.descargo.create({
        data: {
          anio,
          numero,
          contribuyenteId: entrada.contribuyenteId,
          motivo: entrada.motivo,
          detalle: entrada.detalle?.trim() || null,
          totalDeuda: total,
          derecho,
          creadoPorId: usuario.id,
        },
        select: { id: true },
      });
      await tx.descargoCuota.createMany({
        data: cuotas.map((c) => ({ descargoId: descargo.id, cuentaCorrienteId: c.id, importe: c.total, estadoAnterior: c.estado })),
      });

      if (derecho.gt(0)) {
        const tributo = await tx.tributo.findUnique({ where: { codigo: TRIBUTO_DERECHO }, select: { id: true, activo: true } });
        if (!tributo?.activo) {
          throw new ConflictException('Falta el tributo DESCARGO (corre `npx prisma db seed`): no se puede generar el derecho');
        }
        // K3: la cuota del derecho queda PENDIENTE por cobrar en Caja (decisión 3).
        await tx.cuentaCorriente.create({
          data: {
            contribuyenteId: entrada.contribuyenteId,
            tributoId: tributo.id,
            anioFiscal: anio,
            cuota: 0,
            importe: derecho,
            estado: EstadoCuenta.PENDIENTE,
            descargoId: descargo.id,
            creadoPorId: usuario.id,
          },
          select: { id: true },
        });
      }
      return { id: descargo.id, enValor: cuentasEnValor(cuentas) };
    }, OPCIONES_TX);

    // Aviso (no bloquea): los valores OP/RD siguen vigentes con saldo 0 (spec, "no se hace").
    const avisos = enValor
      ? [`Hay ${enValor} cuota(s) en una OP/RD vigente: el valor quedará con un saldo menor (la deuda ya no es exigible).`]
      : [];
    return { ...(await this.obtener(id)), avisos };
  }

  // Consulta (K5): por año, número, contribuyente, motivo o fecha.
  async listar(f: FiltrosDescargos) {
    const where: Prisma.DescargoWhereInput = {};
    if (f.numero) {
      const [a, n] = f.numero.includes('-') ? f.numero.split('-') : [null, f.numero];
      if (!/^\d{1,7}$/.test(n) || (a !== null && !/^\d{4}$/.test(a))) {
        throw new BadRequestException('El número de descargo debe tener la forma 2026-000001 o 1');
      }
      where.numero = n.padStart(6, '0');
      if (a) where.anio = Number(a);
    }
    if (f.anio) {
      if (!/^\d{4}$/.test(String(f.anio))) throw new BadRequestException('El año debe tener formato AAAA');
      where.anio = f.anio;
    }
    if (f.contribuyenteId) where.contribuyenteId = f.contribuyenteId;
    if (f.motivo) where.motivo = f.motivo;
    if (f.fecha) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(f.fecha) || Number.isNaN(Date.parse(f.fecha))) {
        throw new BadRequestException('La fecha debe tener formato AAAA-MM-DD');
      }
      const inicio = new Date(`${f.fecha}T00:00:00.000Z`);
      const fin = new Date(inicio.getTime() + 86_400_000);
      where.fecha = { gte: inicio, lt: fin };
    }

    const descargos = await this.prisma.descargo.findMany({
      where,
      select: {
        id: true,
        anio: true,
        numero: true,
        fecha: true,
        motivo: true,
        detalle: true,
        totalDeuda: true,
        derecho: true,
        estado: true,
        contribuyente: { select: { id: true, tipoDoc: true, numDoc: true, nombreCompleto: true } },
        creadoPor: { select: { usuario: true } },
        _count: { select: { cuotas: true } },
      },
      orderBy: [{ fecha: 'desc' }, { id: 'desc' }],
      take: MAX_DESCARGOS,
    });
    return descargos.map(({ anio, numero, fecha, totalDeuda, derecho, creadoPor, _count, ...d }) => ({
      ...d,
      numero: `${anio}-${numero}`,
      fecha: fecha.toISOString(),
      totalDeuda: n2(totalDeuda),
      derecho: n2(derecho),
      emisor: creadoPor?.usuario ?? null,
      cuotas: _count.cuotas,
    }));
  }

  // Detalle del documento (K2/K5): contribuyente, motivo, cuotas con su estado y el derecho.
  async obtener(id: number) {
    const d = await this.prisma.descargo.findUnique({
      where: { id },
      include: {
        contribuyente: { select: { id: true, tipoDoc: true, numDoc: true, nombreCompleto: true, direccionFiscal: true, codigoLegacy: true } },
        creadoPor: { select: { id: true, usuario: true, nombres: true, apellidos: true } },
        extornadoPor: { select: { id: true, usuario: true, nombres: true, apellidos: true } },
        cuotas: {
          select: {
            id: true,
            importe: true,
            estadoAnterior: true,
            cuentaCorriente: {
              select: {
                id: true,
                anioFiscal: true,
                cuota: true,
                estado: true,
                tributo: { select: { codigo: true, nombre: true, tipo: true } },
                predio: { select: { id: true, numero: true, manzana: true, lote: true, via: { select: { tipoVia: true, nombre: true } } } },
              },
            },
          },
        },
        cuentasDerecho: { select: { id: true, estado: true, importe: true, tributo: { select: { codigo: true, nombre: true } } } },
      },
    });
    if (!d) {
      throw new NotFoundException('El descargo no existe');
    }
    const derechoCuota = d.cuentasDerecho[0] ?? null;
    return {
      id: d.id,
      anio: d.anio,
      numero: `${d.anio}-${d.numero}`,
      referencia: referenciaDescargo(d.anio, d.numero), // K2
      fecha: d.fecha.toISOString(),
      motivo: d.motivo,
      detalle: d.detalle,
      totalDeuda: n2(d.totalDeuda),
      derecho: n2(d.derecho),
      estado: d.estado,
      contribuyente: d.contribuyente,
      emisor: d.creadoPor ? { id: d.creadoPor.id, usuario: d.creadoPor.usuario, nombre: nombreDe(d.creadoPor) } : null,
      extorno:
        d.estado === EstadoDescargo.EXTORNADO
          ? { motivo: d.motivoExtorno, fecha: d.fechaExtorno?.toISOString() ?? null, por: nombreDe(d.extornadoPor) }
          : null,
      derechoCuota: derechoCuota
        ? { id: derechoCuota.id, estado: derechoCuota.estado, importe: n2(derechoCuota.importe), tributo: derechoCuota.tributo }
        : null,
      lineas: d.cuotas
        .map((c) => ({
          id: c.id,
          cuentaId: c.cuentaCorriente.id,
          anio: c.cuentaCorriente.anioFiscal,
          cuota: c.cuentaCorriente.cuota,
          tributo: c.cuentaCorriente.tributo,
          predio: c.cuentaCorriente.predio,
          importe: n2(c.importe),
          estadoAnterior: c.estadoAnterior,
          estado: c.cuentaCorriente.estado,
        }))
        .sort((a, b) => a.anio - b.anio || a.tributo.codigo.localeCompare(b.tributo.codigo) || a.cuota - b.cuota),
    };
  }

  // Extorno (K4): inverso exacto de la emisión, con motivo y autor. Nunca borra.
  async extornar(id: number, motivo: string, usuario: AuthenticatedUser) {
    await this.prisma.$transaction(async (tx) => {
      const d = await tx.descargo.findUnique({
        where: { id },
        select: {
          estado: true,
          cuotas: { select: { cuentaCorrienteId: true, estadoAnterior: true } },
          cuentasDerecho: { select: { id: true, estado: true } },
        },
      });
      if (!d) {
        throw new NotFoundException('El descargo no existe');
      }
      const error = errorExtorno(d.estado, motivo);
      if (error) {
        if (d.estado !== EstadoDescargo.VIGENTE) throw new ConflictException(error);
        throw new BadRequestException(error);
      }
      const derechoCuota = d.cuentasDerecho[0] ?? null;
      const errorD = errorDerecho(derechoCuota?.estado ?? null);
      if (errorD) {
        throw new ConflictException(errorD);
      }

      const { count } = await tx.descargo.updateMany({
        where: { id, estado: EstadoDescargo.VIGENTE },
        data: { estado: EstadoDescargo.EXTORNADO, motivoExtorno: motivo.trim(), extornadoPorId: usuario.id, fechaExtorno: new Date() },
      });
      if (count === 0) {
        throw new ConflictException('El descargo ya fue extornado por otro usuario; recarga la página');
      }
      // Cada cuota vuelve a su estadoAnterior guardado en el detalle (no se adivina).
      const restauradas = lineasRestauracion(d.cuotas);
      for (const estado of new Set(restauradas.map((l) => l.estado))) {
        const aRestaurar = restauradas.filter((l) => l.estado === estado).map((l) => l.cuentaId);
        const r = await tx.cuentaCorriente.updateMany({ where: { id: { in: aRestaurar }, estado: EstadoCuenta.DESCARGADO }, data: { estado } });
        if (r.count !== aRestaurar.length) {
          throw new ConflictException('Alguna cuota ya no está descargada; revisa su estado de cuenta');
        }
      }
      // El derecho solo se anula si sigue PENDIENTE; si ya fue cobrado → 409 (K4).
      const restaurado = derechoRestaurado(derechoCuota?.estado ?? null);
      if (derechoCuota && restaurado && derechoCuota.estado !== EstadoCuenta.ANULADO) {
        await tx.cuentaCorriente.updateMany({ where: { id: derechoCuota.id, estado: derechoCuota.estado }, data: { estado: restaurado } });
      }
    }, OPCIONES_TX);
    return this.obtener(id);
  }

  private async cuotas(db: PrismaService | Tx, ids: number[]) {
    return db.cuentaCorriente.findMany({ where: { id: { in: ids } }, select: SELECT_CUOTA });
  }
}

const cuentasEnValor = (cuentas: { valorDetalles: unknown[] }[]) => cuentas.filter((c) => c.valorDetalles.length > 0).length;
