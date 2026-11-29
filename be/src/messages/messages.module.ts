import { Module } from '@nestjs/common';
import { FriendsModule } from '../friends/friends.module.js';
import { GroupsModule } from '../groups/groups.module.js';
import { MomentsModule } from '../moments/moments.module.js';
import { RealtimeModule } from '../realtime/realtime.module.js';
import { UploadsModule } from '../common/uploads.module.js';
import { MessagesController } from './messages.controller.js';
import { MessagesService } from './messages.service.js';

@Module({
  imports: [
    FriendsModule,
    GroupsModule,
    MomentsModule,
    RealtimeModule,
    UploadsModule,
  ],
  controllers: [MessagesController],
  providers: [MessagesService],
})
export class MessagesModule {}
