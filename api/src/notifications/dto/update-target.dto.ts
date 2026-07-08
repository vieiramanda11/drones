import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';

export class UpdateTargetDto {
  @ApiProperty({ description: 'Liga (true) ou desliga (false) o destinatário', example: true })
  @IsBoolean({ message: 'ativo deve ser booleano' })
  ativo: boolean;
}
