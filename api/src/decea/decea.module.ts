import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../prisma/prisma.module';
import { RedisModule } from '../redis/redis.module';
import { DeceaController } from './decea.controller';
import { DeceaService } from './decea.service';

@Module({
  imports: [AuthModule, PrismaModule, RedisModule],
  controllers: [DeceaController],
  providers: [DeceaService],
  exports: [DeceaService],
})
export class DeceaModule {}
