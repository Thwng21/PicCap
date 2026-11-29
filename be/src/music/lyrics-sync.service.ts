import { execFile } from 'node:child_process';
import { join } from 'node:path';
import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { LyricLine } from '../db/schema.js';
import { alignPreview, type HeardSegment } from './lyrics-align.js';
import { isAppleMediaUrl } from './music.service.js';

const SAMPLE_RATE = 16_000;
const FFMPEG = process.env.FFMPEG_PATH ?? 'ffmpeg';
const MAX_CACHED = 500;

type Transcriber = (
  audio: Float32Array,
  options: Record<string, unknown>,
) => Promise<{
  chunks?: { timestamp: [number, number | null]; text: string }[];
}>;

/**
 * Lines lyrics up with a 30-second Apple preview by itself: Apple doesn't say where in
 * the song the preview comes from, so this listens to it (Whisper, run on this server,
 * no outside service) and finds where the words it hears are in the lyrics.
 *
 * One preview at a time (it's heavy on the CPU), each answer kept, so the same song
 * is only ever listened to once. Off with LYRICS_SYNC=off.
 */
@Injectable()
export class LyricsSyncService implements OnApplicationBootstrap {
  private readonly logger = new Logger(LyricsSyncService.name);
  private readonly enabled: boolean;
  private readonly model: string;
  private transcriber: Promise<Transcriber> | null = null;
  /** Answers and work in progress, by preview + lyrics. */
  private readonly results = new Map<string, Promise<number | null>>();
  /** Runs one job after another. */
  private queue: Promise<unknown> = Promise.resolve();

  constructor(config: ConfigService) {
    this.enabled = config.get<string>('LYRICS_SYNC') !== 'off';
    // whisper-small: hears Vietnamese singing well enough, in a few seconds on a CPU.
    this.model =
      config.get<string>('LYRICS_SYNC_MODEL') ?? 'onnx-community/whisper-small';
  }

  /** Loads the model in the background, so the first song doesn't wait for it. */
  onApplicationBootstrap() {
    if (this.enabled) void this.load().catch(() => {});
  }

  private load() {
    this.transcriber ??= (async () => {
      const started = Date.now();
      const { pipeline, env } = await import('@huggingface/transformers');
      // Downloaded once (a few hundred MB), then read from disk.
      env.cacheDir = join(process.cwd(), '.models');
      const asr = (await pipeline('automatic-speech-recognition', this.model, {
        dtype: 'q8',
      })) as unknown as Transcriber;
      this.logger.log(
        `speech model ${this.model} ready in ${Date.now() - started} ms`,
      );
      return asr;
    })().catch((error) => {
      this.transcriber = null;
      this.logger.warn(
        `speech model failed to load: ${(error as Error).message}`,
      );
      throw error;
    });
    return this.transcriber;
  }

  /**
   * Where `previewUrl` starts in the song whose lyrics are `lines`, in ms, or null when
   * it can't tell. `key` names the lyrics (their LRCLIB id).
   */
  offsetFor(previewUrl: string, key: string | number, lines: LyricLine[]) {
    if (!this.enabled || !isAppleMediaUrl(previewUrl))
      return Promise.resolve(null);
    const id = `${previewUrl}|${key}`;
    let result = this.results.get(id);
    if (!result) {
      const job = this.queue.then(() => this.align(previewUrl, lines));
      this.queue = job.catch(() => {});
      result = job.catch((error) => {
        this.logger.warn(`lyrics sync failed: ${(error as Error).message}`);
        // Not kept: a later try may work.
        this.results.delete(id);
        return null;
      });
      if (this.results.size >= MAX_CACHED)
        this.results.delete(this.results.keys().next().value!);
      this.results.set(id, result);
    }
    return result;
  }

  private async align(previewUrl: string, lines: LyricLine[]) {
    const started = Date.now();
    const res = await fetch(previewUrl, {
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) throw new Error(`preview: HTTP ${res.status}`);
    const audio = await decode(Buffer.from(await res.arrayBuffer()));
    const asr = await this.load();
    // Listen in the lyrics' language first (Whisper guessing it from singing is often
    // wrong); if that matches nothing, let it guess.
    const languages = [lyricsLanguage(lines), undefined].filter(
      (l, i, all) => all.indexOf(l) === i,
    );
    let found: ReturnType<typeof alignPreview> = null;
    for (const language of languages) {
      const out = await asr(audio, {
        task: 'transcribe',
        return_timestamps: true,
        chunk_length_s: 30,
        ...(language ? { language } : {}),
      });
      const heard: HeardSegment[] = (out.chunks ?? []).map((c) => ({
        startMs: c.timestamp[0] * 1000,
        endMs: (c.timestamp[1] ?? audio.length / SAMPLE_RATE) * 1000,
        text: c.text,
      }));
      found = alignPreview(heard, lines);
      if (found) break;
    }
    this.logger.log(
      `lyrics sync ${found ? `at ${(found.offsetMs / 1000).toFixed(2)} s (score ${found.score.toFixed(2)})` : 'found no match'} in ${Date.now() - started} ms`,
    );
    return found ? Math.round(found.offsetMs) : null;
  }
}

/** Vietnamese when a good share of the lines are (they carry its accented letters). */
function lyricsLanguage(lines: LyricLine[]) {
  const vietnamese = lines.filter((l) =>
    /[ăâđêôơưàảãáạằẳẵắặầẩẫấậèẻẽéẹềểễếệìỉĩíịòỏõóọồổỗốộờởỡớợùủũúụừửữứựỳỷỹýỵ]/i.test(
      l.text,
    ),
  ).length;
  return vietnamese / lines.length >= 0.3 ? 'vietnamese' : undefined;
}

/** Any audio file → mono 16 kHz samples, what Whisper listens to. */
function decode(file: Buffer): Promise<Float32Array> {
  return new Promise((resolve, reject) => {
    const child = execFile(
      FFMPEG,
      [
        '-hide_banner',
        '-loglevel',
        'error',
        '-i',
        'pipe:0',
        '-ac',
        '1',
        '-ar',
        String(SAMPLE_RATE),
        '-f',
        'f32le',
        'pipe:1',
      ],
      { encoding: 'buffer', maxBuffer: 64 * 1024 * 1024, timeout: 20_000 },
      (error, stdout) => {
        if (error) return reject(new Error(`ffmpeg: ${error.message}`));
        const pcm = stdout as Buffer;
        // A copy, aligned for Float32Array.
        const samples = new Float32Array(pcm.byteLength / 4);
        Buffer.from(samples.buffer).set(pcm.subarray(0, samples.length * 4));
        resolve(samples);
      },
    );
    child.stdin?.end(file);
  });
}
