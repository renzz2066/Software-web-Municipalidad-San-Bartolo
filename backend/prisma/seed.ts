import { GrupoCatalogo, Prisma, PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { CATALOGOS_NACIONALES } from '../src/catalogos/catalogos.nacional.js';
import { GRUPOS, REGLAS_MUNI } from '../src/catalogos/catalogos.reglas.js';
import { NIVELES_CATALOGO } from '../src/niveles/niveles.catalogo.js';

const prisma = new PrismaClient();

const ROLES_BASE = [{ nombre: 'ADMIN', descripcion: 'Acceso total al sistema' }];

async function main() {
  for (const rol of ROLES_BASE) {
    await prisma.rol.upsert({
      where: { nombre: rol.nombre },
      update: { descripcion: rol.descripcion },
      create: rol,
    });
  }

  const passwordHash = await bcrypt.hash('admin123', 10);

  await prisma.usuario.upsert({
    where: { usuario: 'admin' },
    update: {},
    create: {
      nombres: 'Administrador',
      apellidos: '',
      usuario: 'admin',
      password: passwordHash,
      rol: { connect: { nombre: 'ADMIN' } },
    },
  });

  // Niveles del sistema (idempotente: crea o actualiza por codigo)
  const idsPorCodigo = new Map<string, number>();
  for (const def of NIVELES_CATALOGO) {
    const padreId = def.padre ? (idsPorCodigo.get(def.padre) ?? null) : null;
    const nivel = await prisma.nivel.upsert({
      where: { codigo: def.codigo },
      update: {
        tipo: def.tipo,
        nombre: def.nombre,
        descripcion: def.descripcion ?? null,
        padreId,
        orden: def.orden ?? 0,
      },
      create: {
        codigo: def.codigo,
        tipo: def.tipo,
        nombre: def.nombre,
        descripcion: def.descripcion ?? null,
        padreId,
        orden: def.orden ?? 0,
      },
      select: { id: true, codigo: true },
    });
    idsPorCodigo.set(nivel.codigo, nivel.id);
  }

  console.log('Roles base y usuario admin verificados (usuario: admin / password: admin123)');
  console.log(`Niveles sincronizados: ${idsPorCodigo.size}`);

  // ADMIN con acceso total (data-driven, sin excepciones en código)
  const admin = await prisma.rol.findUnique({ where: { nombre: 'ADMIN' } });
  if (admin) {
    await prisma.rolNivel.createMany({
      data: [...idsPorCodigo.values()].map((nivelId) => ({ rolId: admin.id, nivelId })),
      skipDuplicates: true,
    });
    console.log('Accesos ADMIN verificados');
  }

  // Parámetros legales de Rentas (specs/rentas-nucleo-v1.md, Fase A). Aranceles, valores
  // unitarios y tarifas dependen de ordenanzas locales: se registran en Maestros, no aquí.
  const anio = 2026;
  await prisma.uit.upsert({
    where: { anio },
    update: {},
    create: { anio, valor: 5500, ordenanza: 'UIT 2026 (MEF)' },
  });
  const escala = [
    { tramo: 1, desdeUit: 0, hastaUit: 15, tasa: 0.2 },
    { tramo: 2, desdeUit: 15, hastaUit: 60, tasa: 0.6 },
    { tramo: 3, desdeUit: 60, hastaUit: null, tasa: 1 },
  ];
  for (const t of escala) {
    await prisma.escalaPredial.upsert({
      where: { anio_tramo: { anio, tramo: t.tramo } },
      update: {},
      create: { anio, ...t, ordenanza: 'D.L. 776 art. 13' },
    });
  }
  console.log(`UIT y escala predial ${anio} verificadas`);

  // Tributos que genera el cálculo (Fase D). Los códigos de arbitrios = conceptos de tarifas.
  // FRACCION: cuotas de convenios de fraccionamiento (specs/rentas-valores-v1.md, V6).
  // MULTA: multas tributarias (specs/rentas-fiscalizacion-v1.md, decisión 5).
  // DESCARGO: derecho por emitir un descargo (specs/rentas-descargos-v1.md, K3; código corto
  // porque Tributo.codigo admite 10 caracteres).
  const tributos = [
    { codigo: 'PREDIAL', nombre: 'IMPUESTO PREDIAL', tipo: 'PREDIAL' as const },
    { codigo: 'RESIDUOS', nombre: 'ARBITRIO RESIDUOS SÓLIDOS', tipo: 'ARBITRIOS' as const },
    { codigo: 'BARRIDO', nombre: 'ARBITRIO BARRIDO DE CALLES', tipo: 'ARBITRIOS' as const },
    { codigo: 'PARQUES', nombre: 'ARBITRIO PARQUES Y JARDINES', tipo: 'ARBITRIOS' as const },
    { codigo: 'SERENAZGO', nombre: 'ARBITRIO SERENAZGO', tipo: 'ARBITRIOS' as const },
    { codigo: 'FRACCION', nombre: 'CUOTA DE FRACCIONAMIENTO', tipo: 'OTRO' as const },
    { codigo: 'MULTA', nombre: 'MULTA TRIBUTARIA', tipo: 'MULTA' as const },
    { codigo: 'DESCARGO', nombre: 'DERECHO DE DESCARGO', tipo: 'TUPA' as const },
  ];
  for (const t of tributos) {
    await prisma.tributo.upsert({ where: { codigo: t.codigo }, update: {}, create: t });
  }
  console.log('Tributos de rentas verificados');

  // TUPA: arancel del descargo (specs/rentas-descargos-v1.md, decisión 2: S/ 5.00 provisorio,
  // la muni fija su arancel en producción editando la fila). Solo se crea si falta.
  await prisma.tupa.upsert({
    where: { codigo: 'DESCARGO' },
    update: {},
    create: { codigo: 'DESCARGO', glosa: 'Derecho por emisión de documento de descargo', tasa: 5 },
  });
  console.log('TUPA verificada');

  // Infracciones del año (Código Tributario; % como SIMUN: Multas_tributarias.dbf). Se editan en Maestros.
  const infracciones = [
    {
      codigo: '176.1',
      articulo: '176',
      numeral: '1',
      descripcion: 'No presentar las declaraciones que contengan la determinación de la deuda tributaria dentro de los plazos establecidos',
      base: 'UIT' as const,
      porcentajeNatural: 50,
      porcentajeJuridica: 100,
    },
    {
      codigo: '176.2',
      articulo: '176',
      numeral: '2',
      descripcion: 'No presentar otras declaraciones o comunicaciones dentro de los plazos establecidos',
      base: 'UIT' as const,
      porcentajeNatural: 15,
      porcentajeJuridica: 30,
    },
    {
      codigo: '178.1',
      articulo: '178',
      numeral: '1',
      descripcion: 'No incluir en las declaraciones tributos, rentas o bienes, o declarar cifras o datos falsos que influyan en la determinación',
      base: 'TRIBUTO_OMITIDO' as const,
      porcentajeNatural: 50,
      porcentajeJuridica: 50,
    },
  ];
  for (const i of infracciones) {
    await prisma.infraccion.upsert({ where: { anio_codigo: { anio, codigo: i.codigo } }, update: {}, create: { anio, ...i } });
  }
  console.log(`Infracciones ${anio} verificadas`);

  // Ejecutores y auxiliares de cobranza coactiva (mínimo para recepción/transferencia)
  const ejecutores = [
    { codigo: 'EJEC001', nombre: 'Juan Perez Gomez', activo: true },
    { codigo: 'EJEC002', nombre: 'Maria Lopez Torres', activo: true },
    { codigo: 'EJEC003', nombre: 'Carlos Ruiz Diaz', activo: true },
  ];
  for (const e of ejecutores) {
    await prisma.ejecutorCoactivo.upsert({ where: { codigo: e.codigo }, update: {}, create: e });
  }

  const auxiliares = [
    { codigo: 'AUX001', nombre: 'Ana Martinez Silva', activo: true },
    { codigo: 'AUX002', nombre: 'Luis Gonzalez Vargas', activo: true },
    { codigo: 'AUX003', nombre: 'Rosa Herrera Castro', activo: true },
  ];
  for (const a of auxiliares) {
    await prisma.auxiliarCoactivo.upsert({ where: { codigo: a.codigo }, update: {}, create: a });
  }
  console.log('Ejecutores y auxiliares coactiva verificados');

  await sembrarCatalogos();
}

// Rentas v2, Fase 0 (specs/rentas-nucleo-v2.md): catálogos y reglas con el valor nacional.
// Solo crea lo que falta: lo que la muni ya editó (nombre, orden, atributos, activo) no se pisa.
// `sistema` sí se reafirma: el código depende de esas filas.
async function sembrarCatalogos() {
  let creados = 0;
  // Primero los grupos sin padre, para poder enlazar sub-usos y sub-motivos.
  const grupos = (Object.keys(CATALOGOS_NACIONALES) as GrupoCatalogo[]).sort(
    (a, b) => Number(Boolean(GRUPOS[a].padre)) - Number(Boolean(GRUPOS[b].padre)),
  );
  for (const grupo of grupos) {
    const items = CATALOGOS_NACIONALES[grupo] ?? [];
    for (const [i, item] of items.entries()) {
      const grupoPadre = GRUPOS[grupo].padre;
      const padre =
        grupoPadre && item.padre
          ? await prisma.catalogo.findUnique({ where: { grupo_codigo: { grupo: grupoPadre, codigo: item.padre } }, select: { id: true } })
          : null;
      const existente = await prisma.catalogo.findUnique({ where: { grupo_codigo: { grupo, codigo: item.codigo } }, select: { id: true } });
      if (existente) {
        if (item.sistema) await prisma.catalogo.update({ where: { id: existente.id }, data: { sistema: true } });
        continue;
      }
      await prisma.catalogo.create({
        data: {
          grupo,
          codigo: item.codigo,
          nombre: item.nombre,
          abreviatura: item.abreviatura ?? null,
          padreId: padre?.id ?? null,
          atributos: item.atributos ?? Prisma.DbNull,
          orden: i + 1,
          sistema: item.sistema ?? false,
        },
      });
      creados += 1;
    }
  }
  for (const [clave, def] of Object.entries(REGLAS_MUNI)) {
    await prisma.reglaMuni.upsert({
      where: { clave },
      update: {},
      create: { clave, valor: def.defecto as Prisma.InputJsonValue, descripcion: def.descripcion, regla: def.regla },
    });
  }
  console.log(`Catálogos v2 verificados (${creados} ítems nuevos) y reglas de la muni sembradas`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
