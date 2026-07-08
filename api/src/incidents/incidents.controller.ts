import { Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

import { Auth, GetUser } from '../auth/decorators';
import { JwtPayload, ValidRoles } from '../auth/interfaces';
import { ListIncidentsQueryDto } from './dto/list-incidents-query.dto';
import { IncidentsService } from './incidents.service';

@ApiBearerAuth()
@ApiTags('Incidents')
@Controller('incidents')
export class IncidentsController {
  constructor(private readonly incidentsService: IncidentsService) {}

  @Get()
  @ApiOperation({ summary: 'GET ALL INCIDENTS', description: 'Lista incidentes do tenant (filtros: status, site_id, limit).' })
  @ApiResponse({ status: 200, description: 'Ok' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @Auth()
  findAll(@Query() query: ListIncidentsQueryDto, @GetUser() user: JwtPayload) {
    return this.incidentsService.findAll(user, query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'GET INCIDENT BY ID', description: 'Detalhe do incidente com alertas e laudos.' })
  @ApiResponse({ status: 200, description: 'Ok' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 404, description: 'Not found' })
  @Auth()
  findOne(@Param('id') id: string, @GetUser() user: JwtPayload) {
    return this.incidentsService.findOne(user, id);
  }

  @Get(':id/points')
  @ApiOperation({ summary: 'GET INCIDENT TRACK POINTS', description: 'Replay: pontos da trilha do voo (hypertable Timescale).' })
  @ApiResponse({ status: 200, description: 'Ok' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 404, description: 'Not found' })
  @Auth()
  findPoints(@Param('id') id: string, @GetUser() user: JwtPayload) {
    return this.incidentsService.findPoints(user, id);
  }

  @Post(':id/ack')
  @HttpCode(200)
  @ApiOperation({ summary: 'ACKNOWLEDGE INCIDENT', description: 'Reconhece incidente aberto. Permitido aos papéis "admin" e "operador".' })
  @ApiResponse({ status: 200, description: 'Ok' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({ status: 404, description: 'Not found' })
  @Auth(ValidRoles.admin, ValidRoles.operador)
  acknowledge(@Param('id') id: string, @GetUser() user: JwtPayload) {
    return this.incidentsService.acknowledge(user, id);
  }

  @Post(':id/close')
  @HttpCode(200)
  @ApiOperation({ summary: 'CLOSE INCIDENT', description: 'Encerra incidente. Permitido aos papéis "admin" e "operador".' })
  @ApiResponse({ status: 200, description: 'Ok' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({ status: 404, description: 'Not found' })
  @Auth(ValidRoles.admin, ValidRoles.operador)
  close(@Param('id') id: string, @GetUser() user: JwtPayload) {
    return this.incidentsService.close(user, id);
  }
}
