import { BadRequestException, Injectable } from '@nestjs/common';

import { AuditService } from '../audit/audit.service';
import { JwtPayload } from '../auth/interfaces';
import { PrismaService } from '../prisma/prisma.service';
import { KNOWN_FLAGS, KnownFlag } from './flags.constants';

interface FlagRow {
  chave: string;
  valor: unknown; // JSONB (boolean)
}

@Injectable()
export class FlagsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService
  ) {}

  private isKnown(chave: string): chave is KnownFlag {
    return (KNOWN_FLAGS as readonly string[]).includes(chave);
  }

  private toBool(valor: unknown): boolean {
    // valor JSONB pode chegar como boolean ou string dependendo do driver.
    if (typeof valor === 'boolean') return valor;
    if (typeof valor === 'string') return valor === 'true';
    return Boolean(valor);
  }

  // Efetivo do tenant: override do tenant → default global (tenant_id NULL) → false.
  async effective(user: JwtPayload) {
    const rows = await this.prisma.$queryRaw<FlagRow[]>`
      SELECT chave, valor, tenant_id
      FROM feature_flags
      WHERE tenant_id = ${user.tenant_id}::uuid OR tenant_id IS NULL`;

    const globals = new Map<string, boolean>();
    const tenant = new Map<string, boolean>();
    for (const r of rows as (FlagRow & { tenant_id: string | null })[]) {
      const target = r.tenant_id ? tenant : globals;
      target.set(r.chave, this.toBool(r.valor));
    }

    const flags: Record<string, boolean> = {};
    for (const chave of KNOWN_FLAGS) {
      flags[chave] = tenant.has(chave)
        ? (tenant.get(chave) as boolean)
        : globals.has(chave)
          ? (globals.get(chave) as boolean)
          : false;
    }
    return { flags };
  }

  // Upsert do override do tenant (feature_flags com tenant_id = tenant do usuário).
  async setOverride(user: JwtPayload, chave: string, valor: boolean) {
    if (!this.isKnown(chave)) {
      throw new BadRequestException(`flag desconhecida: ${chave}`);
    }
    const valorJson = JSON.stringify(valor);
    await this.prisma.$executeRaw`
      INSERT INTO feature_flags (tenant_id, chave, valor, atualizado_em)
      VALUES (${user.tenant_id}::uuid, ${chave}, ${valorJson}::jsonb, now())
      ON CONFLICT (tenant_id, chave)
      DO UPDATE SET valor = EXCLUDED.valor, atualizado_em = now()`;

    await this.audit.log(user, 'flag_alterada', chave, { valor });
    return { chave, valor };
  }
}
