import { Module } from '@nestjs/common';
import { MediaController } from './media.controller.js';
import { SupabaseStorage } from './supabase-storage.js';
import { ImageStorage } from './uploads.js';
import { VideoJoiner } from './video-joiner.js';

@Module({
  controllers: [MediaController],
  providers: [SupabaseStorage, ImageStorage, VideoJoiner],
  exports: [SupabaseStorage, ImageStorage, VideoJoiner],
})
export class UploadsModule {}
