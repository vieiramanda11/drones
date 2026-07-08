import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import { META_ROLES } from '../../decorators/rol-protected.decorator';
import { JwtPayload } from '../../interfaces';

@Injectable()
export class UserRoleGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const validRoles: string[] = this.reflector.get(META_ROLES, context.getHandler());

    // sem papéis especificados, basta estar autenticado
    if (!validRoles || validRoles.length === 0) return true;

    const req = context.switchToHttp().getRequest();
    const user = req.user as JwtPayload;

    if (validRoles.includes(user?.papel)) return true;

    throw new ForbiddenException('permissão insuficiente');
  }
}
