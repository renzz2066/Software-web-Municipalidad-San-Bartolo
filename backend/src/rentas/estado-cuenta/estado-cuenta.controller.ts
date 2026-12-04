import { Controller, Get, Param, ParseIntPipe, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard.js';
import { NivelGuard } from '../../auth/guards/nivel.guard.js';
import { RequireNivel } from '../../auth/decorators/nivel.decorator.js';
import { NIVELES_REGISTRO } from '../../niveles/niveles-rentas.js';
import { EstadoCuentaService } from './estado-cuenta.service.js';

// Mismo endpoint para Rentas, Caja, Coactiva y Descargos (specs/rentas-nucleo-v1.md, C6;
// rentas-descargos-v1.md K1/K6: el emisor ve la deuda antes de descargar).
@UseGuards(JwtAuthGuard, NivelGuard)
@RequireNivel(...NIVELES_REGISTRO, 'caja', 'coactivo', 'rentas.descargos')
@Controller('contribuyentes')
export class EstadoCuentaController {
  constructor(private readonly estadoCuenta: EstadoCuentaService) {}

  @Get(':id/estado-cuenta')
  generar(@Param('id', ParseIntPipe) id: number, @Query('fecha') fecha?: string) {
    return this.estadoCuenta.generar(id, fecha);
  }
}
