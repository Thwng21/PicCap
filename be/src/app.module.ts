import { readFileSync } from 'node:fs';
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AuthenticationModule } from '@nestjs/authentication';
import { DrizzleModule } from '@nestjs/drizzle';
import { createObserveModule } from '@nestjs/observe';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { join } from 'node:path';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { AuthModule } from './auth/auth.module.js';
import { UsersModule } from './users/users.module.js';
import { FriendsModule } from './friends/friends.module.js';
import { MomentsModule } from './moments/moments.module.js';
import { MessagesModule } from './messages/messages.module.js';
import { RealtimeModule } from './realtime/realtime.module.js';
import { GroupsModule } from './groups/groups.module.js';
import { MusicModule } from './music/music.module.js';
import { AccountModule } from './account/account.module.js';
import { CallsModule } from './calls/calls.module.js';
import { MeetModule } from './meet/meet.module.js';
import { RateLimitModule } from './common/rate-limit.module.js';

export const { ObserveModule, ObserveInstrument } = createObserveModule();

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    // Distributed tracing, auto-correlated logs, request/job metrics, error
    // telemetry, alarms, and more — out of the box. Sign up at https://observe.nestjs.com,
    // then run `npx @nestjs/observe link` to write your key pair into .env.
    ObserveModule.forRoot({
      // Off until the project is linked (no placeholder keys sent anywhere).
      enabled: !!process.env.OBSERVE_APP_KEY,
      appKey: process.env.OBSERVE_APP_KEY ?? '',
      appSecret: process.env.OBSERVE_APP_SECRET ?? '',
      serviceId: 'be',
    }),
    DrizzleModule.forRootAsync({
      inject: [ConfigService],
      useFactory: async (config: ConfigService) => {
        const db = drizzle({
          connection: {
            connectionString: config.getOrThrow<string>('DATA_POSTGRESQL'),
            // With the database's CA certificate (Supabase: Project Settings → Database →
            // SSL), the server's identity is checked too; without it, encrypted only.
            ssl: config.get<string>('DATA_POSTGRESQL_CA')
              ? {
                  ca: readFileSync(
                    config.get<string>('DATA_POSTGRESQL_CA')!,
                    'utf8',
                  ),
                  rejectUnauthorized: true,
                }
              : { rejectUnauthorized: false },
            max: 10,
          },
        });
        // Brings the schema up to date before the first request.
        await migrate(db, { migrationsFolder: join(process.cwd(), 'drizzle') });
        return { db };
      },
    }),
    AuthenticationModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        // Mobile app: a long-lived access token, no refresh-token store yet.
        accessToken: {
          key: config.getOrThrow<string>('JWT_SECRET'),
          ttl: '30d',
        },
        refreshToken: false,
      }),
    }),
    // After authentication, so limits are per user (see RateLimitModule).
    RateLimitModule,
    AuthModule,
    UsersModule,
    FriendsModule,
    MomentsModule,
    MessagesModule,
    RealtimeModule,
    GroupsModule,
    MusicModule,
    AccountModule,
    CallsModule,
    MeetModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
