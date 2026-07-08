import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

export class ListIncidentsQueryDto {
  @ApiPropertyOptional({ description: 'Filtra por status', enum: ['aberto', 'reconhecido', 'encerrado'] })
  @IsOptional()
  @IsString()
  status?: string;

  @ApiPropertyOptional({ description: 'Filtra por site', format: 'uuid' })
  @IsOptional()
  @IsString()
  site_id?: string;

  @ApiPropertyOptional({ description: 'Máximo de linhas (teto 500)', default: 100 })
  @IsOptional()
  limit?: string | number;
}
