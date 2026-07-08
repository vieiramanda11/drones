import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';

import { AuditService } from '../audit/audit.service';
import { JwtPayload } from '../auth/interfaces';
import { PrismaService } from '../prisma/prisma.service';
import { SitesService } from '../sites/sites.service';
import { CreateGeofenceDto } from './dto/create-geofence.dto';

@Injectable()
export class GeofencesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sitesService: SitesService,
    private readonly audit: AuditService
  ) {}

  async findAll(tenantId: string) {
    const geofences = await this.prisma.$queryRaw<unknown[]>`
      SELECT g.id, g.site_id, g.nome, ST_AsGeoJSON(g.geom::geometry)::json AS geom,
             g.severidade, g.regras, g.ativo
      FROM geofences g JOIN sites st ON st.id = g.site_id
      WHERE st.tenant_id = ${tenantId} ORDER BY g.criado_em`;
    return { geofences };
  }

  async create(user: JwtPayload, dto: CreateGeofenceDto) {
    const { site_id, nome, geom, severidade = 'media', regras = {} } = dto;
    if (geom?.type !== 'Polygon') {
      throw new BadRequestException('site_id, nome e geom (GeoJSON Polygon) obrigatórios');
    }
    if (!(await this.sitesService.ownSite(user.tenant_id, site_id))) {
      throw new ForbiddenException('site de outro tenant');
    }
    const rows = await this.prisma.$queryRaw<{ id: string }[]>`
      INSERT INTO geofences (site_id, nome, geom, severidade, regras)
      VALUES (${site_id}::uuid, ${nome}, ST_GeomFromGeoJSON(${JSON.stringify(geom)})::geography,
              ${severidade}, ${JSON.stringify(regras)}::jsonb)
      RETURNING id`;
    await this.audit.log(user, 'geofence_criada', rows[0].id, { nome, severidade });
    return { id: rows[0].id };
  }

  // soft delete: a zona é desativada, não removida (histórico de incidentes)
  async remove(user: JwtPayload, id: string) {
    const { count } = await this.prisma.geofence.updateMany({
      where: { id, site: { tenant_id: user.tenant_id } },
      data: { ativo: false },
    });
    if (count === 0) throw new NotFoundException('não encontrada');
    await this.audit.log(user, 'geofence_desativada', id);
    return { ok: true };
  }
}
