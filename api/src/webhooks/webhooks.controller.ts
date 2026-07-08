import { Body, Controller, Delete, Get, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

import { Auth, GetUser } from '../auth/decorators';
import { JwtPayload, ValidRoles } from '../auth/interfaces';
import { CreateWebhookDto } from './dto/create-webhook.dto';
import { WebhooksService } from './webhooks.service';

@ApiBearerAuth()
@ApiTags('Webhooks')
@Controller('webhooks')
export class WebhooksController {
  constructor(private readonly webhooksService: WebhooksService) {}

  @Get()
  @ApiOperation({ summary: 'GET WEBHOOKS', description: 'Lista webhooks do tenant (secret truncado em 6 chars).' })
  @ApiResponse({ status: 200, description: 'Ok' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @Auth()
  findAll(@GetUser() user: JwtPayload) {
    return this.webhooksService.findAll(user.tenant_id);
  }

  @Post()
  @ApiOperation({
    summary: 'CREATE WEBHOOK',
    description:
      'Cria webhook e gera secret (retornado UMA única vez nesta resposta). Permitido aos papéis "admin" e "operador".',
  })
  @ApiResponse({ status: 201, description: 'Created' })
  @ApiResponse({ status: 400, description: 'Bad request' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @Auth(ValidRoles.admin, ValidRoles.operador)
  create(@Body() createDto: CreateWebhookDto, @GetUser() user: JwtPayload) {
    return this.webhooksService.create(user, createDto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'DELETE WEBHOOK', description: 'Remove webhook. Permitido aos papéis "admin" e "operador".' })
  @ApiResponse({ status: 200, description: 'Ok' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({ status: 404, description: 'Not found' })
  @Auth(ValidRoles.admin, ValidRoles.operador)
  remove(@Param('id') id: string, @GetUser() user: JwtPayload) {
    return this.webhooksService.remove(user, id);
  }
}
