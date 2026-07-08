import { Injectable } from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class FrzService {
  constructor(private readonly prisma: PrismaService) {}

  // FRZs embutidas (ICA 100-40): zonas onde voo é proibido/restrito por norma.
  async findAll() {
    const frz = await this.prisma.$queryRaw<unknown[]>`
      SELECT id, nome, categoria, ST_AsGeoJSON(geom::geometry)::json AS geom, fonte
      FROM frz_zones`;
    return { frz };
  }
}
