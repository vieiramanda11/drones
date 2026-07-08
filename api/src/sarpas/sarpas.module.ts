import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../prisma/prisma.module';
import { SarpasController } from './sarpas.controller';
import { SarpasService } from './sarpas.service';

@Module({
  imports: [AuthModule, PrismaModule],
  controllers: [SarpasController],
  providers: [SarpasService],
})
export class SarpasModule {}
