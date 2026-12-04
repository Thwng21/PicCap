import { Module } from '@nestjs/common';
import { CallsModule } from '../calls/calls.module.js';
import { UploadsModule } from '../common/uploads.module.js';
import { FriendsModule } from '../friends/friends.module.js';
import { RealtimeModule } from '../realtime/realtime.module.js';
import { UsersModule } from '../users/users.module.js';
import { MeetController } from './meet.controller.js';
import { MeetProfileService } from './meet-profile.service.js';
import { MeetService } from './meet.service.js';

/** "Gặp gỡ": random video chats with strangers nearby, or with friends. */
@Module({
  imports: [
    CallsModule,
    FriendsModule,
    RealtimeModule,
    UploadsModule,
    UsersModule,
  ],
  controllers: [MeetController],
  providers: [MeetService, MeetProfileService],
})
export class MeetModule {}
