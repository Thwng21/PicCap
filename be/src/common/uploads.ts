import {
  BadRequestException,
  Injectable,
  Logger,
  PayloadTooLargeException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import {
  BUCKETS,
  isBucket,
  SupabaseStorage,
  type Bucket,
} from './supabase-storage.js';

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
/** A minute of voice is about 1 MB as AAC; room for other phones' formats. */
export const MAX_AUDIO_BYTES = 8 * 1024 * 1024;
/** Voice recordings: a minute, and a little slack for the recorder stopping late. */
export const MAX_VOICE_MS = 61_000;
/** A minute of 720p video from a phone is roughly 40–90 MB. */
export const MAX_VIDEO_BYTES = 150 * 1024 * 1024;

export type MediaKind = 'photo' | 'video';

const HEIF_BRANDS = /^(heic|heix|hevc|hevx|mif1|msf1)$/;

/**
 * The media type from the file's first bytes. Mobile clients don't always send
 * a reliable Content-Type (some send application/octet-stream), so it isn't trusted.
 */
export function sniffMedia(
  buf: Buffer,
): { kind: MediaKind; ext: string } | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff)
    return { kind: 'photo', ext: 'jpg' };
  if (
    buf.length >= 8 &&
    buf
      .subarray(0, 8)
      .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  )
    return { kind: 'photo', ext: 'png' };
  if (
    buf.length >= 12 &&
    buf.toString('ascii', 0, 4) === 'RIFF' &&
    buf.toString('ascii', 8, 12) === 'WEBP'
  )
    return { kind: 'photo', ext: 'webp' };
  // ISO base media files (HEIC photos, MP4 / MOV videos) start with an `ftyp` box.
  if (buf.length >= 12 && buf.toString('ascii', 4, 8) === 'ftyp') {
    const brand = buf.toString('ascii', 8, 12);
    if (HEIF_BRANDS.test(brand)) return { kind: 'photo', ext: 'heic' };
    return { kind: 'video', ext: brand === 'qt  ' ? 'mov' : 'mp4' };
  }
  return null;
}

const VIDEO_EXTS = new Set(['mp4', 'mov']);
const AUDIO_EXTS = new Set(['m4a', 'webm', 'ogg', 'mp3', 'wav']);

/**
 * A voice recording's format from its first bytes: AAC in an MP4 box (iPhone, Android),
 * WebM / Ogg (browsers), MP3 or WAV.
 */
export function sniffAudio(buf: Buffer): string | null {
  if (buf.length >= 12 && buf.toString('ascii', 4, 8) === 'ftyp') return 'm4a';
  if (
    buf.length >= 4 &&
    buf.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]))
  )
    return 'webm';
  if (buf.length >= 4 && buf.toString('ascii', 0, 4) === 'OggS') return 'ogg';
  if (
    buf.length >= 12 &&
    buf.toString('ascii', 0, 4) === 'RIFF' &&
    buf.toString('ascii', 8, 12) === 'WAVE'
  )
    return 'wav';
  if (
    buf.length >= 3 &&
    (buf.toString('ascii', 0, 3) === 'ID3' ||
      (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0))
  )
    return 'mp3';
  return null;
}

const CONTENT_TYPES: Record<string, string> = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  heic: 'image/heic',
  mp4: 'video/mp4',
  mov: 'video/quicktime',
  m4a: 'audio/mp4',
  webm: 'audio/webm',
  ogg: 'audio/ogg',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
};

/**
 * Stores photos and videos in Supabase Storage: avatars in the `avatar` bucket,
 * moments in `image-video`. Both are private: what's saved is a `/media/<bucket>/<path>`
 * address that the API answers with a short-lived signed link (MediaController).
 * Nothing is kept on this server's disk.
 */
@Injectable()
export class ImageStorage {
  private readonly logger = new Logger(ImageStorage.name);

  constructor(private readonly supabase: SupabaseStorage) {}

  /** Saves a photo or a video; `allow` limits which kinds are accepted. */
  async saveMedia(
    file: Express.Multer.File | undefined,
    folder: string,
    allow: MediaKind[] = ['photo'],
  ): Promise<{ url: string; kind: MediaKind }> {
    if (!file) throw new BadRequestException('Thiếu file (field "image")');
    const media = sniffMedia(file.buffer);
    if (!media || !allow.includes(media.kind)) {
      throw new BadRequestException(
        allow.includes('video')
          ? 'Chỉ nhận ảnh (JPEG, PNG, WEBP, HEIC) hoặc video (MP4, MOV)'
          : 'Chỉ nhận ảnh JPEG, PNG, WEBP hoặc HEIC',
      );
    }
    if (media.kind === 'photo' && file.size > MAX_IMAGE_BYTES)
      throw new PayloadTooLargeException('Ảnh tối đa 10 MB');
    return {
      url: await this.store(file.buffer, media.ext, folder),
      kind: media.kind,
    };
  }

  /** Saves a voice recording (moments/voices/… or messages/voices/…). */
  async saveAudio(
    file: Express.Multer.File | undefined,
    folder: 'moments' | 'messages',
  ): Promise<string> {
    if (!file)
      throw new BadRequestException('Thiếu file ghi âm (field "audio")');
    const ext = sniffAudio(file.buffer);
    if (!ext)
      throw new BadRequestException(
        'Chỉ nhận ghi âm M4A, WEBM, OGG, MP3 hoặc WAV',
      );
    if (file.size > MAX_AUDIO_BYTES)
      throw new PayloadTooLargeException('Ghi âm quá lớn');
    return this.store(file.buffer, ext, folder);
  }

  async save(
    file: Express.Multer.File | undefined,
    folder: string,
  ): Promise<string> {
    return (await this.saveMedia(file, folder, ['photo'])).url;
  }

  /** Stores the bytes under a new random name; returns the address to keep. */
  async store(bytes: Buffer, ext: string, folder: string): Promise<string> {
    // Split by kind: moments/photos/…, moments/videos/…, moments/voices/…, and
    // voice messages in messages/voices/….
    const sub = AUDIO_EXTS.has(ext)
      ? '/voices'
      : folder === 'moments'
        ? `/${VIDEO_EXTS.has(ext) ? 'videos' : 'photos'}`
        : '';
    const name = `${folder}${sub}/${randomUUID()}.${ext}`;
    const bucket = folder === 'avatars' ? BUCKETS.avatars : BUCKETS.media;
    try {
      await this.supabase.upload(
        bucket,
        name,
        bytes,
        CONTENT_TYPES[ext] ?? 'application/octet-stream',
      );
    } catch (error) {
      this.logger.error((error as Error).message);
      // Supabase's free plan refuses files over 50 MB.
      if (/413|too large|maximum allowed size/i.test((error as Error).message))
        throw new PayloadTooLargeException(
          'File quá lớn so với giới hạn của kho lưu trữ',
        );
      throw new ServiceUnavailableException('Không lưu được file, hãy thử lại');
    }
    return `/media/${bucket}/${name}`;
  }

  /** The file behind an address we stored (to look at a photo on the server). */
  async read(url: string): Promise<Buffer> {
    const stored = parseMediaUrl(url);
    if (stored) {
      const res = await fetch(
        await this.supabase.signedUrl(stored.bucket, stored.path),
      );
      if (!res.ok) throw new Error(`read ${url}: HTTP ${res.status}`);
      return Buffer.from(await res.arrayBuffer());
    }
    throw new Error(`not a stored file: ${url}`);
  }

  /** Deletes a stored file (best effort). */
  async remove(url: string | null | undefined) {
    if (!url) return;
    const stored = parseMediaUrl(url);
    if (stored) return this.supabase.remove(stored.bucket, [stored.path]);
  }
}

/** "/media/image-video/moments/x.jpg" → its bucket and path, or null. */
export function parseMediaUrl(
  url: string,
): { bucket: Bucket; path: string } | null {
  const m = url.match(/^\/media\/([^/]+)\/(.+)$/);
  if (!m || !isBucket(m[1]) || m[2].includes('..')) return null;
  return { bucket: m[1], path: m[2] };
}
