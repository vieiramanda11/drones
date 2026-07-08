// SISANT — cruzamento do serial detectado com o cadastro de drones do dado
// aberto da ANAC. O CSV real vem de
// https://dados.gov.br/dados/conjuntos-dados/aeronaves-drones-cadastrados
import { Body, Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

import { Auth, GetUser } from '../auth/decorators';
import { JwtPayload, ValidRoles } from '../auth/interfaces';
import { ImportSisantDto } from './dto/import-sisant.dto';
import { LookupSisantDto } from './dto/lookup-sisant.dto';
import { SisantService } from './sisant.service';

@ApiBearerAuth()
@ApiTags('SISANT')
@Controller('sisant')
export class SisantController {
  constructor(private readonly sisantService: SisantService) {}

  @Get('lookup')
  @ApiOperation({
    summary: 'LOOKUP SISANT',
    description: 'Busca cadastro SISANT por número de série ou código ANAC (case-insensitive).',
  })
  @ApiResponse({ status: 200, description: 'Ok' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @Auth()
  lookup(@Query() { serial }: LookupSisantDto) {
    return this.sisantService.lookupResponse(serial);
  }

  @Post('import')
  @HttpCode(200)
  @ApiOperation({
    summary: 'IMPORT SISANT',
    description:
      'Importa o cadastro SISANT do csv_url (se informado) ou da amostra local. ' +
      'UPSERT por código ANAC. Permitido ao papel "admin".',
  })
  @ApiResponse({ status: 200, description: 'Ok' })
  @ApiResponse({ status: 400, description: 'Bad request' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @Auth(ValidRoles.admin)
  import(@Body() dto: ImportSisantDto, @GetUser() user: JwtPayload) {
    return this.sisantService.import(user, dto.csv_url);
  }
}
