import { Body, Controller, Get, Param, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

import { Auth, GetUser } from '../auth/decorators';
import { JwtPayload, ValidRoles } from '../auth/interfaces';
import { UpdateFlagDto } from './dto/update-flag.dto';
import { FlagsService } from './flags.service';

@ApiBearerAuth()
@ApiTags('Feature flags')
@Controller('flags')
export class FlagsController {
  constructor(private readonly flagsService: FlagsService) {}

  @Get()
  @ApiOperation({
    summary: 'GET EFFECTIVE FLAGS',
    description:
      'Retorna o valor efetivo de cada flag conhecida para o tenant do usuário ' +
      '(override do tenant → default global → false).',
  })
  @ApiResponse({ status: 200, description: 'Ok' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @Auth()
  effective(@GetUser() user: JwtPayload) {
    return this.flagsService.effective(user);
  }

  @Put(':chave')
  @ApiOperation({
    summary: 'SET TENANT FLAG OVERRIDE',
    description: 'Define (upsert) o override da flag para o tenant. Permitido ao papel "admin".',
  })
  @ApiResponse({ status: 200, description: 'Ok' })
  @ApiResponse({ status: 400, description: 'Bad request (flag desconhecida)' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @Auth(ValidRoles.admin)
  setOverride(
    @Param('chave') chave: string,
    @Body() dto: UpdateFlagDto,
    @GetUser() user: JwtPayload
  ) {
    return this.flagsService.setOverride(user, chave, dto.valor);
  }
}
