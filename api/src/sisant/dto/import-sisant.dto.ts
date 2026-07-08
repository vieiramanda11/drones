import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsUrl } from 'class-validator';

export class ImportSisantDto {
  @ApiPropertyOptional({
    description:
      'URL de um CSV do dado aberto ANAC. Se ausente, importa scripts/sisant-sample.csv.',
    example: 'https://dados.gov.br/.../aeronaves-drones.csv',
  })
  @IsOptional()
  @IsUrl({}, { message: 'csv_url deve ser uma URL válida' })
  csv_url?: string;
}
