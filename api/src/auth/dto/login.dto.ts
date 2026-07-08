import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

const REQUIRED_MSG = 'email e senha obrigatórios';

export class LoginDto {
  @ApiProperty({ description: 'E-mail do usuário', example: 'admin@demo.com' })
  @IsNotEmpty({ message: REQUIRED_MSG })
  @IsString({ message: REQUIRED_MSG })
  email: string;

  @ApiProperty({ description: 'Senha do usuário', example: 'demo1234' })
  @IsNotEmpty({ message: REQUIRED_MSG })
  @IsString({ message: REQUIRED_MSG })
  senha: string;
}
