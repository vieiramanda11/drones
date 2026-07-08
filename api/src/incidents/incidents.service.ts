import { Injectable, NotFoundException } from '@nestjs/common';

import { AuditService } from '../audit/audit.service';
import { JwtPayload } from '../auth/interfaces';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { SisantService } from '../sisant/sisant.service';
import { ListIncidentsQueryDto } from './dto/list-incidents-query.dto';

export interface IncidentRow {
  id: string;
  site_id: string;
  track_id: string;
  geofence_id: string | null;
  drone_serial: string | null;
  make_model: string | null;
  autorizado: string;
  severidade_max: string;
  inicio: Date;
  fim: Date | null;
  status: string;
  geofence_nome: string | null;
  site_nome: string;
}

@Injectable()
export class IncidentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly sisant: SisantService
  ) {}

  async findAll(user: JwtPayload, { status, site_id, limit = 100 }: ListIncidentsQueryDto) {
    const conditions = [Prisma.sql`st.tenant_id = ${user.tenant_id}`];
    if (status) conditions.push(Prisma.sql`i.status = ${status}`);
    if (site_id) conditions.push(Prisma.sql`i.site_id = ${site_id}`);
    const max = Math.min(Number(limit), 500);

    const incidents = await this.prisma.$queryRaw<unknown[]>(Prisma.sql`
      SELECT i.*, g.nome AS geofence_nome, st.nome AS site_nome,
             (SELECT COUNT(*) FROM alerts a WHERE a.incident_id = i.id)::int AS n_alertas
      FROM incidents i
      JOIN sites st ON st.id = i.site_id
      LEFT JOIN geofences g ON g.id = i.geofence_id
      WHERE ${Prisma.join(conditions, ' AND ')}
      ORDER BY i.inicio DESC LIMIT ${max}`);
    return { incidents };
  }

  // incidente do tenant do usuário (isolamento multi-tenant) ou undefined
  async ownIncident(user: JwtPayload, id: string): Promise<IncidentRow | undefined> {
    const rows = await this.prisma.$queryRaw<IncidentRow[]>`
      SELECT i.*, g.nome AS geofence_nome, st.nome AS site_nome
      FROM incidents i JOIN sites st ON st.id = i.site_id
      LEFT JOIN geofences g ON g.id = i.geofence_id
      WHERE i.id = ${id} AND st.tenant_id = ${user.tenant_id}`;
    return rows[0];
  }

  async findOne(user: JwtPayload, id: string) {
    const incident = await this.ownIncident(user, id);
    if (!incident) throw new NotFoundException('não encontrado');
    const alerts = await this.prisma.alert.findMany({
      where: { incident_id: id },
      select: { canal: true, destino: true, mensagem: true, enviado_em: true, status_entrega: true },
      orderBy: { enviado_em: 'asc' },
    });
    const reports = await this.prisma.report.findMany({
      where: { incident_id: id },
      select: { id: true, gerado_em: true, sha256: true },
      orderBy: { gerado_em: 'desc' },
    });
    // Enriquecimento SISANT: cadastro do drone pelo serial detectado (ou null).
    const sisant = incident.drone_serial
      ? await this.sisant.lookup(incident.drone_serial)
      : null;
    return { incident, alerts, reports, sisant };
  }

  // Replay: trilha completa do voo associado ao incidente (hypertable Timescale)
  async findPoints(user: JwtPayload, id: string) {
    const incident = await this.ownIncident(user, id);
    if (!incident) throw new NotFoundException('não encontrado');
    const points = await this.prisma.$queryRaw<unknown[]>`
      SELECT ts, lat, lon, alt_m, speed_mps, heading_deg, rssi, pilot_lat, pilot_lon
      FROM track_points WHERE track_id = ${incident.track_id} ORDER BY ts LIMIT 20000`;
    return { points };
  }

  async acknowledge(user: JwtPayload, id: string) {
    const incident = await this.ownIncident(user, id);
    if (!incident) throw new NotFoundException('não encontrado');
    await this.prisma.$executeRaw`
      UPDATE incidents SET status = 'reconhecido' WHERE id = ${id} AND status = 'aberto'`;
    await this.audit.log(user, 'incidente_reconhecido', id);
    return { ok: true };
  }

  async close(user: JwtPayload, id: string) {
    const incident = await this.ownIncident(user, id);
    if (!incident) throw new NotFoundException('não encontrado');
    await this.prisma.$executeRaw`
      UPDATE incidents SET status = 'encerrado', fim = COALESCE(fim, now()) WHERE id = ${id}`;
    await this.audit.log(user, 'incidente_encerrado', id);
    return { ok: true };
  }
}
