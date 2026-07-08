import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import { AppController } from './app.controller';
import { PrismaModule } from './prisma/prisma.module';
import { RedisModule } from './redis/redis.module';
import { AuditModule } from './audit/audit.module';
import { AuthModule } from './auth/auth.module';
import { MeModule } from './me/me.module';
import { SitesModule } from './sites/sites.module';
import { SensorsModule } from './sensors/sensors.module';
import { GeofencesModule } from './geofences/geofences.module';
import { WatchlistModule } from './watchlist/watchlist.module';
import { UsersModule } from './users/users.module';
import { FrzModule } from './frz/frz.module';
import { LiveModule } from './live/live.module';
import { IncidentsModule } from './incidents/incidents.module';
import { ReportsModule } from './reports/reports.module';
import { PublicModule } from './public/public.module';
import { AnalyticsModule } from './analytics/analytics.module';
import { WebhooksModule } from './webhooks/webhooks.module';
import { SarpasModule } from './sarpas/sarpas.module';
import { NetworkModule } from './network/network.module';
import { FlagsModule } from './flags/flags.module';
import { SisantModule } from './sisant/sisant.module';
import { DeceaModule } from './decea/decea.module';
import { NotificationsModule } from './notifications/notifications.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    RedisModule,
    AuditModule,
    AuthModule,
    MeModule,
    SitesModule,
    SensorsModule,
    GeofencesModule,
    WatchlistModule,
    UsersModule,
    FrzModule,
    LiveModule,
    IncidentsModule,
    ReportsModule,
    PublicModule,
    AnalyticsModule,
    WebhooksModule,
    SarpasModule,
    NetworkModule,
    FlagsModule,
    SisantModule,
    DeceaModule,
    NotificationsModule,
  ],
  controllers: [AppController],
})
export class AppModule {}
