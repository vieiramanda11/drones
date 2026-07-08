import { Injectable } from '@nestjs/common';

import { JwtPayload } from '../auth/interfaces';
import { PrismaService } from '../prisma/prisma.service';

interface NetworkAgg {
  total_voos: number;
  sites_distintos: number;
  primeiro: Date | null;
  ultimo: Date | null;
  nao_autorizados: number;
}

@Injectable()
export class NetworkService {
  constructor(private readonly prisma: PrismaService) {}

  // Rede nacional (efeito de rede do produto): o histórico de um serial é
  // consultado em TODOS os tenants, mas sites de outros clientes aparecem
  // anonimizados como "Site de outro cliente".
  async search(user: JwtPayload, serial: string) {
    const [agg, ocorrencias] = await Promise.all([
      this.prisma.$queryRaw<NetworkAgg[]>`
        SELECT COUNT(*)::int AS total_voos,
               COUNT(DISTINCT t.site_id)::int AS sites_distintos,
               MIN(t.first_seen) AS primeiro,
               MAX(t.last_seen) AS ultimo,
               COUNT(*) FILTER (WHERE t.autorizado = 'nao_autorizado')::int AS nao_autorizados
        FROM tracks t WHERE t.drone_serial = ${serial}`,
      this.prisma.$queryRaw<unknown[]>`
        SELECT t.first_seen AS quando, t.autorizado, t.metodo,
               CASE WHEN s.tenant_id = ${user.tenant_id} THEN s.nome
                    ELSE 'Site de outro cliente' END AS site
        FROM tracks t JOIN sites s ON s.id = t.site_id
        WHERE t.drone_serial = ${serial}
        ORDER BY t.first_seen DESC LIMIT 50`,
    ]);
    return { serial, ...agg[0], ocorrencias };
  }
}
