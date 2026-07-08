import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsObject, IsOptional, IsString } from 'class-validator';

// FeatureCollection GeoJSON (RFC 7946). A validação estrutural fina
// (type === 'FeatureCollection', geometry Polygon) é feita no service.
export class ImportFrzDto {
  @ApiProperty({
    description: 'FeatureCollection GeoJSON com as FRZs a importar (features de Polygon).',
    example: {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: { nome: 'FRZ importada', categoria: 'aerodromo' },
          geometry: {
            type: 'Polygon',
            coordinates: [
              [
                [-46.5, -23.5],
                [-46.4, -23.5],
                [-46.4, -23.4],
                [-46.5, -23.4],
                [-46.5, -23.5],
              ],
            ],
          },
        },
      ],
    },
  })
  @IsObject({ message: 'geojson deve ser um objeto FeatureCollection' })
  geojson: unknown;

  @ApiPropertyOptional({ description: 'Rótulo de origem das zonas importadas', example: 'ICA 100-40' })
  @IsOptional()
  @IsString()
  fonte?: string;
}
