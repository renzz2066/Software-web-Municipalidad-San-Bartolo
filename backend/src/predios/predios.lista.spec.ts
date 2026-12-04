import { CatalogosService } from '../catalogos/catalogos.service.js';
import { DireccionesService } from '../direcciones/direcciones.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { PrediosService } from './predios.service.js';

// Lista de predios únicos (specs/rentas-pantallas-lurin-v1.md, R1). Base simulada: se prueba la
// paginación y el armado de columnas, no Prisma.
function construir(filas: unknown[], total: number) {
  const prisma = {
    predio: { findMany: vi.fn().mockResolvedValue(filas), count: vi.fn().mockResolvedValue(total) },
  };
  const servicio = new PrediosService(prisma as unknown as PrismaService, {} as DireccionesService, {} as CatalogosService);
  return { servicio, prisma };
}

const FILA = {
  id: 7,
  codigoLegacy: '0000123',
  codigoCatastro: null,
  tipo: 'URBANO',
  nombre: null,
  estado: 'ACTIVO',
  areaTerreno: '120.00',
  frontis: null,
  manzana: 'B',
  lote: '4',
  zona: null,
  urbanizacion: { nombre: 'URB. LOS DELFINES' },
  via: null,
  direccion: { direccion: 'AV. LOS PINOS 120', zona: { nombre: 'SECTOR PLAYA' }, urbanizacion: null, via: { tipoVia: 'AV', nombre: 'LOS PINOS' } },
  _count: { contribuyentes: 2 },
};

describe('PrediosService.buscar con page (lista)', () => {
  it('pagina con skip/take y devuelve total', async () => {
    const { servicio, prisma } = construir([FILA], 45);
    const r = (await servicio.buscar({ page: 3, pageSize: 20 })) as { total: number; page: number; pageSize: number };
    expect(prisma.predio.findMany).toHaveBeenCalledWith(expect.objectContaining({ skip: 40, take: 20 }));
    expect(r).toMatchObject({ total: 45, page: 3, pageSize: 20 });
  });

  it('zona, urbanización y vía del predio; si faltan, las de su dirección', async () => {
    const { servicio } = construir([FILA], 1);
    const r = (await servicio.buscar({ page: 1 })) as { items: Record<string, unknown>[] };
    expect(r.items[0]).toMatchObject({
      zona: 'SECTOR PLAYA',
      urbanizacion: 'URB. LOS DELFINES',
      via: 'AV LOS PINOS',
      direccion: 'AV. LOS PINOS 120',
      titulares: 2,
    });
    expect(r.items[0]).not.toHaveProperty('_count');
  });

  it('sin page sigue siendo el buscador del anexo de la DJ (sin total)', async () => {
    const { servicio, prisma } = construir([], 0);
    const r = await servicio.buscar({ q: 'pinos', limit: 8 });
    expect(r).toEqual({ items: [] });
    expect(prisma.predio.count).not.toHaveBeenCalled();
    expect(prisma.predio.findMany).toHaveBeenCalledWith(expect.objectContaining({ take: 8 }));
  });

  it('nunca lista predios dados de baja', async () => {
    const { servicio, prisma } = construir([], 0);
    await servicio.buscar({ page: 1, q: '123' });
    const where = prisma.predio.findMany.mock.calls[0][0].where;
    expect(where.estado).toEqual({ not: 'BAJA' });
  });
});
