import { Injectable, NotFoundException } from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';

export interface SharedIncidentRow {
  id: string;
  site_id: string;
  track_id: string;
  drone_serial: string | null;
  make_model: string | null;
  autorizado: string;
  severidade_max: string;
  inicio: Date;
  fim: Date | null;
  status: string;
  geofence_nome: string | null;
  site_nome: string;
  site_lat: number;
  site_lon: number;
}

// Link compartilhável: a PM (ou quem receber o link) vê o incidente e a posição
// ao vivo daquele drone específico, sem login e sem acesso a mais nada do tenant.
@Injectable()
export class PublicService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService
  ) {}

  async share(token: string) {
    const rows = await this.prisma.$queryRaw<SharedIncidentRow[]>`
      SELECT i.id, i.site_id, i.track_id, i.drone_serial, i.make_model, i.autorizado,
             i.severidade_max, i.inicio, i.fim, i.status,
             g.nome AS geofence_nome, st.nome AS site_nome, st.lat AS site_lat, st.lon AS site_lon
      FROM share_tokens sh
      JOIN incidents i ON i.id = sh.incident_id
      JOIN sites st ON st.id = i.site_id
      LEFT JOIN geofences g ON g.id = i.geofence_id
      WHERE sh.token = ${token} AND sh.expira_em > now()`;
    const incident = rows[0];
    if (!incident) throw new NotFoundException('link inválido ou expirado');

    const live = await this.redis.hget(`live:tracks:${incident.site_id}`, incident.track_id);
    const points = await this.prisma.$queryRaw<unknown[]>`
      SELECT ts, lat, lon, alt_m FROM track_points
      WHERE track_id = ${incident.track_id} ORDER BY ts LIMIT 5000`;
    return { incident, live: live ? JSON.parse(live) : null, points };
  }
}
