import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { MAX_DETALLE, MAX_MOTIVO_EXTORNO, MIN_MOTIVO_EXTORNO, MOTIVOS_DESCARGO } from '../descargos.reglas.js';

// Un descargo admite hasta las cuotas de un contribuyente en un año; el límite real lo da la
// pantalla (misma escala que el cobro de caja, MAX_CUOTAS_POR_RECIBO).
const MAX_CUOTAS_DESCARGO = 100;
const DOS_DECIMALES = { maxDecimalPlaces: 2 };

export class EmitirDescargoDto {
  @IsInt({ message: 'Indica el contribuyente' })
  contribuyenteId: number;

  @IsIn(MOTIVOS_DESCARGO, { message: 'Motivo de descargo no válido' })
  motivo: string;

  @IsOptional()
  @IsString()
  @MaxLength(MAX_DETALLE, { message: `El detalle admite hasta ${MAX_DETALLE} caracteres` })
  detalle?: string;

  @IsArray({ message: 'Elige al menos una cuota' })
  @ArrayNotEmpty({ message: 'Elige al menos una cuota' })
  @ArrayUnique({ message: 'Hay cuotas repetidas en el descargo' })
  @ArrayMaxSize(MAX_CUOTAS_DESCARGO, { message: `Un descargo admite hasta ${MAX_CUOTAS_DESCARGO} cuotas` })
  @IsInt({ each: true, message: 'Cuota no válida' })
  cuentaIds: number[];

  // Total que vio el usuario en pantalla: el servidor lo reconfirma contra lo liquidado (K1).
  @IsNumber(DOS_DECIMALES, { message: 'El total debe ser un monto con 2 decimales' })
  @Min(0)
  totalEsperado: number;
}

export class ExtornarDescargoDto {
  @IsString({ message: 'Indica el motivo del extorno' })
  @MinLength(MIN_MOTIVO_EXTORNO, { message: `Indica el motivo del extorno (mínimo ${MIN_MOTIVO_EXTORNO} caracteres)` })
  @MaxLength(MAX_MOTIVO_EXTORNO, { message: `El motivo admite hasta ${MAX_MOTIVO_EXTORNO} caracteres` })
  motivo: string;
}

export class FiltrosDescargosDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1900)
  @Max(2100, { message: 'El año debe estar entre 1900 y 2100' })
  anio?: number;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  numero?: string; // "2026-000001" o "1"

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  contribuyenteId?: number;

  @IsOptional()
  @IsIn(MOTIVOS_DESCARGO, { message: 'Motivo de descargo no válido' })
  motivo?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'La fecha debe tener formato AAAA-MM-DD' })
  fecha?: string;
}
