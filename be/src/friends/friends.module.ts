import { Module } from '@nestjs/common';
import { RealtimeHubModule } from '../realtime/realtime-hub.module.js';
import { FriendsController } from './friends.controller.js';
import { FriendsService } from './friends.service.js';

@Module({
  imports: [RealtimeHubModule],
  controllers: [FriendsController],
  providers: [FriendsService],
  exports: [FriendsService],
})
export class FriendsModule {}
