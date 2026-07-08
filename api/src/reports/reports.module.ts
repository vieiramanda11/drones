import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module';
import { IncidentsModule } from '../incidents/incidents.module';
import { PrismaModule } from '../prisma/prisma.module';
import { SisantModule } from '../sisant/sisant.module';
import { ReportsController } from './reports.controller';
import { ReportsService } from './reports.service';

@Module({
  imports: [AuthModule, PrismaModule, IncidentsModule, SisantModule],
  controllers: [ReportsController],
  providers: [ReportsService],
})
export class ReportsModule {}
