import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsOptional, IsString, MinLength } from 'class-validator';

export const NOTIF_CHANNELS = ['whatsapp', 'email'] as const;

export class CreateTargetDto {
  @ApiProperty({
    description: 'Canal de notificação',
    enum: NOTIF_CHANNELS,
    example: 'whatsapp',
  })
  @IsIn(NOTIF_CHANNELS, { message: `canal válido: ${NOTIF_CHANNELS.join(', ')}` })
  canal: string;

  @ApiProperty({
    description: 'Destino: número E.164 (whatsapp, começa com "+") ou e-mail',
    example: '+5519999990000',
  })
  @IsString()
  @MinLength(1, { message: 'destino é obrigatório' })
  destino: string;

  @ApiPropertyOptional({ description: 'Rótulo do destinatário', example: 'Central de Segurança' })
  @IsOptional()
  @IsString()
  nome?: string;

  @ApiPropertyOptional({ description: 'Ativo (default: true)', example: true })
  @IsOptional()
  @IsBoolean()
  ativo?: boolean;
}
