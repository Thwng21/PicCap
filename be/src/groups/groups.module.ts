import { Module } from '@nestjs/common';
import { FriendsModule } from '../friends/friends.module.js';
import { RealtimeModule } from '../realtime/realtime.module.js';
import { UploadsModule } from '../common/uploads.module.js';
import { GroupsController } from './groups.controller.js';
import { GroupsService } from './groups.service.js';

@Module({
  imports: [FriendsModule, RealtimeModule, UploadsModule],
  controllers: [GroupsController],
  providers: [GroupsService],
  exports: [GroupsService],
})
export class GroupsModule {}
