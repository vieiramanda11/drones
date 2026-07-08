// Notifications — destinatários de alerta (WhatsApp/e-mail) por tenant + teste de envio.
import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

import { Auth, GetUser } from '../auth/decorators';
import { JwtPayload, ValidRoles } from '../auth/interfaces';
import { CreateTargetDto } from './dto/create-target.dto';
import { UpdateTargetDto } from './dto/update-target.dto';
import { NotificationsService } from './notifications.service';

@ApiBearerAuth()
@ApiTags('Notifications')
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get('targets')
  @ApiOperation({ summary: 'LIST TARGETS', description: 'Lista os destinatários de alerta do tenant.' })
  @ApiResponse({ status: 200, description: 'Ok' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @Auth()
  findAll(@GetUser() user: JwtPayload) {
    return this.notificationsService.findAll(user.tenant_id);
  }

  @Post('targets')
  @ApiOperation({
    summary: 'CREATE/ACTIVATE TARGET',
    description:
      'Cria ou reativa (UPSERT por tenant+canal+destino) um destinatário. whatsapp exige "+" ' +
      '(E.164); email valida formato. Permitido ao papel "admin".',
  })
  @ApiResponse({ status: 201, description: 'Created' })
  @ApiResponse({ status: 400, description: 'Bad request' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @Auth(ValidRoles.admin)
  create(@Body() dto: CreateTargetDto, @GetUser() user: JwtPayload) {
    return this.notificationsService.create(user, dto);
  }

  @Patch('targets/:id')
  @ApiOperation({
    summary: 'TOGGLE TARGET',
    description: 'Liga/desliga um destinatário do tenant. Permitido ao papel "admin".',
  })
  @ApiResponse({ status: 200, description: 'Ok' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({ status: 404, description: 'Not found' })
  @Auth(ValidRoles.admin)
  setActive(@Param('id') id: string, @Body() dto: UpdateTargetDto, @GetUser() user: JwtPayload) {
    return this.notificationsService.setActive(user, id, dto.ativo);
  }

  @Delete('targets/:id')
  @ApiOperation({ summary: 'DELETE TARGET', description: 'Remove um destinatário do tenant. Permitido ao papel "admin".' })
  @ApiResponse({ status: 200, description: 'Ok' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({ status: 404, description: 'Not found' })
  @Auth(ValidRoles.admin)
  remove(@Param('id') id: string, @GetUser() user: JwtPayload) {
    return this.notificationsService.remove(user, id);
  }

  @Post('test')
  @HttpCode(200)
  @ApiOperation({
    summary: 'TEST ALERT',
    description:
      'Dispara um alerta de TESTE (job test=true, incident_id=null no stream alert_jobs). ' +
      'Permitido ao papel "admin".',
  })
  @ApiResponse({ status: 200, description: 'Ok' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @Auth(ValidRoles.admin)
  test(@GetUser() user: JwtPayload) {
    return this.notificationsService.test(user);
  }
}
