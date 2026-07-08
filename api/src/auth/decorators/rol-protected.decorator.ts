import { SetMetadata } from '@nestjs/common';

import { ValidRoles } from '../interfaces';

export const META_ROLES = 'role';

export const RolProtected = (...args: ValidRoles[]) => {
  return SetMetadata(META_ROLES, args);
};
