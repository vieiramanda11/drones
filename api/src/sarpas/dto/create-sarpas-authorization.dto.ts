import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsISO8601,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';

export class CreateSarpasAuthorizationDto {
  @ApiProperty({ description: 'Serial do drone autorizado', example: 'DJI0001SN' })
  @IsNotEmpty({ message: 'drone_serial obrigatório' })
  @IsString({ message: 'drone_serial obrigatório' })
  drone_serial: string;

  @ApiPropertyOptional({ description: 'Descrição livre da operação' })
  @IsOptional()
  @IsString()
  descricao?: string;

  @ApiPropertyOptional({ description: 'Código do protocolo SARPAS' })
  @IsOptional()
  @IsString()
  codigo_sarpas?: string;

  @ApiProperty({ description: 'Latitude do centro da área autorizada', example: -23.4356 })
  @IsNumber({}, { message: 'centro_lat inválida' })
  @Min(-90, { message: 'centro_lat inválida' })
  @Max(90, { message: 'centro_lat inválida' })
  centro_lat: number;

  @ApiProperty({ description: 'Longitude do centro da área autorizada', example: -46.4731 })
  @IsNumber({}, { message: 'centro_lon inválida' })
  @Min(-180, { message: 'centro_lon inválida' })
  @Max(180, { message: 'centro_lon inválida' })
  centro_lon: number;

  @ApiPropertyOptional({ description: 'Raio da área em metros (100–20000)', default: 2000 })
  @IsOptional()
  @IsNumber({}, { message: 'raio_m deve estar entre 100 e 20000' })
  @Min(100, { message: 'raio_m deve estar entre 100 e 20000' })
  @Max(20000, { message: 'raio_m deve estar entre 100 e 20000' })
  raio_m?: number;

  @ApiProperty({ description: 'Início da janela autorizada (ISO 8601)', example: '2026-07-08T12:00:00Z' })
  @IsISO8601({}, { message: 'inicio deve ser data ISO 8601' })
  inicio: string;

  @ApiProperty({ description: 'Fim da janela autorizada (ISO 8601)', example: '2026-07-08T18:00:00Z' })
  @IsISO8601({}, { message: 'fim deve ser data ISO 8601' })
  fim: string;
}
