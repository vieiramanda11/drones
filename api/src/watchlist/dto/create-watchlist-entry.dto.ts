import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsNotEmpty, IsOptional, IsString } from 'class-validator';

const REQUIRED_MSG = 'tipo (white|black) e drone_serial obrigatórios';

export class CreateWatchlistEntryDto {
  @ApiProperty({ description: 'Tipo da lista', enum: ['white', 'black'] })
  @IsIn(['white', 'black'], { message: REQUIRED_MSG })
  tipo: string;

  @ApiProperty({ description: 'Serial do drone', example: 'DJI0001SN' })
  @IsNotEmpty({ message: REQUIRED_MSG })
  @IsString({ message: REQUIRED_MSG })
  drone_serial: string;

  @ApiPropertyOptional({ description: 'Nota livre sobre a entrada' })
  @IsOptional()
  @IsString()
  nota?: string;
}
