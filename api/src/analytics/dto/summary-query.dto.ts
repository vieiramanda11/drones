import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

export class SummaryQueryDto {
  @ApiPropertyOptional({ description: 'Filtra por site', format: 'uuid' })
  @IsOptional()
  @IsString()
  site_id?: string;

  @ApiPropertyOptional({ description: 'Janela em dias (teto 90)', default: 30 })
  @IsOptional()
  days?: string | number;
}
