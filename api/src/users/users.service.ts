import { Injectable } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';

import { AuditService } from '../audit/audit.service';
import { JwtPayload } from '../auth/interfaces';
import { PrismaService } from '../prisma/prisma.service';
import { CreateUserDto } from './dto/create-user.dto';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService
  ) {}

  async findAll(tenantId: string) {
    const users = await this.prisma.user.findMany({
      where: { tenant_id: tenantId },
      select: { id: true, nome: true, email: true, papel: true, criado_em: true },
      orderBy: { nome: 'asc' },
    });
    return { users };
  }

  async create(user: JwtPayload, { nome, email, senha, papel = 'operador' }: CreateUserDto) {
    const created = await this.prisma.user.create({
      data: {
        tenant_id: user.tenant_id,
        nome,
        email,
        senha_hash: bcrypt.hashSync(senha, 10),
        papel,
      },
      select: { id: true },
    });
    await this.audit.log(user, 'usuario_criado', email, { papel });
    return { id: created.id };
  }
}
