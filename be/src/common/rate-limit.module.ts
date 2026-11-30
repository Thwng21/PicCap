import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';

/**
 * Requests per minute: per signed-in user, else per IP address. Imported after
 * AuthenticationModule (global guards run in module order), so `req.user` is set here.
 * Sign-in routes have much lower limits of their own (@Throttle), against password and
 * code guessing. Counts are in memory: one API process.
 */
@Module({
  imports: [
    ThrottlerModule.forRoot({
      throttlers: [
        { ttl: 60_000, limit: Number(process.env.THROTTLE_LIMIT ?? 300) },
      ],
      getTracker: (req: { user?: { id: string }; ip?: string }) =>
        req.user ? `user:${req.user.id}` : `ip:${req.ip}`,
    }),
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class RateLimitModule {}
