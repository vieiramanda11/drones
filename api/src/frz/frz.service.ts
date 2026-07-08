import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';

import { AuditService } from '../audit/audit.service';
import { JwtPayload } from '../auth/interfaces';
import { PrismaService } from '../prisma/prisma.service';

interface GeoJsonGeometry {
  type?: string;
  coordinates?: unknown;
}

interface GeoJsonFeature {
  type?: string;
  properties?: Record<string, unknown> | null;
  geometry?: GeoJsonGeometry | null;
}

interface GeoJsonFeatureCollection {
  type?: string;
  features?: GeoJsonFeature[];
}

@Injectable()
export class FrzService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService
  ) {}

  // FRZs embutidas (ICA 100-40): zonas onde voo é proibido/restrito por norma.
  async findAll() {
    const frz = await this.prisma.$queryRaw<unknown[]>`
      SELECT id, nome, categoria, ST_AsGeoJSON(geom::geometry)::json AS geom, fonte
      FROM frz_zones`;
    return { frz };
  }

  // Importa FRZs reais de um FeatureCollection GeoJSON. Cada Feature com
  // geometry Polygon vira uma linha em frz_zones (geom via ST_GeomFromGeoJSON).
  async importGeoJson(user: JwtPayload, geojson: unknown, fonte?: string) {
    const fc = geojson as GeoJsonFeatureCollection;
    if (!fc || typeof fc !== 'object' || fc.type !== 'FeatureCollection') {
      throw new BadRequestException('geojson deve ser um FeatureCollection');
    }
    const features = Array.isArray(fc.features) ? fc.features : [];
    const fonteFinal = fonte || 'importado';

    let importados = 0;
    for (const feature of features) {
      const geometry = feature?.geometry;
      if (!geometry || geometry.type !== 'Polygon') continue;

      const props = feature.properties ?? {};
      const nome =
        (typeof props.nome === 'string' && props.nome) ||
        (typeof props.name === 'string' && props.name) ||
        'FRZ importada';
      const categoria = (typeof props.categoria === 'string' && props.categoria) || 'outra';
      const geomJson = JSON.stringify(geometry);

      await this.prisma.$executeRaw`
        INSERT INTO frz_zones (nome, categoria, geom, fonte)
        VALUES (${nome}, ${categoria}, ST_GeomFromGeoJSON(${geomJson})::geography, ${fonteFinal})`;
      importados += 1;
    }

    await this.audit.log(user, 'frz_importada', fonteFinal, {
      importados,
      total: features.length,
    });
    return { importados };
  }

  async remove(user: JwtPayload, id: string) {
    const rows = await this.prisma.$queryRaw<{ id: string; nome: string }[]>`
      SELECT id, nome FROM frz_zones WHERE id = ${id}::uuid LIMIT 1`;
    if (rows.length === 0) throw new NotFoundException('não encontrado');
    await this.prisma.$executeRaw`DELETE FROM frz_zones WHERE id = ${id}::uuid`;
    await this.audit.log(user, 'frz_removida', rows[0].nome, { id });
    return { ok: true };
  }
}
