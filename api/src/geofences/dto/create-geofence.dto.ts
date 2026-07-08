import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsNotEmpty, IsObject, IsOptional, IsString } from 'class-validator';

const REQUIRED_MSG = 'site_id, nome e geom (GeoJSON Polygon) obrigatórios';

export class CreateGeofenceDto {
  @ApiProperty({ description: 'Site dono da zona', format: 'uuid' })
  @IsNotEmpty({ message: REQUIRED_MSG })
  @IsString({ message: REQUIRED_MSG })
  site_id: string;

  @ApiProperty({ description: 'Nome da zona', example: 'Perímetro do presídio' })
  @IsNotEmpty({ message: REQUIRED_MSG })
  @IsString({ message: REQUIRED_MSG })
  nome: string;

  @ApiProperty({ description: 'Geometria GeoJSON (Polygon)', type: 'object', additionalProperties: true })
  @IsNotEmpty({ message: REQUIRED_MSG })
  @IsObject({ message: REQUIRED_MSG })
  geom: Record<string, any>;

  @ApiPropertyOptional({ description: 'Severidade da zona', enum: ['baixa', 'media', 'alta', 'critica'], default: 'media' })
  @IsOptional()
  @IsIn(['baixa', 'media', 'alta', 'critica'])
  severidade?: string;

  @ApiPropertyOptional({ description: 'Regras adicionais (JSON)', type: 'object', additionalProperties: true, default: {} })
  @IsOptional()
  @IsObject()
  regras?: Record<string, any>;
}
