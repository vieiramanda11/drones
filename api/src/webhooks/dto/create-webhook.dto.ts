import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ArrayNotEmpty, IsArray, IsIn, IsOptional, IsUrl } from 'class-validator';

export const WEBHOOK_EVENTS = ['incident.aberto', 'alerta.enviado'] as const;

export class CreateWebhookDto {
  @ApiProperty({ description: 'URL de destino (POST JSON assinado)', example: 'https://exemplo.com/hooks/sentinela' })
  @IsUrl(
    { protocols: ['http', 'https'], require_protocol: true, require_tld: false },
    { message: 'url inválida (http/https obrigatório)' }
  )
  url: string;

  @ApiPropertyOptional({
    description: 'Eventos assinados (default: todos)',
    enum: WEBHOOK_EVENTS,
    isArray: true,
  })
  @IsOptional()
  @IsArray({ message: 'eventos deve ser uma lista' })
  @ArrayNotEmpty({ message: 'eventos não pode ser vazio' })
  @IsIn(WEBHOOK_EVENTS, { each: true, message: `eventos válidos: ${WEBHOOK_EVENTS.join(', ')}` })
  eventos?: string[];
}
