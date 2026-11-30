import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { EstadoRegistro, GrupoCatalogo, MotivoDeclaracion, Prisma } from '@prisma/client';
import { CatalogosService } from '../catalogos/catalogos.service.js';
import { errorCoordenadas } from '../direcciones/direccion.reglas.js';
import { DireccionesService } from '../direcciones/direcciones.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { hoyLima } from '../rentas/fechas.js';
import { iso } from '../rentas/estado-cuenta/tasas.js';
import { vencePlazoDJ, esExtemporanea } from '../rentas/fiscalizacion/multas.reglas.js';
import { DatosPredioDto, DeclaracionDto } from './dto/declaracion.dto.js';
import { MaestroPredioDto, PredioBeneficioDto, RevocarPredioBeneficioDto } from './dto/predio.dto.js';
import {
  LADOS,
  asociacionEnAnio,
  errorBeneficioPredio,
  errorLinderos,
  seSolapan,
} from './predio.reglas.js';

type Tx = Prisma.TransactionClient;
type Construccion = Pick<DeclaracionDto, 'pisos' | 'otrasInstalaciones'>;


export const INCLUDE_PREDIO = {
  direccion: { select: { id: true, direccion: true, activo: true } },
  zona: { select: { id: true, codigo: true, nombre: true } },
  urbanizacion: { select: { id: true, codigo: true, nombre: true } },
  via: { select: { id: true, tipoVia: true, nombre: true } },
  pisos: { orderBy: { nivel: 'asc' } },
  otrasInstalaciones: { orderBy: { id: 'asc' } },
  contribuyentes: {
    where: { estado: EstadoRegistro.ACTIVO },
    select: {
      porcentaje: true,
      esPrincipal: true,
      fechaAdquisicion: true,
      condicion: true,
      contribuyente: { select: { id: true, tipoDoc: true, numDoc: true, nombreCompleto: true } },
    },
    orderBy: [{ esPrincipal: 'desc' }, { contribuyenteId: 'asc' }],
  },
} satisfies Prisma.PredioInclude;

// El código catastral identifica al predio (IDCATASTRO, único). Sin esta validación el duplicado
// llega a Prisma como P2002 y el usuario ve un 500 con stack en vez de un aviso claro.
export async function asegurarCodigoCatastroUnico(tx: Tx, codigoCatastro: string | null, predioId: number | null) {
  if (!codigoCatastro) return;
  const otro = await tx.predio.findFirst({
    where: { codigoCatastro, ...(predioId ? { NOT: { id: predioId } } : {}) },
    select: { id: true },
  });
  if (otro) {
    throw new ConflictException(
      `Ya existe un predio con el código catastral ${codigoCatastro} (predio #${otro.id}). Edita ese predio o usa otro código.`,
    );
  }
}

const texto = (v?: string | null) => v?.trim().replace(/\s+/g, ' ').toUpperCase() || null;

@Injectable()
export class PrediosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly direcciones: DireccionesService,
    private readonly catalogosV2: CatalogosService,
  ) {}

  // Catálogos de ubicación en solo lectura para quien registra DDJJ (sin nivel de maestros).
  async catalogos() {
    const [zonas, urbanizaciones, vias] = await Promise.all([
      this.prisma.zona.findMany({ orderBy: { codigo: 'asc' } }),
      this.prisma.urbanizacion.findMany({ orderBy: { nombre: 'asc' } }),
      this.prisma.via.findMany({ orderBy: [{ nombre: 'asc' }, { tipoVia: 'asc' }] }),
    ]);
    return { zonas, urbanizaciones, vias };
  }

  async buscar(dto: { q?: string; limit?: number; page?: number; pageSize?: number }) {
    const q = dto.q?.trim() ?? '';
    const palabras = q.split(/\s+/).filter(Boolean).slice(0, 6);
    const filtro: Prisma.PredioWhereInput = /^\d+$/.test(q)
      ? { OR: [...(q.length <= 9 ? [{ id: Number(q) }] : []), { codigoLegacy: { startsWith: q } }, { codigoCatastro: { startsWith: q } }] }
      : {
          AND: palabras.map((p) => ({
            OR: [
              { nombre: { contains: p, mode: 'insensitive' } },
              { codigoCatastro: { contains: p, mode: 'insensitive' } },
              { direccion: { direccion: { contains: p, mode: 'insensitive' } } },
            ],
          })),
        };
    const where: Prisma.PredioWhereInput = { ...filtro, estado: { not: EstadoRegistro.BAJA } };
    if (dto.page) return this.listar(where, dto.page, dto.pageSize ?? 20);
    const items = await this.prisma.predio.findMany({
      where,
      select: {
        id: true,
        nombre: true,
        tipo: true,
        estado: true,
        codigoCatastro: true,
        areaTerreno: true,
        direccion: { select: { direccion: true } },
        contribuyentes: { where: { estado: EstadoRegistro.ACTIVO }, select: { porcentaje: true, contribuyente: { select: { id: true, nombreCompleto: true } } } },
      },
      orderBy: { id: 'asc' },
      take: dto.limit ?? 10,
    });
    return { items };
  }

  // Lista de predios únicos (specs/rentas-pantallas-lurin-v1.md, R1): las columnas del registro
  // de predios. Zona, urbanización y vía salen del predio o, si faltan, de su dirección única.
  private async listar(where: Prisma.PredioWhereInput, page: number, pageSize: number) {
    const ubicacion = { zona: { select: { nombre: true } }, urbanizacion: { select: { nombre: true } }, via: { select: { tipoVia: true, nombre: true } } };
    // Solo lectura: Promise.all (la forma batch de $transaction está bloqueada por auditoría).
    const [filas, total] = await Promise.all([
      this.prisma.predio.findMany({
        where,
        select: {
          id: true,
          codigoLegacy: true,
          codigoCatastro: true,
          tipo: true,
          nombre: true,
          estado: true,
          areaTerreno: true,
          frontis: true,
          manzana: true,
          lote: true,
          ...ubicacion,
          direccion: { select: { direccion: true, ...ubicacion } },
          _count: { select: { contribuyentes: { where: { estado: EstadoRegistro.ACTIVO } } } },
        },
        orderBy: { id: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.predio.count({ where }),
    ]);
    const items = filas.map(({ direccion, zona, urbanizacion, via, _count, ...p }) => {
      const v = via ?? direccion?.via ?? null;
      return {
        ...p,
        zona: (zona ?? direccion?.zona)?.nombre ?? null,
        urbanizacion: (urbanizacion ?? direccion?.urbanizacion)?.nombre ?? null,
        via: v ? `${v.tipoVia} ${v.nombre}` : null,
        direccion: direccion?.direccion ?? null,
        titulares: _count.contribuyentes,
      };
    });
    return { items, total, page, pageSize };
  }

  async findOne(id: number) {
    const predio = await this.prisma.predio.findUnique({
      where: { id },
      include: {
        ...INCLUDE_PREDIO,
        beneficios: { orderBy: [{ vigente: 'desc' }, { anioDesde: 'desc' }] },
        declaraciones: {
          select: {
            id: true,
            anio: true,
            motivo: true,
            fecha: true,
            fechaHecho: true,
            observacion: true,
            multaDescartada: true,
            contribuyente: { select: { id: true, nombreCompleto: true } },
            multas: { where: { estado: { not: 'ANULADO' } }, select: { id: true, anio: true, numero: true, estado: true } },
          },
          orderBy: [{ fecha: 'desc' }, { id: 'desc' }],
        },
      },
    });
    if (!predio) {
      throw new NotFoundException('El predio no existe');
    }
    // DJ extemporánea (specs/rentas-fiscalizacion-v1.md, F7): plazo y si ya se resolvió su multa.
    const feriados = new Set((await this.prisma.feriado.findMany({ select: { fecha: true } })).map((f) => iso(f.fecha)));
    return {
      ...predio,
      declaraciones: predio.declaraciones.map((dj) => {
        const hecho = dj.fechaHecho ? iso(dj.fechaHecho) : null;
        return {
          ...dj,
          fechaHecho: hecho,
          vencePlazo: hecho ? vencePlazoDJ(dj.motivo, hecho, feriados) : null,
          extemporanea: esExtemporanea(dj.motivo, hecho, iso(dj.fecha), feriados),
        };
      }),
    };
  }

  async findDeclaracion(id: number) {
    const dj = await this.prisma.declaracionJurada.findUnique({
      where: { id },
      include: { contribuyente: { select: { id: true, tipoDoc: true, numDoc: true, nombreCompleto: true } } },
    });
    if (!dj) {
      throw new NotFoundException('La declaración no existe');
    }
    return dj;
  }

  // DJ de motivo FISCALIZACION (specs/rentas-fiscalizacion-v1.md, F5): aplica la ficha de inspección al
  // predio dentro de la transacción de la resolución; los condóminos no cambian. Queda versionada igual.
  async aplicarFicha(
    tx: Tx,
    e: { predioId: number; contribuyenteId: number; anio: number; fecha: string; ficha: Construccion & { predio: DatosPredioDto }; observacion: string },
  ) {
    const datosFicha = await this.datosPredio(tx, e.ficha.predio, e.ficha);
    await asegurarCodigoCatastroUnico(tx, datosFicha.codigoCatastro, e.predioId);
    await tx.predio.update({ where: { id: e.predioId }, data: datosFicha });
    await this.reemplazarConstruccion(tx, e.predioId, e.ficha);
    const snapshot = await tx.predio.findUniqueOrThrow({ where: { id: e.predioId }, include: INCLUDE_PREDIO });
    const dj = await tx.declaracionJurada.create({
      data: {
        predioId: e.predioId,
        contribuyenteId: e.contribuyenteId,
        anio: e.anio,
        motivo: MotivoDeclaracion.FISCALIZACION,
        fecha: new Date(e.fecha),
        snapshot: JSON.parse(JSON.stringify(snapshot)) as Prisma.InputJsonValue,
        observacion: e.observacion.slice(0, 250),
      },
      select: { id: true },
    });
    return dj.id;
  }

  // ---- Predio maestro (R01, R02, R05): identificación y arbitrios, sin DJ ----

  async actualizarMaestro(id: number, dto: MaestroPredioDto) {
    await this.prisma.$transaction(async (tx) => {
      const actual = await tx.predio.findUnique({
        where: { id },
        include: { contribuyentes: { where: { estado: EstadoRegistro.ACTIVO }, select: { contribuyenteId: true, condicion: true } } },
      });
      if (!actual) throw new NotFoundException('El predio no existe');
      if (actual.estado === EstadoRegistro.BAJA) throw new ConflictException('El predio está dado de baja');
      const data: Record<string, unknown> = {};
      if (dto.tipo) data.tipo = dto.tipo;
      if (dto.nombre !== undefined) data.nombre = texto(dto.nombre);

      if (dto.latitud !== undefined || dto.longitud !== undefined) {
        const numero = (v: Prisma.Decimal | null) => (v === null ? null : Number(v));
        const latitud = dto.latitud !== undefined ? dto.latitud : numero(actual.latitud);
        const longitud = dto.longitud !== undefined ? dto.longitud : numero(actual.longitud);
        const e = errorCoordenadas(latitud ?? null, longitud ?? null);
        if (e) throw new BadRequestException(e);
        Object.assign(data, { latitud: latitud ?? null, longitud: longitud ?? null });
      }

      const linderos = LADOS.map((lado) => {
        const metros = dto[`lindero${lado}Metros`];
        const colindante = dto[`lindero${lado}Colindante`];
        if (metros !== undefined) data[`lindero${lado}Metros`] = metros;
        if (colindante !== undefined) data[`lindero${lado}Colindante`] = texto(colindante);
        return { lado, metros: metros ?? null, colindante: colindante ?? null };
      });
      const eLinderos = errorLinderos(linderos);
      if (eLinderos) throw new BadRequestException(eLinderos);

      const catalogados = [
        ['frecuenciaBarrido', GrupoCatalogo.FRECUENCIA_BARRIDO, 'Código de frecuencia de barrido'],
        ['ubicacionParque', GrupoCatalogo.UBICACION_PARQUE, 'Código de ubicación respecto a parques'],
      ] as const;
      for (const [campo, grupo, etiqueta] of catalogados) {
        if (dto[campo] === undefined) continue;
        const codigo = dto[campo] || null;
        if (codigo) await this.catalogosV2.asegurarCodigos(tx, grupo, [codigo], etiqueta, actual[campo] ? [actual[campo]] : []);
        data[campo] = codigo;
      }
      if (dto.frontis !== undefined) data.frontis = dto.frontis;
      if (Object.keys(data).length) await tx.predio.update({ where: { id }, data: data as Prisma.PredioUncheckedUpdateInput });

      // R05: condición de propiedad de cada titular vigente.
      if (dto.titulares?.length) {
        const vigentes = new Map(actual.contribuyentes.map((t) => [t.contribuyenteId, t.condicion]));
        await this.catalogosV2.asegurarCodigos(
          tx,
          GrupoCatalogo.CONDICION_PROPIEDAD,
          dto.titulares.map((t) => t.condicion),
          'Código de condición de propiedad',
          [...vigentes.values()].filter((c): c is string => Boolean(c)),
        );
        for (const t of dto.titulares) {
          if (!vigentes.has(t.contribuyenteId)) throw new BadRequestException('Uno de los titulares no es titular vigente del predio');
          if (vigentes.get(t.contribuyenteId) === t.condicion) continue;
          await tx.predioContribuyente.update({
            where: { contribuyenteId_predioId: { contribuyenteId: t.contribuyenteId, predioId: id } },
            data: { condicion: t.condicion },
          });
        }
      }
    });
    return this.findOne(id);
  }

  // C4: quiénes fueron titulares en el año y quién era el contribuyente al 1 de enero (J10).
  async personasPorAnio(id: number, anio = Number(hoyLima().slice(0, 4))) {
    const p = await this.prisma.predio.findUnique({
      where: { id },
      select: {
        contribuyentes: {
          select: {
            porcentaje: true,
            condicion: true,
            fechaAdquisicion: true,
            fechaFin: true,
            estado: true,
            contribuyente: { select: { id: true, tipoDoc: true, numDoc: true, nombreCompleto: true } },
          },
          orderBy: [{ fechaAdquisicion: 'asc' }, { contribuyenteId: 'asc' }],
        },
      },
    });
    if (!p) throw new NotFoundException('El predio no existe');
    const personas = p.contribuyentes
      .map((t) => {
        const fechaAdquisicion = t.fechaAdquisicion ? iso(t.fechaAdquisicion) : null;
        const fechaFin = t.fechaFin ? iso(t.fechaFin) : null;
        const a = asociacionEnAnio({ contribuyenteId: t.contribuyente.id, fechaAdquisicion, fechaFin, estado: t.estado }, anio);
        return { ...t, fechaAdquisicion, fechaFin, ...a };
      })
      .filter((t) => t.asociado)
      .map(({ asociado: _a, ...t }) => t);
    return { anio, personas };
  }

  // ---- Beneficios del predio (R06) ----

  async agregarBeneficio(id: number, dto: PredioBeneficioDto) {
    const predio = await this.prisma.predio.findUnique({
      where: { id },
      select: {
        estado: true,
        beneficios: { where: { vigente: true } },
        contribuyentes: {
          where: { estado: EstadoRegistro.ACTIVO },
          select: {
            contribuyente: {
              select: { nombreCompleto: true, beneficios: { where: { vigente: true }, select: { codigo: true, anioDesde: true, anioHasta: true } } },
            },
          },
        },
      },
    });
    if (!predio) throw new NotFoundException('El predio no existe');
    if (predio.estado === EstadoRegistro.BAJA) throw new ConflictException('El predio está dado de baja');
    const item = (await this.catalogosV2.asegurarCodigos(this.prisma, GrupoCatalogo.BENEFICIO, [dto.codigo], 'Beneficio')).get(dto.codigo)!;
    const attrs = (item.atributos ?? {}) as { regimen?: string; porcentaje?: number; baseLegal?: string };

    // Régimen de lo que ya hay: resoluciones de los titulares y del propio predio.
    const otros = [
      ...predio.contribuyentes.flatMap((t) => t.contribuyente.beneficios.map((b) => b.codigo)),
      ...predio.beneficios.map((b) => b.codigo),
    ];
    const regimenes = await this.catalogosV2.asegurarCodigos(this.prisma, GrupoCatalogo.BENEFICIO, otros, 'Beneficio', otros);
    const regimen = (codigo: string) => (regimenes.get(codigo)?.atributos as { regimen?: string } | null)?.regimen;

    const anioHasta = dto.anioHasta ?? null;
    // Primero el régimen: una deducción (P15) es de la persona, no se pide su porcentaje aquí.
    const porcentaje =
      attrs.regimen === 'INAFECTACION' ? 100 : attrs.regimen === 'EXONERACION' ? (dto.porcentaje ?? attrs.porcentaje ?? null) : 100;
    if (porcentaje === null) throw new BadRequestException('Indica el porcentaje de la exoneración');
    const error = errorBeneficioPredio(
      { regimen: attrs.regimen, porcentaje, nombre: item.nombre, anioDesde: dto.anioDesde, anioHasta },
      predio.contribuyentes.map((t) => ({
        nombre: t.contribuyente.nombreCompleto,
        inafectaciones: t.contribuyente.beneficios.filter((b) => regimen(b.codigo) === 'INAFECTACION'),
      })),
    );
    if (error) throw new BadRequestException(error);
    if (dto.fechaResolucion.slice(0, 10) > hoyLima()) throw new BadRequestException('La fecha de la resolución no puede ser futura');
    const choque = predio.beneficios.find((b) => regimen(b.codigo) === attrs.regimen && seSolapan(b, { anioDesde: dto.anioDesde, anioHasta }));
    if (choque) {
      throw new ConflictException(`El predio ya tiene una resolución vigente del mismo régimen para esos años (${choque.resolucion}): revócala primero`);
    }
    const baseLegal = dto.baseLegal?.trim() || attrs.baseLegal;
    if (!baseLegal) throw new BadRequestException('Indica la base legal');
    await this.prisma.predioBeneficio.create({
      data: {
        predioId: id,
        codigo: dto.codigo,
        porcentaje,
        baseLegal,
        expediente: dto.expediente?.trim() || null,
        resolucion: dto.resolucion.trim().toUpperCase(),
        fechaResolucion: new Date(dto.fechaResolucion.slice(0, 10)),
        anioDesde: dto.anioDesde,
        anioHasta,
        observacion: dto.observacion?.trim() || null,
      },
    });
    return this.findOne(id);
  }

  async revocarBeneficio(id: number, beneficioId: number, dto: RevocarPredioBeneficioDto) {
    const b = await this.prisma.predioBeneficio.findFirst({ where: { id: beneficioId, predioId: id } });
    if (!b) throw new NotFoundException('La resolución no existe');
    if (!b.vigente) throw new ConflictException('La resolución ya estaba revocada');
    const anioHasta = dto.anioHasta ?? b.anioHasta;
    if (anioHasta !== null && anioHasta < b.anioDesde) throw new BadRequestException('El año final no puede ser menor que el inicial');
    await this.prisma.predioBeneficio.update({ where: { id: beneficioId }, data: { vigente: false, anioHasta, observacion: dto.observacion.trim() } });
    return this.findOne(id);
  }

  // La ubicación que trae la DJ se guarda como dirección única (D01) y como copia en el predio, que es
  // lo que leen el cálculo (arancel por vía, arbitrios por zona), caja, valores y fiscalización.
  private async datosPredio(tx: Tx, p: DatosPredioDto, dto: Construccion) {
    const areaConstruida = dto.pisos.reduce((acc, piso) => acc + Math.round(piso.areaConstruida * 100), 0) / 100;
    const numero = texto(p.numero);
    const manzana = texto(p.manzana);
    const lote = texto(p.lote);
    const referencia = texto(p.referencia);
    const componentes = [
      ['NUMERO', numero],
      ['MZ', manzana],
      ['LT', lote],
    ]
      .filter((c): c is [string, string] => Boolean(c[1]))
      .map(([componente, valor]) => ({ componente, valor }));
    const direccion = await this.direcciones.obtenerOCrear(tx, {
      zonaId: p.zonaId ?? null,
      urbanizacionId: p.urbanizacionId ?? null,
      viaId: p.viaId,
      componentes,
      referencia,
    });
    return {
      direccionId: direccion.id,
      zonaId: p.zonaId ?? null,
      urbanizacionId: p.urbanizacionId ?? null,
      viaId: p.viaId,
      numero,
      manzana,
      lote,
      referencia,
      codigoCatastro: texto(p.codigoCatastro),
      areaTerreno: p.areaTerreno,
      areaConstruida,
      usoPredio: texto(p.usoPredio),
    };
  }

  // Pisos e instalaciones se declaran completos en cada DJ (la versión anterior queda en el snapshot).
  private async reemplazarConstruccion(tx: Tx, predioId: number, dto: Construccion) {
    await tx.otraInstalacion.deleteMany({ where: { predioId } });
    await tx.piso.deleteMany({ where: { predioId } });
    if (dto.pisos.length) {
      await tx.piso.createMany({
        data: dto.pisos.map((p) => ({
          predioId,
          nivel: p.nivel.trim().toUpperCase(),
          anioConstruccion: p.anioConstruccion ?? null,
          clasificacion: p.clasificacion,
          material: p.material,
          estadoConservacion: p.estadoConservacion,
          categorias: p.categorias,
          areaConstruida: p.areaConstruida,
        })),
      });
    }
    if (dto.otrasInstalaciones.length) {
      await tx.otraInstalacion.createMany({
        data: dto.otrasInstalaciones.map((o) => ({
          predioId,
          descripcion: o.descripcion.trim().toUpperCase(),
          unidad: o.unidad?.trim().toUpperCase() || null,
          cantidad: o.cantidad ?? null,
          valor: o.valor ?? null,
        })),
      });
    }
  }
}
