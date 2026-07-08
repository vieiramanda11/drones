import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

import { Auth } from '../auth/decorators';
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
}
