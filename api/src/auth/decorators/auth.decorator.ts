import { UseGuards, applyDecorators } from '@nestjs/common';

import { RolProtected } from './rol-protected.decorator';
import { JwtAuthGuard } from '../guards/jwt-auth/jwt-auth.guard';
import { UserRoleGuard } from '../guards/user-role/user-role.guard';
import { ValidRoles } from '../interfaces';

export function Auth(...roles: ValidRoles[]) {
  return applyDecorators(RolProtected(...roles), UseGuards(JwtAuthGuard, UserRoleGuard));
}
