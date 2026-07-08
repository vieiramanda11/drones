import { Injectable } from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class SensorsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(tenantId: string) {
    const sensors = await this.prisma.sensor.findMany({
      where: { site: { tenant_id: tenantId } },
      orderBy: { nome: 'asc' },
    });
    return { sensors };
  }
}
