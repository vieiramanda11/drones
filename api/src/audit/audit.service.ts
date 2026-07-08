import { Injectable } from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';

interface AuditActor {
  tenant_id?: string | null;
  sub?: string | null;
}

/**
 * Trilha de auditoria (LGPD): toda ação mutante fica registrada em audit_log.
 */
@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async log(
    actor: AuditActor | null,
    acao: string,
    alvo: string | null = null,
    detalhes: Record<string, unknown> | null = null
  ): Promise<void> {
    await this.prisma.auditLog.create({
      data: {
        tenant_id: actor?.tenant_id ?? null,
        user_id: actor?.sub ?? null,
        acao,
        alvo,
        ...(detalhes ? { detalhes: detalhes as object } : {}),
      },
    });
  }
}
