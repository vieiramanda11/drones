import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

import { Auth, GetUser } from '../auth/decorators';
import { JwtPayload } from '../auth/interfaces';
import { SummaryQueryDto } from './dto/summary-query.dto';
import { AnalyticsService } from './analytics.service';

@ApiBearerAuth()
@ApiTags('Analytics')
@Controller('analytics')
export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  @Get('summary')
  @ApiOperation({
    summary: 'GET ANALYTICS SUMMARY',
    description: 'Resumo analítico do tenant: voos/dia, horas de pico, zonas violadas, reincidentes, altitude e método.',
  })
  @ApiResponse({ status: 200, description: 'Ok' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @Auth()
  summary(@Query() query: SummaryQueryDto, @GetUser() user: JwtPayload) {
    return this.analyticsService.summary(user, query);
  }
}
