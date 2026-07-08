import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

import { Auth, GetUser } from '../auth/decorators';
import { JwtPayload } from '../auth/interfaces';

@ApiBearerAuth()
@ApiTags('Me')
@Controller('me')
export class MeController {
  @Get()
  @ApiOperation({ summary: 'GET ME', description: 'Retorna o payload do token autenticado.' })
  @ApiResponse({ status: 200, description: 'Ok' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @Auth()
  me(@GetUser() user: JwtPayload) {
    return { user };
  }
}
