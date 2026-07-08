import { randomBytes } from 'node:crypto';

import { Injectable, NotFoundException } from '@nestjs/common';

import { AuditService } from '../audit/audit.service';
import { JwtPayload } from '../auth/interfaces';
import { PrismaService } from '../prisma/prisma.service';
import { CreateWebhookDto } from './dto/create-webhook.dto';

@Injectable()
export class WebhooksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService
  ) {}

  // lista sem expor o secret inteiro — só um preview de 6 chars
  async findAll(tenantId: string) {
    const rows = await this.prisma.webhook.findMany({
      where: { tenant_id: tenantId },
      orderBy: { criado_em: 'desc' },
    });
    const webhooks = rows.map(({ secret, ...w }) => ({
      ...w,
      secret_preview: `${secret.slice(0, 6)}…`,
    }));
    return { webhooks };
  }

  // o secret completo é retornado UMA única vez, na resposta do POST
  async create(user: JwtPayload, { url, eventos }: CreateWebhookDto) {
    const secret = randomBytes(16).toString('hex'); // 32 chars hex
    const row = await this.prisma.webhook.create({
      data: {
        tenant_id: user.tenant_id,
        url,
        ...(eventos?.length ? { eventos } : {}),
        secret,
      },
      select: { id: true, url: true, eventos: true, ativo: true, criado_em: true },
    });
    await this.audit.log(user, 'webhook_criado', row.id, { url, eventos: row.eventos });
    return { ...row, secret };
  }

  async remove(user: JwtPayload, id: string) {
    const row = await this.prisma.webhook.findFirst({
      where: { id, tenant_id: user.tenant_id },
      select: { id: true, url: true },
    });
    if (!row) throw new NotFoundException('não encontrado');
    await this.prisma.webhook.delete({ where: { id: row.id } });
    await this.audit.log(user, 'webhook_removido', row.id, { url: row.url });
    return { ok: true };
  }
}
