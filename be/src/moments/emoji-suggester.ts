import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { z } from 'zod';
import { ImageStorage } from '../common/uploads.js';

/** How many reactions the bar under a moment offers. */
export const SUGGESTED_COUNT = 6;
/** The API takes images up to 5 MB; our photos are ~1080 px JPEGs, well under. */
const MAX_BYTES = 4.5 * 1024 * 1024;

const MEDIA_TYPES = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
} as const;

const Suggestion = z.object({
  /** Reactions a friend would tap on this photo, best first. */
  emojis: z.array(z.string()),
});

const SYSTEM = `You pick emoji reactions for photos that friends share with each other in a Locket-style app (Vietnamese users).
Look at the photo and return ${SUGGESTED_COUNT} different single emojis a close friend would most likely tap to react to it, best first.
Mix the subject (food → 😋🍜, beach → 🏖️🌊, pet → 🐶🥰, party → 🥳🎉) with feelings about it (😍, 😂, 🔥, 🥺). Use only standard Unicode emoji, one per item, no text.`;

const isEmoji = (s: string) =>
  /^\p{Extended_Pictographic}/u.test(s) && [...s].length <= 8;

/**
 * Asks Claude which reactions fit a photo. Off (returns null) until ANTHROPIC_API_KEY
 * is set; the app then falls back to suggestions from the caption and the time of day.
 */
@Injectable()
export class EmojiSuggester {
  private readonly logger = new Logger(EmojiSuggester.name);
  private readonly client: Anthropic | null;
  private readonly model: string;

  constructor(
    config: ConfigService,
    private readonly storage: ImageStorage,
  ) {
    const apiKey = config.get<string>('ANTHROPIC_API_KEY');
    this.client = apiKey
      ? new Anthropic({ apiKey, maxRetries: 2, timeout: 30_000 })
      : null;
    // Haiku: quick and cheap enough to run on every photo. Override with EMOJI_MODEL.
    this.model = config.get<string>('EMOJI_MODEL') ?? 'claude-haiku-5-5';
  }

  /** `url` is the stored address, e.g. /media/image-video/moments/photos/<id>.jpg. Never throws. */
  async suggest(url: string, caption: string | null): Promise<string[] | null> {
    if (!this.client) return null;
    const ext = url.split('.').pop() as keyof typeof MEDIA_TYPES;
    const mediaType = MEDIA_TYPES[ext];
    // HEIC isn't an image type the API reads; those get the app's fallback.
    if (!mediaType || !/^\/(uploads|media)\//.test(url)) return null;
    try {
      const bytes = await this.storage.read(url);
      if (bytes.length > MAX_BYTES) return null;

      const response = await this.client.messages.parse({
        model: this.model,
        max_tokens: 1024,
        // A small classification: no reasoning needed.
        thinking: { type: 'disabled' },
        output_config: { effort: 'low', format: zodOutputFormat(Suggestion) },
        system: SYSTEM,
        messages: [
          {
            role: 'user',
            content: [
              {
                type: 'image',
                source: {
                  type: 'base64',
                  media_type: mediaType,
                  data: bytes.toString('base64'),
                },
              },
              {
                type: 'text',
                text: caption
                  ? `The sender's caption: "${caption.slice(0, 80)}"`
                  : 'No caption.',
              },
            ],
          },
        ],
      });
      if (response.stop_reason === 'refusal') return null;
      const emojis = [
        ...new Set(
          (response.parsed_output?.emojis ?? [])
            .map((e) => e.trim())
            .filter(isEmoji),
        ),
      ].slice(0, SUGGESTED_COUNT);
      return emojis.length >= 3 ? emojis : null;
    } catch (error) {
      if (error instanceof Anthropic.AuthenticationError)
        this.logger.warn(
          'ANTHROPIC_API_KEY was refused: emoji suggestions are off',
        );
      else if (error instanceof Anthropic.RateLimitError)
        this.logger.warn(
          'rate limited: skipped emoji suggestions for one photo',
        );
      else if (error instanceof Anthropic.APIError)
        this.logger.warn(
          `emoji suggestions failed: ${error.status} ${error.message}`,
        );
      else
        this.logger.warn(
          `emoji suggestions failed: ${(error as Error).message}`,
        );
      return null;
    }
  }
}
