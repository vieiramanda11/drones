import { Body, Controller, Delete, Get, HttpCode, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

import { Auth, GetUser } from '../auth/decorators';
import { JwtPayload, ValidRoles } from '../auth/interfaces';
import { CreateGeofenceDto } from './dto/create-geofence.dto';
import { GeofencesService } from './geofences.service';

@ApiBearerAuth()
@ApiTags('Geofences')
@Controller('geofences')
export class GeofencesController {
  constructor(private readonly geofencesService: GeofencesService) {}

  @Get()
  @ApiOperation({ summary: 'GET ALL GEOFENCES', description: 'Lista as zonas dos sites do tenant.' })
  @ApiResponse({ status: 200, description: 'Ok' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @Auth()
  findAll(@GetUser() user: JwtPayload) {
    return this.geofencesService.findAll(user.tenant_id);
  }

  @Post()
  @HttpCode(200)
  @ApiOperation({
    summary: 'CREATE GEOFENCE',
    description: 'Cria uma zona (GeoJSON Polygon). Permitido aos papéis "admin" e "operador".',
  })
  @ApiResponse({ status: 200, description: 'Ok' })
  @ApiResponse({ status: 400, description: 'Bad request' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @Auth(ValidRoles.admin, ValidRoles.operador)
  create(@Body() createGeofenceDto: CreateGeofenceDto, @GetUser() user: JwtPayload) {
    return this.geofencesService.create(user, createGeofenceDto);
  }

  @Delete(':id')
  @ApiOperation({
    summary: 'DEACTIVATE GEOFENCE',
    description: 'Desativa (soft delete) uma zona. Permitido aos papéis "admin" e "operador".',
  })
  @ApiResponse({ status: 200, description: 'Ok' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({ status: 404, description: 'Not found' })
  @Auth(ValidRoles.admin, ValidRoles.operador)
  remove(@Param('id') id: string, @GetUser() user: JwtPayload) {
    return this.geofencesService.remove(user, id);
  }
}
