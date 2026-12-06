import { Module } from '@nestjs/common';
import { UsersModule } from '../users/users.module.js';
import { RealtimeGateway } from './realtime.gateway.js';
import { RealtimeHubModule } from './realtime-hub.module.js';

@Module({
  imports: [UsersModule, RealtimeHubModule],
  providers: [RealtimeGateway],
  exports: [RealtimeHubModule],
})
export class RealtimeModule {}
