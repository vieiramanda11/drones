import { Injectable } from '@nestjs/common';

import { AuditService } from '../audit/audit.service';
import { JwtPayload } from '../auth/interfaces';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';

// Canal Pub/Sub que o worker `decea-sync` escuta para rodar a sincronização pesada.
const SYNC_CHANNEL = 'decea:sync';

interface SyncLogRow {
  tipo: string;
  fonte: string;
  itens: number;
  status: string;
  detalhe: string | null;
  ts: Date;
}

export interface NotamRow {
  notam_id: string | null;
  nome: string;
  categoria: string;
  inicio: Date | null;
  fim: Date | null;
  ativo: boolean;
}

@Injectable()
export class DeceaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly redis: RedisService
  ) {}

  // Painel de status: últimas syncs + contagens de FRZ (total, temporárias, NOTAM ativos).
  async status() {
    const ultimas_syncs = await this.prisma.$queryRaw<SyncLogRow[]>`
      SELECT tipo, fonte, itens, status, detalhe, ts
      FROM decea_sync_log
      ORDER BY ts DESC
      LIMIT 10`;

    const counts = await this.prisma.$queryRaw<
      { frz_total: bigint; frz_temporarias: bigint; notam_ativos: bigint }[]
    >`
      SELECT
        count(*)                                                              AS frz_total,
        count(*) FILTER (WHERE temporaria = true)                             AS frz_temporarias,
        count(*) FILTER (
          WHERE temporaria = true AND now() >= inicio AND now() <= fim
        )                                                                     AS notam_ativos
      FROM frz_zones`;

    const c = counts[0];
    return {
      ultimas_syncs: ultimas_syncs.map(s => ({ ...s, itens: Number(s.itens) })),
      frz_total: Number(c?.frz_total ?? 0),
      frz_temporarias: Number(c?.frz_temporarias ?? 0),
      notam_ativos: Number(c?.notam_ativos ?? 0),
    };
  }

  // Publica um pedido de sync no Redis; o worker `decea-sync` faz o trabalho pesado.
  async requestSync(user: JwtPayload) {
    await this.redis.publish(SYNC_CHANNEL, 'run');
    await this.audit.log(user, 'decea_sync_solicitado', SYNC_CHANNEL, null);
    return { solicitado: true };
  }

  // Lista as FRZ temporárias (NOTAM), com flag `ativo` = agora dentro da janela.
  async notams() {
    const rows = await this.prisma.$queryRaw<NotamRow[]>`
      SELECT
        notam_id,
        nome,
        categoria,
        inicio,
        fim,
        (now() >= inicio AND now() <= fim) AS ativo
      FROM frz_zones
      WHERE temporaria = true
      ORDER BY inicio DESC`;
    return { notams: rows };
  }
}
