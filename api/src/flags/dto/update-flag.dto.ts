import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';

export class UpdateFlagDto {
  @ApiProperty({ description: 'Valor do override do tenant para a flag', example: true })
  @IsBoolean({ message: 'valor deve ser boolean' })
  valor: boolean;
}
