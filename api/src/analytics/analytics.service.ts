import { Injectable } from '@nestjs/common';

import { JwtPayload } from '../auth/interfaces';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { SummaryQueryDto } from './dto/summary-query.dto';

@Injectable()
export class AnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  // Painel analítico do tenant: voos por dia, horas de pico, zonas mais
  // violadas, seriais reincidentes, altitude e método de localização.
  async summary(user: JwtPayload, { site_id, days = 30 }: SummaryQueryDto) {
    const d = Math.min(Math.max(Math.trunc(Number(days)) || 30, 1), 90);

    // voos = trilhas (tracks), sempre escopadas ao tenant via join sites
    const trackConds = [
      Prisma.sql`s.tenant_id = ${user.tenant_id}`,
      Prisma.sql`t.first_seen >= now() - ${d} * interval '1 day'`,
    ];
    if (site_id) trackConds.push(Prisma.sql`t.site_id = ${site_id}`);
    const trackWhere = Prisma.join(trackConds, ' AND ');

    const incidentConds = [
      Prisma.sql`s.tenant_id = ${user.tenant_id}`,
      Prisma.sql`i.inicio >= now() - ${d} * interval '1 day'`,
    ];
    if (site_id) incidentConds.push(Prisma.sql`i.site_id = ${site_id}`);
    const incidentWhere = Prisma.join(incidentConds, ' AND ');

    const [voos_por_dia, horas_pico, zonas, reincidentes, altitudeRows, metodo] =
      await Promise.all([
        this.prisma.$queryRaw<unknown[]>(Prisma.sql`
          SELECT to_char(date_trunc('day', t.first_seen), 'YYYY-MM-DD') AS dia,
                 COUNT(*)::int AS total,
                 COUNT(*) FILTER (WHERE t.autorizado = 'nao_autorizado')::int AS nao_autorizados
          FROM tracks t JOIN sites s ON s.id = t.site_id
          WHERE ${trackWhere}
          GROUP BY 1 ORDER BY 1`),

        this.prisma.$queryRaw<unknown[]>(Prisma.sql`
          SELECT extract(hour FROM t.first_seen)::int AS hora, COUNT(*)::int AS total
          FROM tracks t JOIN sites s ON s.id = t.site_id
          WHERE ${trackWhere}
          GROUP BY 1 ORDER BY 1`),

        this.prisma.$queryRaw<unknown[]>(Prisma.sql`
          SELECT g.nome, COUNT(*)::int AS violacoes
          FROM incidents i
          JOIN sites s ON s.id = i.site_id
          JOIN geofences g ON g.id = i.geofence_id
          WHERE ${incidentWhere}
          GROUP BY g.nome ORDER BY violacoes DESC`),

        this.prisma.$queryRaw<unknown[]>(Prisma.sql`
          SELECT t.drone_serial, COUNT(*)::int AS voos, MAX(t.last_seen) AS ultimo
          FROM tracks t JOIN sites s ON s.id = t.site_id
          WHERE ${trackWhere} AND t.drone_serial IS NOT NULL
          GROUP BY t.drone_serial HAVING COUNT(*) >= 2
          ORDER BY voos DESC, ultimo DESC LIMIT 10`),

        this.prisma.$queryRaw<{ media_m: number; max_m: number }[]>(Prisma.sql`
          SELECT COALESCE(ROUND(AVG(p.alt_m)::numeric, 1), 0)::float AS media_m,
                 COALESCE(MAX(p.alt_m), 0)::float AS max_m
          FROM track_points p
          JOIN tracks t ON t.id = p.track_id
          JOIN sites s ON s.id = t.site_id
          WHERE ${trackWhere} AND p.ts >= now() - ${d} * interval '1 day'`),

        this.prisma.$queryRaw<unknown[]>(Prisma.sql`
          SELECT t.metodo, COUNT(*)::int AS total
          FROM tracks t JOIN sites s ON s.id = t.site_id
          WHERE ${trackWhere}
          GROUP BY 1 ORDER BY 2 DESC`),
      ]);

    return {
      voos_por_dia,
      horas_pico,
      zonas,
      reincidentes,
      altitude: altitudeRows[0] ?? { media_m: 0, max_m: 0 },
      metodo,
    };
  }
}
