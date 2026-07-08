// DECEA — status e gatilho da sincronização (FRZ/NOTAM/SARPAS). A sincronização
// PESADA roda no worker `decea-sync`; esta API só expõe status e um trigger via Redis.
import { Controller, Get, HttpCode, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

import { Auth, GetUser } from '../auth/decorators';
import { JwtPayload, ValidRoles } from '../auth/interfaces';
import { DeceaService } from './decea.service';

@ApiBearerAuth()
@ApiTags('DECEA')
@Controller('decea')
export class DeceaController {
  constructor(private readonly deceaService: DeceaService) {}

  @Get('status')
  @ApiOperation({
    summary: 'DECEA STATUS',
    description:
      'Retorna as últimas 10 sincronizações (decea_sync_log) e contagens de FRZ ' +
      '(total, temporárias e NOTAM ativos agora).',
  })
  @ApiResponse({ status: 200, description: 'Ok' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @Auth()
  status() {
    return this.deceaService.status();
  }

  @Post('sync')
  @HttpCode(200)
  @ApiOperation({
    summary: 'TRIGGER DECEA SYNC',
    description:
      'Publica um pedido de sincronização no Redis (canal "decea:sync"). O worker ' +
      '`decea-sync` faz o trabalho pesado. Permitido ao papel "admin".',
  })
  @ApiResponse({ status: 200, description: 'Ok' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @Auth(ValidRoles.admin)
  sync(@GetUser() user: JwtPayload) {
    return this.deceaService.requestSync(user);
  }

  @Get('notams')
  @ApiOperation({
    summary: 'DECEA NOTAMS',
    description:
      'Lista as FRZ temporárias (NOTAM), com flag `ativo` = agora dentro da janela ' +
      '[inicio, fim], ordenado por inicio desc.',
  })
  @ApiResponse({ status: 200, description: 'Ok' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @Auth()
  notams() {
    return this.deceaService.notams();
  }
}
