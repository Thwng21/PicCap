import { Module } from '@nestjs/common';
import { MusicController } from './music.controller.js';
import { MusicService } from './music.service.js';
import { LyricsSyncService } from './lyrics-sync.service.js';

@Module({
  controllers: [MusicController],
  providers: [MusicService, LyricsSyncService],
  exports: [MusicService, LyricsSyncService],
})
export class MusicModule {}
