import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../prisma/prisma.module';
import { SensorsController } from './sensors.controller';
import { SensorsService } from './sensors.service';

@Module({
  imports: [AuthModule, PrismaModule],
  controllers: [SensorsController],
  providers: [SensorsService],
})
export class SensorsModule {}
