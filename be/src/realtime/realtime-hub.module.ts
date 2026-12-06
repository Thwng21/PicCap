import { Module } from '@nestjs/common';
import { RealtimeService } from './realtime.service.js';

/**
 * Just the socket registry, so features can push events without importing the
 * gateway (which needs UsersModule, and UsersModule needs FriendsModule).
 */
@Module({
  providers: [RealtimeService],
  exports: [RealtimeService],
})
export class RealtimeHubModule {}
