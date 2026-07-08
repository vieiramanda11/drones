import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../prisma/prisma.module';
import { SisantController } from './sisant.controller';
import { SisantService } from './sisant.service';

@Module({
  imports: [AuthModule, PrismaModule],
  controllers: [SisantController],
  providers: [SisantService],
  exports: [SisantService],
})
export class SisantModule {}
