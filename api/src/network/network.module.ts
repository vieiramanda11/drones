import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../prisma/prisma.module';
import { NetworkController } from './network.controller';
import { NetworkService } from './network.service';

@Module({
  imports: [AuthModule, PrismaModule],
  controllers: [NetworkController],
  providers: [NetworkService],
})
export class NetworkModule {}
