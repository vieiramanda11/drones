import { Injectable, NotFoundException } from '@nestjs/common';

import { AuditService } from '../audit/audit.service';
import { JwtPayload } from '../auth/interfaces';
import { PrismaService } from '../prisma/prisma.service';
import { CreateWatchlistEntryDto } from './dto/create-watchlist-entry.dto';

@Injectable()
export class WatchlistService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService
  ) {}

  async findAll(tenantId: string) {
    const watchlist = await this.prisma.$queryRaw<unknown[]>`
      SELECT w.id, w.tipo, w.drone_serial, w.nota, w.criado_em, u.nome AS autor
      FROM watchlist w LEFT JOIN users u ON u.id = w.autor_id
      WHERE w.tenant_id = ${tenantId} ORDER BY w.criado_em DESC`;
    return { watchlist };
  }

  // upsert por (tenant, serial): reenvio atualiza tipo/nota/autor
  async upsert(user: JwtPayload, { tipo, drone_serial, nota }: CreateWatchlistEntryDto) {
    const row = await this.prisma.watchlist.upsert({
      where: { tenant_id_drone_serial: { tenant_id: user.tenant_id, drone_serial } },
      create: {
        tenant_id: user.tenant_id,
        tipo,
        drone_serial,
        nota: nota || null,
        autor_id: user.sub,
      },
      update: { tipo, nota: nota || null, autor_id: user.sub },
      select: { id: true },
    });
    await this.audit.log(user, 'watchlist_upsert', drone_serial, { tipo });
    return { id: row.id };
  }

  async remove(user: JwtPayload, id: string) {
    const row = await this.prisma.watchlist.findFirst({
      where: { id, tenant_id: user.tenant_id },
      select: { id: true, drone_serial: true },
    });
    if (!row) throw new NotFoundException('não encontrado');
    await this.prisma.watchlist.delete({ where: { id: row.id } });
    await this.audit.log(user, 'watchlist_removida', row.drone_serial);
    return { ok: true };
  }
}
