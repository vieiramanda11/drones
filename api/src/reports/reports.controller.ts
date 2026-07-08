import * as fs from 'node:fs';

import { Controller, Get, HttpCode, Param, Post, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';

import { Auth, GetUser } from '../auth/decorators';
import { JwtPayload, ValidRoles } from '../auth/interfaces';
import { ReportsService } from './reports.service';

@ApiBearerAuth()
@ApiTags('Reports')
@Controller()
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Post('incidents/:id/report')
  @HttpCode(200)
  @ApiOperation({
    summary: 'GENERATE INCIDENT REPORT',
    description:
      'Gera o laudo-evidência em PDF (com SHA-256, cadeia de custódia). Permitido aos papéis "admin" e "operador".',
  })
  @ApiResponse({ status: 200, description: 'Ok' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({ status: 404, description: 'Not found' })
  @Auth(ValidRoles.admin, ValidRoles.operador)
  generate(@Param('id') id: string, @GetUser() user: JwtPayload) {
    return this.reportsService.generate(user, id);
  }

  @Get('reports/:id/pdf')
  @ApiOperation({ summary: 'DOWNLOAD REPORT PDF', description: 'Baixa o PDF do laudo (header X-SHA256 com o hash).' })
  @ApiResponse({ status: 200, description: 'Ok' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 404, description: 'Not found' })
  @Auth()
  async download(@Param('id') id: string, @GetUser() user: JwtPayload, @Res() res: Response) {
    const report = await this.reportsService.findForDownload(user, id);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="laudo-${id}.pdf"`);
    res.setHeader('X-SHA256', report.sha256);
    fs.createReadStream(report.pdf_path).pipe(res);
  }
}
