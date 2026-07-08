import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';

import { AuditService } from '../audit/audit.service';
import { JwtPayload } from '../auth/interfaces';
import { PrismaService } from '../prisma/prisma.service';
import { CreateSarpasAuthorizationDto } from './dto/create-sarpas-authorization.dto';

@Injectable()
export class SarpasService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService
  ) {}

  async findAll(tenantId: string) {
    const authorizations = await this.prisma.$queryRaw<unknown[]>`
      SELECT sa.id, sa.drone_serial, sa.descricao, sa.codigo_sarpas,
             sa.centro_lat, sa.centro_lon, sa.raio_m, sa.inicio, sa.fim,
             sa.criado_em, u.nome AS autor
      FROM sarpas_authorizations sa LEFT JOIN users u ON u.id = sa.criado_por
      WHERE sa.tenant_id = ${tenantId}
      ORDER BY sa.inicio DESC`;
    return { authorizations };
  }

  async create(user: JwtPayload, dto: CreateSarpasAuthorizationDto) {
    const inicio = new Date(dto.inicio);
    const fim = new Date(dto.fim);
    if (inicio.getTime() >= fim.getTime()) {
      throw new BadRequestException('inicio deve ser anterior a fim');
    }
    const row = await this.prisma.sarpasAuthorization.create({
      data: {
        tenant_id: user.tenant_id,
        drone_serial: dto.drone_serial,
        descricao: dto.descricao || null,
        codigo_sarpas: dto.codigo_sarpas || null,
        centro_lat: dto.centro_lat,
        centro_lon: dto.centro_lon,
        ...(dto.raio_m != null ? { raio_m: dto.raio_m } : {}),
        inicio,
        fim,
        criado_por: user.sub,
      },
      select: { id: true },
    });
    await this.audit.log(user, 'sarpas_criada', dto.drone_serial, {
      id: row.id,
      codigo_sarpas: dto.codigo_sarpas || null,
      inicio: dto.inicio,
      fim: dto.fim,
    });
    return { id: row.id };
  }

  async remove(user: JwtPayload, id: string) {
    const row = await this.prisma.sarpasAuthorization.findFirst({
      where: { id, tenant_id: user.tenant_id },
      select: { id: true, drone_serial: true },
    });
    if (!row) throw new NotFoundException('não encontrado');
    await this.prisma.sarpasAuthorization.delete({ where: { id: row.id } });
    await this.audit.log(user, 'sarpas_removida', row.drone_serial, { id });
    return { ok: true };
  }
}
