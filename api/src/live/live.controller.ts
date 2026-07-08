import { Controller, Get, Param } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

import { Auth, GetUser } from '../auth/decorators';
import { JwtPayload } from '../auth/interfaces';
import { LiveService } from './live.service';

@ApiBearerAuth()
@ApiTags('Live')
@Controller('live')
export class LiveController {
  constructor(private readonly liveService: LiveService) {}

  @Get(':siteId')
  @ApiOperation({
    summary: 'GET LIVE TRACKS',
    description: 'Snapshot das trilhas ao vivo do site (hash Redis live:tracks:{siteId}).',
  })
  @ApiResponse({ status: 200, description: 'Ok' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @Auth()
  snapshot(@Param('siteId') siteId: string, @GetUser() user: JwtPayload) {
    return this.liveService.snapshot(user.tenant_id, siteId);
  }
}
