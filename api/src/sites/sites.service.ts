import { Injectable } from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class SitesService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(tenantId: string) {
    const sites = await this.prisma.site.findMany({
      where: { tenant_id: tenantId },
      select: { id: true, nome: true, lat: true, lon: true, timezone: true },
      orderBy: { nome: 'asc' },
    });
    return { sites };
  }

  // garante que o site pertence ao tenant do usuário (isolamento multi-tenant)
  async ownSite(tenantId: string, siteId: string): Promise<boolean> {
    const count = await this.prisma.site.count({ where: { id: siteId, tenant_id: tenantId } });
    return count > 0;
  }
}
