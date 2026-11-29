import { Body, Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { LyricsSyncService } from './lyrics-sync.service.js';
import { isAppleMediaUrl, MusicService } from './music.service.js';

const searchQuery = z.object({ q: z.string().trim().min(1).max(100) });
const syncSchema = z.strictObject({
  previewUrl: z
    .string()
    .max(1_000)
    .refine(isAppleMediaUrl, 'previewUrl không hợp lệ'),
  lyricsId: z.number().int().positive(),
});
const lyricsQuery = z.object({
  title: z.string().trim().min(1).max(300),
  artist: z.string().trim().min(1).max(300),
  durationMs: z.coerce.number().int().positive().max(3_600_000).optional(),
});

@Controller('music')
export class MusicController {
  constructor(
    private readonly music: MusicService,
    private readonly sync: LyricsSyncService,
  ) {}

  /**
   * Where the preview sits in the song, found by listening to it: `{ offsetMs }`, null
   * when it couldn't tell. Takes a few seconds the first time for a song.
   */
  @Post('sync')
  @HttpCode(200)
  async syncLyrics(
    @Body({ schema: syncSchema }) body: z.infer<typeof syncSchema>,
  ) {
    const lines = await this.music.lyricsById(body.lyricsId);
    if (!lines) return { offsetMs: null };
    return {
      offsetMs: await this.sync.offsetFor(
        body.previewUrl,
        body.lyricsId,
        lines,
      ),
    };
  }

  @Get('top')
  top() {
    return this.music.top();
  }

  /** `{ id, lines }`, or null when there are no synced lyrics for the song. */
  @Get('lyrics')
  lyrics(@Query({ schema: lyricsQuery }) query: z.infer<typeof lyricsQuery>) {
    return this.music.lyrics(query.title, query.artist, query.durationMs);
  }

  @Get('search')
  search(@Query({ schema: searchQuery }) query: z.infer<typeof searchQuery>) {
    return this.music.search(query.q);
  }
}
