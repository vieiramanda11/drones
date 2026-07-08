import { Controller, Get, Param } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

import { PublicService } from './public.service';

@ApiTags('Public')
@Controller('public')
export class PublicController {
  constructor(private readonly publicService: PublicService) {}

  @Get('share/:token')
  @ApiOperation({
    summary: 'GET SHARED INCIDENT',
    description: 'Public endpoint. Link compartilhável do incidente (token com expiração), sem login.',
  })
  @ApiResponse({ status: 200, description: 'Ok' })
  @ApiResponse({ status: 404, description: 'Not found' })
  share(@Param('token') token: string) {
    return this.publicService.share(token);
  }
}
