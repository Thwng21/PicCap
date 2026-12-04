import { Module } from '@nestjs/common';
import { FriendsModule } from '../friends/friends.module.js';
import { GroupsModule } from '../groups/groups.module.js';
import { RealtimeModule } from '../realtime/realtime.module.js';
import { UsersModule } from '../users/users.module.js';
import { CallsController } from './calls.controller.js';
import { CallsService } from './calls.service.js';

/** Video calls: ringing, and passing WebRTC signalling between phones. */
@Module({
  imports: [FriendsModule, GroupsModule, RealtimeModule, UsersModule],
  controllers: [CallsController],
  providers: [CallsService],
  exports: [CallsService],
})
export class CallsModule {}
