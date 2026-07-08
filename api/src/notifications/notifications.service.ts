import { randomUUID } from 'node:crypto';

import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';

import { AuditService } from '../audit/audit.service';
import { JwtPayload } from '../auth/interfaces';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { CreateTargetDto } from './dto/create-target.dto';

// Stream Redis consumido pelo worker `alerts` (services/alerts). O job é UM campo
// "job" com um JSON — o consumidor faz JSON.parse(fields[1]).
const ALERT_STREAM = 'alert_jobs';

// Validação simples de e-mail (o service alerts valida/entrega de fato).
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface TargetRow {
  id: string;
  canal: string;
  destino: string;
  nome: string | null;
  ativo: boolean;
  criado_em: Date;
}

@Injectable()
export class NotificationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly redis: RedisService
  ) {}

  async findAll(tenantId: string) {
    const targets = await this.prisma.$queryRaw<TargetRow[]>`
      SELECT id, canal, destino, nome, ativo, criado_em
      FROM notification_targets
      WHERE tenant_id = ${tenantId}::uuid
      ORDER BY criado_em DESC`;
    return { targets };
  }

  // Cria/ativa (UPSERT por tenant+canal+destino). Valida formato do destino.
  async create(user: JwtPayload, dto: CreateTargetDto) {
    const canal = dto.canal;
    const destino = dto.destino.trim();
    const ativo = dto.ativo ?? true;

    if (canal === 'email' && !EMAIL_RE.test(destino)) {
      throw new BadRequestException('destino de e-mail inválido');
    }
    if (canal === 'whatsapp' && !destino.startsWith('+')) {
      throw new BadRequestException('destino de whatsapp deve começar com "+" (E.164)');
    }

    const rows = await this.prisma.$queryRaw<TargetRow[]>`
      INSERT INTO notification_targets (tenant_id, canal, destino, nome, ativo)
      VALUES (${user.tenant_id}::uuid, ${canal}, ${destino}, ${dto.nome ?? null}, ${ativo})
      ON CONFLICT (tenant_id, canal, destino)
      DO UPDATE SET nome = EXCLUDED.nome, ativo = EXCLUDED.ativo
      RETURNING id, canal, destino, nome, ativo, criado_em`;

    const target = rows[0];
    await this.audit.log(user, 'notif_target_criado', target.id, { canal, destino, ativo });
    return { target };
  }

  // Liga/desliga um destinatário do tenant.
  async setActive(user: JwtPayload, id: string, ativo: boolean) {
    const rows = await this.prisma.$queryRaw<TargetRow[]>`
      UPDATE notification_targets
      SET ativo = ${ativo}
      WHERE id = ${id}::uuid AND tenant_id = ${user.tenant_id}::uuid
      RETURNING id, canal, destino, nome, ativo, criado_em`;
    if (rows.length === 0) throw new NotFoundException('destinatário não encontrado');
    await this.audit.log(user, 'notif_target_atualizado', id, { ativo });
    return { target: rows[0] };
  }

  async remove(user: JwtPayload, id: string) {
    const rows = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT id FROM notification_targets
      WHERE id = ${id}::uuid AND tenant_id = ${user.tenant_id}::uuid
      LIMIT 1`;
    if (rows.length === 0) throw new NotFoundException('destinatário não encontrado');
    await this.prisma.$executeRaw`
      DELETE FROM notification_targets WHERE id = ${id}::uuid AND tenant_id = ${user.tenant_id}::uuid`;
    await this.audit.log(user, 'notif_target_removido', id, null);
    return { ok: true };
  }

  // Dispara um alerta de TESTE: publica um job com test=true e incident_id=null no
  // stream alert_jobs. O service alerts trata test=true SEM gravar em alerts (a FK
  // incident_id não é violada porque é null).
  async test(user: JwtPayload) {
    const site = await this.prisma.site.findFirst({
      where: { tenant_id: user.tenant_id },
      select: { id: true },
      orderBy: { criado_em: 'asc' },
    });

    const job = {
      test: true,
      tenant_id: user.tenant_id,
      site_id: site?.id ?? null,
      geofence: 'TESTE',
      severidade: 'baixa',
      canais: ['whatsapp', 'email'],
      drone_serial: 'TESTE',
      autorizado: 'desconhecido',
      lat: null,
      lon: null,
      ts: new Date().toISOString(),
      incident_id: null,
    };

    // incident_id do JOB é null (FK), mas o job de teste carrega um id lógico próprio.
    (job as Record<string, unknown>).test_id = `test-${randomUUID()}`;

    await this.redis.xadd(ALERT_STREAM, '*', 'job', JSON.stringify(job));

    const ativos = await this.prisma.$queryRaw<{ n: bigint }[]>`
      SELECT count(*) AS n FROM notification_targets
      WHERE tenant_id = ${user.tenant_id}::uuid AND ativo = true`;

    const alvos_ativos = Number(ativos[0]?.n ?? 0);
    await this.audit.log(user, 'notif_teste', site?.id ?? null, { alvos_ativos });
    return { enviado: true, alvos_ativos };
  }
}
