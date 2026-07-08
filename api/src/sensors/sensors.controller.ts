import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

import { Auth, GetUser } from '../auth/decorators';
import { JwtPayload } from '../auth/interfaces';
import { SensorsService } from './sensors.service';

@ApiBearerAuth()
@ApiTags('Sensors')
@Controller('sensors')
export class SensorsController {
  constructor(private readonly sensorsService: SensorsService) {}

  @Get()
  @ApiOperation({ summary: 'GET ALL SENSORS', description: 'Lista os sensores dos sites do tenant.' })
  @ApiResponse({ status: 200, description: 'Ok' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @Auth()
  findAll(@GetUser() user: JwtPayload) {
    return this.sensorsService.findAll(user.tenant_id);
  }
}
