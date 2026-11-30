import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import { CurrentUser } from '@nestjs/authentication';
import { z } from 'zod';
import { MomentsService } from './moments.service.js';
import {
  ImageStorage,
  MAX_AUDIO_BYTES,
  MAX_VIDEO_BYTES,
  MAX_VOICE_MS,
} from '../common/uploads.js';
import { waveformField } from '../common/waveform.js';
import { VideoJoiner } from '../common/video-joiner.js';
import { isAppleMediaUrl, MusicService } from '../music/music.service.js';
import { LyricsSyncService } from '../music/lyrics-sync.service.js';

const uuid = z.uuid();
/** Pieces of one video: one per camera flip, plus one. */
const MAX_SEGMENTS = 12;

/** A comma-separated list of ids (multipart text field). */
const idList = (max: number) =>
  z
    .string()
    .optional()
    .transform((s) =>
      s
        ? s
            .split(',')
            .map((x) => x.trim())
            .filter(Boolean)
        : [],
    )
    .pipe(z.array(z.uuid()).max(max));

/**
 * Multipart text fields: `recipientIds` and `groupIds` are comma-separated lists; both
 * empty means all friends.
 */
const createMomentSchema = z.object({
  caption: z.string().trim().max(80).optional(),
  /** JSON: the caption's kind, icon, animation and (for colours) palette. */
  captionStyle: z
    .string()
    .max(2_000)
    .optional()
    .transform((s, ctx) => {
      if (!s) return undefined;
      try {
        return JSON.parse(s) as unknown;
      } catch {
        ctx.addIssue({
          code: 'custom',
          message: 'captionStyle không phải JSON',
        });
        return z.NEVER;
      }
    })
    .pipe(
      z
        .object({
          kind: z.enum([
            'text',
            'date',
            'time',
            'location',
            'weather',
            'streak',
            'special',
            'colors',
          ]),
          icon: z.string().max(16).optional(),
          effect: z
            .enum(['none', 'rainbow', 'bounce', 'glow', 'wave', 'typewriter'])
            .optional(),
          colors: z
            .array(z.string().regex(/^#[0-9a-f]{6}$/i))
            .max(8)
            .optional(),
        })
        .optional(),
    ),
  recipientIds: idList(100),
  /** Groups to post into, together with `recipientIds`. */
  groupIds: idList(20),
  /** JSON: a song from /music to play over the moment. */
  music: z
    .string()
    .max(4_000)
    .optional()
    .transform((s, ctx) => {
      if (!s) return undefined;
      try {
        return JSON.parse(s) as unknown;
      } catch {
        ctx.addIssue({ code: 'custom', message: 'music không phải JSON' });
        return z.NEVER;
      }
    })
    .pipe(
      z
        .object({
          id: z.string().max(40),
          title: z.string().max(300),
          artist: z.string().max(300),
          // Only Apple's servers: a link from anywhere else could play anything.
          artworkUrl: z
            .string()
            .max(1_000)
            .refine(isAppleMediaUrl, 'artworkUrl không hợp lệ'),
          previewUrl: z
            .string()
            .max(1_000)
            .refine(isAppleMediaUrl, 'previewUrl không hợp lệ'),
        })
        .optional(),
    ),
  /** Older apps: one group. */
  groupId: z.uuid().optional(),
  /** Videos only. */
  durationMs: z.coerce.number().int().min(0).max(61_000).optional(),
  /** Videos only: JSON of the filter and stickers to draw over playback. */
  effects: z
    .string()
    .max(10_000)
    .optional()
    .transform((s, ctx) => {
      if (!s) return undefined;
      try {
        return JSON.parse(s) as unknown;
      } catch {
        ctx.addIssue({ code: 'custom', message: 'effects không phải JSON' });
        return z.NEVER;
      }
    })
    .pipe(
      z
        .object({
          filterId: z.string().max(40).optional(),
          stickers: z
            .array(
              z.object({
                id: z.string().max(40),
                x: z.number().min(-1).max(2),
                y: z.number().min(-1).max(2),
                scale: z.number().min(0.02).max(3),
                rotation: z.number().min(-100).max(100),
              }),
            )
            .max(30)
            .optional(),
        })
        .optional(),
    ),
});

/** A voice recording: the audio comes as the "audio" file, these as text fields. */
const voiceMomentSchema = z.object({
  caption: createMomentSchema.shape.caption,
  captionStyle: createMomentSchema.shape.captionStyle,
  recipientIds: createMomentSchema.shape.recipientIds,
  groupIds: createMomentSchema.shape.groupIds,
  groupId: z.uuid().optional(),
  durationMs: z.coerce.number().int().min(300).max(MAX_VOICE_MS),
  waveform: waveformField,
});

/** A moment with no photo: a song, its lyrics running in the frame. */
const lyricsMomentSchema = z.strictObject({
  music: z.strictObject({
    id: z.string().max(40),
    title: z.string().trim().min(1).max(300),
    artist: z.string().max(300),
    artworkUrl: z
      .string()
      .max(1_000)
      .refine(isAppleMediaUrl, 'artworkUrl không hợp lệ'),
    previewUrl: z
      .string()
      .max(1_000)
      .refine(isAppleMediaUrl, 'previewUrl không hợp lệ'),
  }),
  /** LRCLIB's id for the lyrics, from GET /music/lyrics. */
  lyricsId: z.number().int().positive().optional(),
  /** Where the preview sits in the song (set by tapping the line being sung). */
  lyricsOffsetMs: z.number().int().min(-600_000).max(3_600_000).optional(),
  recipientIds: z.array(z.uuid()).max(100).default([]),
  groupIds: z.array(z.uuid()).max(20).default([]),
  groupId: z.uuid().optional(),
});

/** The groups asked for: `groupIds`, plus `groupId` from older apps. */
const groupsOf = (body: { groupIds: string[]; groupId?: string }) =>
  body.groupId ? [body.groupId, ...body.groupIds] : body.groupIds;

const isoDate = z.iso.datetime({ offset: true }).transform((s) => new Date(s));

const isTimeZone = (tz: string) => {
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
};

const feedQuerySchema = z.object({
  authorId: z.uuid().optional(),
  groupId: z.uuid().optional(),
  before: isoDate.optional(),
  /** With `before`, one day of the calendar. */
  since: isoDate.optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

const calendarQuerySchema = z
  .object({
    authorId: z.uuid().optional(),
    groupId: z.uuid().optional(),
    since: isoDate,
    before: isoDate,
    timeZone: z.string().max(64).refine(isTimeZone, 'Múi giờ không hợp lệ'),
  })
  .refine((q) => q.before.getTime() - q.since.getTime() <= 400 * 86_400_000, {
    message: 'Tối đa khoảng 13 tháng mỗi lần',
  });

const reactSchema = z.strictObject({
  emoji: z.string().trim().min(1).max(16),
});

@Controller('moments')
export class MomentsController {
  constructor(
    private readonly moments: MomentsService,
    private readonly images: ImageStorage,
    private readonly videos: VideoJoiner,
    private readonly music: MusicService,
    private readonly lyricsSync: LyricsSyncService,
  ) {}

  /**
   * Posts a song instead of a photo: its cover is the picture, its name the caption,
   * and its lyrics (fetched here by id, not taken from the client) run in the frame.
   */
  @Post('lyrics')
  async createLyrics(
    @CurrentUser('id') meId: string,
    @Body({ schema: lyricsMomentSchema })
    body: z.infer<typeof lyricsMomentSchema>,
  ) {
    const found = body.lyricsId
      ? await this.music.lyricsById(body.lyricsId)
      : null;
    // Lined up with the preview: as the poster corrected it, else by listening to it
    // (usually already done while they looked at it). No match: no lyrics.
    const offset =
      found && body.lyricsId
        ? (body.lyricsOffsetMs ??
          (await this.lyricsSync.offsetFor(
            body.music.previewUrl,
            body.lyricsId,
            found,
          )))
        : null;
    const lyrics = offset !== null ? found : null;
    return this.moments.create(
      meId,
      { url: body.music.artworkUrl, kind: 'lyrics' },
      body.music.title.slice(0, 80),
      body.recipientIds,
      { kind: 'text', icon: '🎵' },
      groupsOf(body),
      {
        ...body.music,
        lyricsOffsetMs: lyrics && offset !== null ? offset : undefined,
      },
      lyrics,
    );
  }

  /** Posts a voice recording (up to a minute), played in the frame by whoever looks. */
  @Post('voice')
  @UseInterceptors(
    FileFieldsInterceptor([{ name: 'audio', maxCount: 1 }], {
      limits: { fileSize: MAX_AUDIO_BYTES },
    }),
  )
  async createVoice(
    @CurrentUser('id') meId: string,
    @UploadedFiles() files: { audio?: Express.Multer.File[] },
    @Body({ schema: voiceMomentSchema })
    body: z.infer<typeof voiceMomentSchema>,
  ) {
    const url = await this.images.saveAudio(files?.audio?.[0], 'moments');
    return this.moments.create(
      meId,
      {
        url,
        kind: 'voice',
        durationMs: body.durationMs,
        waveform: body.waveform,
      },
      body.caption,
      body.recipientIds,
      body.captionStyle,
      groupsOf(body),
    );
  }

  @Post()
  @UseInterceptors(
    FileFieldsInterceptor(
      [
        { name: 'image', maxCount: 1 },
        // A video recorded in pieces (the camera was flipped mid-recording).
        { name: 'segments', maxCount: MAX_SEGMENTS },
      ],
      { limits: { fileSize: MAX_VIDEO_BYTES } },
    ),
  )
  async create(
    @CurrentUser('id') meId: string,
    @UploadedFiles()
    files: { image?: Express.Multer.File[]; segments?: Express.Multer.File[] },
    @Body({ schema: createMomentSchema })
    body: z.infer<typeof createMomentSchema>,
  ) {
    const segments = files?.segments ?? [];
    const media =
      segments.length > 1
        ? {
            ...(await this.videos.join(segments, 'moments')),
            kind: 'video' as const,
          }
        : await this.images.saveMedia(
            segments[0] ?? files?.image?.[0],
            'moments',
            ['photo', 'video'],
          );
    return this.moments.create(
      meId,
      { ...media, durationMs: body.durationMs, effects: body.effects },
      body.caption,
      body.recipientIds,
      body.captionStyle,
      groupsOf(body),
      body.music,
    );
  }

  @Get()
  feed(
    @CurrentUser('id') meId: string,
    @Query({ schema: feedQuerySchema }) query: z.infer<typeof feedQuerySchema>,
  ) {
    return this.moments.feed(meId, query);
  }

  @Get('calendar')
  calendar(
    @CurrentUser('id') meId: string,
    @Query({ schema: calendarQuerySchema })
    query: z.infer<typeof calendarQuerySchema>,
  ) {
    return this.moments.calendar(meId, query);
  }

  @Post(':id/reactions')
  react(
    @CurrentUser('id') meId: string,
    @Param('id', { schema: uuid }) id: string,
    @Body({ schema: reactSchema }) body: z.infer<typeof reactSchema>,
  ) {
    return this.moments.react(meId, id, body.emoji);
  }

  /** I've looked at it (counted once; for its author's "Ai đã xem"). */
  @Post(':id/views')
  @HttpCode(204)
  view(
    @CurrentUser('id') meId: string,
    @Param('id', { schema: uuid }) id: string,
  ) {
    return this.moments.recordView(meId, id);
  }

  /** PicCap Up: who has seen my moment. */
  @Get(':id/viewers')
  viewers(
    @CurrentUser('id') meId: string,
    @Param('id', { schema: uuid }) id: string,
  ) {
    return this.moments.viewers(meId, id);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(
    @CurrentUser('id') meId: string,
    @Param('id', { schema: uuid }) id: string,
  ) {
    const removed = await this.moments.remove(meId, id);
    // Its photo or video goes too (a lyrics moment's cover is Apple's: left alone).
    await this.images.remove(removed.imageUrl);
  }
}
