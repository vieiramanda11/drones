import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

@ApiTags('Health')
@Controller('health')
export class AppController {
  @Get()
  @ApiOperation({ summary: 'HEALTH CHECK', description: 'Public endpoint for liveness checks.' })
  @ApiResponse({ status: 200, description: 'Ok' })
  health() {
    return { ok: true };
  }
}
