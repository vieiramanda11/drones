import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsNotEmpty, IsOptional, IsString } from 'class-validator';

import { ValidRoles } from '../../auth/interfaces';

const REQUIRED_MSG = 'nome, email e senha obrigatórios';

export class CreateUserDto {
  @ApiProperty({ description: 'Nome do usuário', example: 'Maria Operadora' })
  @IsNotEmpty({ message: REQUIRED_MSG })
  @IsString({ message: REQUIRED_MSG })
  nome: string;

  @ApiProperty({ description: 'E-mail (único)', example: 'maria@demo.com' })
  @IsNotEmpty({ message: REQUIRED_MSG })
  @IsString({ message: REQUIRED_MSG })
  email: string;

  @ApiProperty({ description: 'Senha em texto claro (armazenada como hash bcrypt)' })
  @IsNotEmpty({ message: REQUIRED_MSG })
  @IsString({ message: REQUIRED_MSG })
  senha: string;

  @ApiPropertyOptional({ description: 'Papel do usuário', enum: ValidRoles, default: ValidRoles.operador })
  @IsOptional()
  @IsIn(Object.values(ValidRoles))
  papel?: string;
}
