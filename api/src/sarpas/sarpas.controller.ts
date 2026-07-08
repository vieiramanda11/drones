import { Body, Controller, Delete, Get, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

import { Auth, GetUser } from '../auth/decorators';
import { JwtPayload, ValidRoles } from '../auth/interfaces';
import { CreateSarpasAuthorizationDto } from './dto/create-sarpas-authorization.dto';
import { SarpasService } from './sarpas.service';

@ApiBearerAuth()
@ApiTags('SARPAS')
@Controller('sarpas')
export class SarpasController {
  constructor(private readonly sarpasService: SarpasService) {}

  @Get()
  @ApiOperation({
    summary: 'GET SARPAS AUTHORIZATIONS',
    description: 'Lista autorizações SARPAS cadastradas (correlação assistida) do tenant.',
  })
  @ApiResponse({ status: 200, description: 'Ok' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @Auth()
  findAll(@GetUser() user: JwtPayload) {
    return this.sarpasService.findAll(user.tenant_id);
  }

  @Post()
  @ApiOperation({
    summary: 'CREATE SARPAS AUTHORIZATION',
    description:
      'Cadastra autorização (serial + área circular + janela). Permitido aos papéis "admin" e "operador".',
  })
  @ApiResponse({ status: 201, description: 'Created' })
  @ApiResponse({ status: 400, description: 'Bad request' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @Auth(ValidRoles.admin, ValidRoles.operador)
  create(@Body() createDto: CreateSarpasAuthorizationDto, @GetUser() user: JwtPayload) {
    return this.sarpasService.create(user, createDto);
  }

  @Delete(':id')
  @ApiOperation({
    summary: 'DELETE SARPAS AUTHORIZATION',
    description: 'Remove autorização. Permitido aos papéis "admin" e "operador".',
  })
  @ApiResponse({ status: 200, description: 'Ok' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({ status: 404, description: 'Not found' })
  @Auth(ValidRoles.admin, ValidRoles.operador)
  remove(@Param('id') id: string, @GetUser() user: JwtPayload) {
    return this.sarpasService.remove(user, id);
  }
}
