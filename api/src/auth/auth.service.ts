import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';

import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { LoginDto } from './dto/login.dto';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly audit: AuditService
  ) {}

  async login({ email, senha }: LoginDto) {
    const user = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true, tenant_id: true, nome: true, email: true, senha_hash: true, papel: true },
    });

    // pgcrypto gera hashes $2a$ — compatíveis com bcryptjs
    if (!user || !bcrypt.compareSync(senha, user.senha_hash)) {
      throw new UnauthorizedException('credenciais inválidas');
    }

    await this.audit.log({ tenant_id: user.tenant_id, sub: user.id }, 'login');

    return {
      token: this.jwtService.sign({
        sub: user.id,
        tenant_id: user.tenant_id,
        papel: user.papel,
        nome: user.nome,
      }),
      user: { id: user.id, nome: user.nome, email: user.email, papel: user.papel },
    };
  }
}
