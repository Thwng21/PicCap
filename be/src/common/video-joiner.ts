import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { ImageStorage, sniffMedia } from './uploads.js';

const run = promisify(execFile);
const FFMPEG = process.env.FFMPEG_PATH ?? 'ffmpeg';
const FFPROBE = process.env.FFPROBE_PATH ?? 'ffprobe';
const TIMEOUT_MS = 180_000;

interface Probe {
  codec: string;
  width: number;
  height: number;
  /** Phone videos are stored sideways with a rotation to apply on playback. */
  rotation: number;
  audio: boolean;
  duration: number;
}

/** The size as it's shown (ffmpeg's filters see frames already rotated upright). */
const upright = (p: Probe) =>
  p.rotation % 180 === 90
    ? { width: p.height, height: p.width }
    : { width: p.width, height: p.height };

/**
 * Joins the pieces of one recording into a single MP4. The app records a new piece
 * each time the camera is flipped mid-video (a recorder can't switch cameras), and
 * friends should get one video. Pieces from the same phone usually share a format and
 * are joined without re-encoding; otherwise they are re-encoded to H.264.
 */
@Injectable()
export class VideoJoiner {
  private readonly logger = new Logger(VideoJoiner.name);

  constructor(private readonly storage: ImageStorage) {}

  async join(
    files: Express.Multer.File[],
    folder: string,
  ): Promise<{ url: string }> {
    for (const f of files) {
      if (sniffMedia(f.buffer)?.kind !== 'video')
        throw new BadRequestException('Các đoạn quay phải là video (MP4, MOV)');
    }
    const work = await mkdtemp(join(tmpdir(), 'piccap-join-'));
    try {
      const inputs: string[] = [];
      for (const [i, f] of files.entries()) {
        const path = join(work, `part-${i}.${sniffMedia(f.buffer)!.ext}`);
        await writeFile(path, f.buffer);
        inputs.push(path);
      }
      const list = join(work, 'list.txt');
      await writeFile(
        list,
        inputs.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join('\n'),
      );
      const out = join(work, 'joined.mp4');

      const probes = await Promise.all(inputs.map((p) => this.probe(p)));
      const first = probes[0];
      // Joining without re-encoding is only safe when every piece has the same format;
      // ffmpeg doesn't refuse otherwise, it writes a broken video.
      const sameFormat = probes.every(
        (p) =>
          p.codec === first.codec &&
          p.width === first.width &&
          p.height === first.height &&
          p.rotation === first.rotation &&
          p.audio === first.audio,
      );
      let joined = false;
      if (sameFormat) {
        // Apple players want HEVC tagged as hvc1.
        const tag = first.codec === 'hevc' ? ['-tag:v', 'hvc1'] : [];
        try {
          await this.ffmpeg([
            '-f',
            'concat',
            '-safe',
            '0',
            '-i',
            list,
            '-c',
            'copy',
            ...tag,
            '-movflags',
            '+faststart',
            out,
          ]);
          joined = true;
        } catch (error) {
          this.logger.warn(
            `joining without re-encoding failed: ${(error as Error).message}`,
          );
        }
      }
      if (!joined) await this.reencode(inputs, probes, out);

      return {
        url: await this.storage.store(await readFile(out), 'mp4', folder),
      };
    } finally {
      await rm(work, { recursive: true, force: true });
    }
  }

  private async ffmpeg(args: string[]) {
    try {
      await run(FFMPEG, ['-y', '-hide_banner', '-loglevel', 'error', ...args], {
        timeout: TIMEOUT_MS,
      });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT')
        throw new InternalServerErrorException(
          'Máy chủ chưa cài ffmpeg để ghép video',
        );
      throw error;
    }
  }

  /**
   * Every piece scaled to the first one's (upright) size and joined into H.264 + AAC.
   * Pieces without sound get silence, so the joined video has one continuous track.
   */
  private async reencode(inputs: string[], probes: Probe[], out: string) {
    const { width, height } = upright(probes[0]);
    const anyAudio = probes.some((p) => p.audio);
    const args: string[] = [];
    for (const input of inputs) args.push('-i', input);
    const filters: string[] = [];
    const parts: string[] = [];
    probes.forEach((p, i) => {
      filters.push(
        `[${i}:v]scale=${width}:${height}:force_original_aspect_ratio=decrease,` +
          `pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=30,format=yuv420p[v${i}]`,
      );
      if (anyAudio) {
        filters.push(
          p.audio
            ? `[${i}:a]aresample=44100,aformat=channel_layouts=stereo[a${i}]`
            : `anullsrc=r=44100:cl=stereo,atrim=duration=${p.duration}[a${i}]`,
        );
      }
      parts.push(anyAudio ? `[v${i}][a${i}]` : `[v${i}]`);
    });
    filters.push(
      `${parts.join('')}concat=n=${inputs.length}:v=1:a=${anyAudio ? 1 : 0}${anyAudio ? '[v][a]' : '[v]'}`,
    );
    await this.ffmpeg([
      ...args,
      '-filter_complex',
      filters.join(';'),
      '-map',
      '[v]',
      ...(anyAudio ? ['-map', '[a]', '-c:a', 'aac', '-b:a', '128k'] : []),
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-crf',
      '23',
      '-movflags',
      '+faststart',
      out,
    ]);
  }

  private async probe(path: string): Promise<Probe> {
    const { stdout } = await run(FFPROBE, [
      '-v',
      'error',
      '-show_streams',
      '-show_format',
      '-of',
      'json',
      path,
    ]);
    const data = JSON.parse(stdout) as {
      streams: {
        codec_type: string;
        codec_name: string;
        width?: number;
        height?: number;
        tags?: { rotate?: string };
        side_data_list?: { rotation?: number }[];
      }[];
      format: { duration?: string };
    };
    const video = data.streams.find((s) => s.codec_type === 'video');
    if (!video) throw new BadRequestException('Một đoạn quay không có hình');
    const rotation = Math.abs(
      Number(
        video.tags?.rotate ??
          video.side_data_list?.find((d) => d.rotation != null)?.rotation ??
          0,
      ),
    );
    return {
      codec: video.codec_name,
      width: video.width ?? 0,
      height: video.height ?? 0,
      rotation,
      audio: data.streams.some((s) => s.codec_type === 'audio'),
      duration: Number(data.format.duration ?? 0),
    };
  }
}
