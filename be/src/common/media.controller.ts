import {
  Controller,
  Get,
  Logger,
  NotFoundException,
  Param,
  Res,
} from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import { SkipThrottle } from '@nestjs/throttler';
import type { Response } from 'express';
import { isBucket, SupabaseStorage } from './supabase-storage.js';

/**
 * `/media/<bucket>/<path>`: what the app loads photos, videos and avatars from. The
 * buckets are private; this answers with a redirect to a signed link that works for an
 * hour. The address itself needs no sign-in: file names are random UUIDs nobody can guess.
 */
@Public()
// A feed loads many pictures at once; signed links are reused for a while (REUSE_MS).
@SkipThrottle()
@Controller('media')
export class MediaController {
  private readonly logger = new Logger(MediaController.name);

  constructor(private readonly storage: SupabaseStorage) {}

  @Get(':bucket/*path')
  async open(
    @Param('bucket') bucket: string,
    @Param('path') path: string | string[],
    @Res() res: Response,
  ) {
    const file = Array.isArray(path) ? path.join('/') : path;
    if (
      !this.storage.enabled ||
      !isBucket(bucket) ||
      !file ||
      file.includes('..')
    )
      throw new NotFoundException();
    try {
      const url = await this.storage.signedUrl(bucket, file);
      // Clients may keep following this redirect for a while, not past the link's life.
      res.setHeader('Cache-Control', 'private, max-age=1800');
      res.redirect(302, url);
    } catch (error) {
      this.logger.warn((error as Error).message);
      throw new NotFoundException();
    }
  }
}
