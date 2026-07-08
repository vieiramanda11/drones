import { Body, Controller, Delete, Get, HttpCode, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

import { Auth, GetUser } from '../auth/decorators';
import { JwtPayload, ValidRoles } from '../auth/interfaces';
import { ImportFrzDto } from './dto/import-frz.dto';
import { FrzService } from './frz.service';

@ApiBearerAuth()
@ApiTags('FRZ')
@Controller('frz')
export class FrzController {
  constructor(private readonly frzService: FrzService) {}

  @Get()
  @ApiOperation({ summary: 'GET FRZ ZONES', description: 'Lista as FRZs embutidas (ICA 100-40).' })
  @ApiResponse({ status: 200, description: 'Ok' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @Auth()
  findAll() {
    return this.frzService.findAll();
  }

  @Post('import')
  @HttpCode(200)
  @ApiOperation({
    summary: 'IMPORT FRZ',
    description:
      'Importa FRZs de um FeatureCollection GeoJSON (features de Polygon). Permitido ao papel "admin".',
  })
  @ApiResponse({ status: 200, description: 'Ok' })
  @ApiResponse({ status: 400, description: 'Bad request' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @Auth(ValidRoles.admin)
  import(@Body() dto: ImportFrzDto, @GetUser() user: JwtPayload) {
    return this.frzService.importGeoJson(user, dto.geojson, dto.fonte);
  }

  @Delete(':id')
  @ApiOperation({
    summary: 'DELETE FRZ',
    description: 'Remove uma FRZ. Permitido ao papel "admin".',
  })
  @ApiResponse({ status: 200, description: 'Ok' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({ status: 404, description: 'Not found' })
  @Auth(ValidRoles.admin)
  remove(@Param('id') id: string, @GetUser() user: JwtPayload) {
    return this.frzService.remove(user, id);
  }
}
