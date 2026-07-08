import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../prisma/prisma.module';
import { FrzController } from './frz.controller';
import { FrzService } from './frz.service';

@Module({
  imports: [AuthModule, PrismaModule],
  controllers: [FrzController],
  providers: [FrzService],
})
export class FrzModule {}
