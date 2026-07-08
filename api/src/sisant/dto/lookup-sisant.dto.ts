import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class LookupSisantDto {
  @ApiProperty({ description: 'Número de série ou código ANAC a consultar', example: 'DJI-INSPECAO-001' })
  @IsNotEmpty({ message: 'serial obrigatório' })
  @IsString({ message: 'serial obrigatório' })
  serial: string;
}
