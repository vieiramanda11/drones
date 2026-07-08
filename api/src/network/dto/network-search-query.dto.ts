import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class NetworkSearchQueryDto {
  @ApiProperty({ description: 'Serial do drone a consultar na rede', example: 'DJI0001SN' })
  @IsNotEmpty({ message: 'serial obrigatório' })
  @IsString({ message: 'serial obrigatório' })
  serial: string;
}
