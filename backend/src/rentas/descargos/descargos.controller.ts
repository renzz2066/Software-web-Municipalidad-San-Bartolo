import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Post, Query, UseGuards } from '@nestjs/common';
import { RequireNivel } from '../../auth/decorators/nivel.decorator.js';
import { CurrentUser } from '../../auth/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard.js';
import { NivelGuard } from '../../auth/guards/nivel.guard.js';
import type { AuthenticatedUser } from '../../auth/types/jwt-payload.type.js';
import { DescargosService } from './descargos.service.js';
import { EmitirDescargoDto, ExtornarDescargoDto, FiltrosDescargosDto } from './dto/descargos.dto.js';

// Descargos de deuda (specs/rentas-descargos-v1.md, K1–K6): un solo nivel para emitir,
// consultar y extornar en v1 (decisión 5).
@UseGuards(JwtAuthGuard, NivelGuard)
@RequireNivel('rentas.descargos')
@Controller('descargos')
export class DescargosController {
  constructor(private readonly descargos: DescargosService) {}

  // Tasa vigente del derecho para el preview de la emisión (K1). Ruta fija antes de /:id.
  @Get('derecho')
  derecho() {
    return this.descargos.derecho();
  }

  @Get()
  listar(@Query() filtros: FiltrosDescargosDto) {
    return this.descargos.listar(filtros);
  }

  @Get(':id')
  obtener(@Param('id', ParseIntPipe) id: number) {
    return this.descargos.obtener(id);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  emitir(@Body() dto: EmitirDescargoDto, @CurrentUser() usuario: AuthenticatedUser) {
    return this.descargos.emitir(dto, usuario);
  }

  @Post(':id/extornar')
  extornar(@Param('id', ParseIntPipe) id: number, @Body() dto: ExtornarDescargoDto, @CurrentUser() usuario: AuthenticatedUser) {
    return this.descargos.extornar(id, dto.motivo, usuario);
  }
}
