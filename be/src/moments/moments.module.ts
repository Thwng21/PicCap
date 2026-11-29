import { Module } from '@nestjs/common';
import { FriendsModule } from '../friends/friends.module.js';
import { UploadsModule } from '../common/uploads.module.js';
import { RealtimeModule } from '../realtime/realtime.module.js';
import { GroupsModule } from '../groups/groups.module.js';
import { MusicModule } from '../music/music.module.js';
import { MomentsController } from './moments.controller.js';
import { MomentsService } from './moments.service.js';
import { EmojiSuggester } from './emoji-suggester.js';

@Module({
  imports: [
    FriendsModule,
    UploadsModule,
    RealtimeModule,
    GroupsModule,
    MusicModule,
  ],
  controllers: [MomentsController],
  providers: [MomentsService, EmojiSuggester],
  exports: [MomentsService],
})
export class MomentsModule {}
