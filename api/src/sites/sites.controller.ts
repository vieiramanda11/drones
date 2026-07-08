import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

import { Auth, GetUser } from '../auth/decorators';
import { JwtPayload } from '../auth/interfaces';
import { SitesService } from './sites.service';

@ApiBearerAuth()
@ApiTags('Sites')
@Controller('sites')
export class SitesController {
  constructor(private readonly sitesService: SitesService) {}

  @Get()
  @ApiOperation({ summary: 'GET ALL SITES', description: 'Lista os sites do tenant.' })
  @ApiResponse({ status: 200, description: 'Ok' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @Auth()
  findAll(@GetUser() user: JwtPayload) {
    return this.sitesService.findAll(user.tenant_id);
  }
}
