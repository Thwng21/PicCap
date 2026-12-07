import {
  Injectable,
  Logger,
  ServiceUnavailableException,
  type OnApplicationBootstrap,
} from '@nestjs/common';

import type { LyricLine } from '../db/schema.js';
import { parseLrc } from './lyrics.js';

/** A song as the app shows and plays it: a 30-second preview from Apple Music. */
export interface Song {
  id: string;
  title: string;
  artist: string;
  artworkUrl: string;
  previewUrl: string;
  durationMs: number | null;
}

const COUNTRY = 'vn';
const SEARCH_TTL = 10 * 60_000;
const TOP_TTL = 60 * 60_000;
/** How long "this song has no synced lyrics" is believed before asking again. */
const NO_LYRICS_TTL = 6 * 60 * 60_000;
const MAX_CACHED = 300;

/** Where a song's preview and cover may come from: Apple's own servers only. */
export const isAppleMediaUrl = (value: string) => {
  try {
    const url = new URL(value);
    return (
      url.protocol === 'https:' &&
      (url.hostname.endsWith('.apple.com') ||
        url.hostname.endsWith('.mzstatic.com'))
    );
  } catch {
    return false;
  }
};

interface ItunesTrack {
  trackId?: number;
  trackName?: string;
  artistName?: string;
  artworkUrl100?: string;
  previewUrl?: string;
  trackTimeMillis?: number;
}

const toSong = (t: ItunesTrack): Song | null =>
  t.trackId && t.trackName && t.artistName && t.previewUrl && t.artworkUrl100
    ? {
        id: String(t.trackId),
        title: t.trackName,
        artist: t.artistName,
        // A sharper cover than the 100 px one the search gives.
        artworkUrl: t.artworkUrl100.replace('100x100bb', '300x300bb'),
        previewUrl: t.previewUrl,
        durationMs: t.trackTimeMillis ?? null,
      }
    : null;

/**
 * Music for moments, from the iTunes Search API (no key needed): search by song or
 * artist, and what's most played in Vietnam right now. Answers are cached a while.
 */
@Injectable()
export class MusicService implements OnApplicationBootstrap {
  private readonly logger = new Logger(MusicService.name);
  private readonly cache = new Map<string, { at: number; songs: Song[] }>();

  private async cached(key: string, ttl: number, load: () => Promise<Song[]>) {
    const hit = this.cache.get(key);
    if (hit && Date.now() - hit.at < ttl) return hit.songs;
    try {
      const songs = await load();
      if (this.cache.size >= MAX_CACHED)
        this.cache.delete(this.cache.keys().next().value!);
      this.cache.set(key, { at: Date.now(), songs });
      return songs;
    } catch (error) {
      this.logger.warn(`music lookup failed: ${(error as Error).message}`);
      // An older answer beats none.
      if (hit) return hit.songs;
      throw new ServiceUnavailableException(
        'Không tải được danh sách nhạc, thử lại sau',
      );
    }
  }

  /** Loads the chart at startup, so the first person to open the picker doesn't wait. */
  onApplicationBootstrap() {
    void this.top().catch(() => {});
  }

  /** GET JSON, trying twice: Apple's feeds sometimes hang on the first try. */
  private async getJson(url: string) {
    let last: unknown;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await fetch(url, {
          signal: AbortSignal.timeout(6_000),
          headers: { accept: 'application/json', 'user-agent': 'PicCap/1.0' },
        });
        if (!res.ok)
          throw new Error(`HTTP ${res.status} from ${new URL(url).hostname}`);
        return (await res.json()) as any;
      } catch (error) {
        last = error;
      }
    }
    throw last;
  }

  search(q: string) {
    const term = q.trim().toLowerCase();
    return this.cached(`search:${term}`, SEARCH_TTL, async () => {
      const params = new URLSearchParams({
        term,
        media: 'music',
        entity: 'song',
        country: COUNTRY,
        limit: '30',
      });
      const body = await this.getJson(
        `https://itunes.apple.com/search?${params}`,
      );
      return (body.results as ItunesTrack[])
        .map(toSong)
        .filter((s): s is Song => !!s);
    });
  }

  /** What's hot in Vietnam right now, for when nothing has been typed yet. */
  top() {
    return this.cached('top', TOP_TTL, async () => {
      try {
        return await this.topSongsFeed();
      } catch (error) {
        this.logger.warn(
          `top songs feed failed, trying the chart: ${(error as Error).message}`,
        );
        return this.mostPlayedChart();
      }
    });
  }

  /**
   * The iTunes Store's top songs in Vietnam: one request, on the same host as search,
   * with each song's preview and cover already in it.
   */
  private async topSongsFeed(): Promise<Song[]> {
    const body = await this.getJson(
      `https://itunes.apple.com/${COUNTRY}/rss/topsongs/limit=50/json`,
    );
    const entries: any[] = body.feed?.entry ?? [];
    const songs = entries
      .map((e): Song | null => {
        const links: any[] = Array.isArray(e.link) ? e.link : [e.link];
        const preview = links.find((l) => l?.attributes?.rel === 'enclosure')
          ?.attributes?.href;
        const images: any[] = e['im:image'] ?? [];
        const cover: string | undefined = images[images.length - 1]?.label;
        const id: string | undefined = e.id?.attributes?.['im:id'];
        const title: string | undefined = e['im:name']?.label;
        const artist: string | undefined = e['im:artist']?.label;
        if (!id || !title || !artist || !preview || !cover) return null;
        return {
          id,
          title,
          artist,
          artworkUrl: cover.replace(/\d+x\d+bb\.(png|jpg)$/, '300x300bb.jpg'),
          previewUrl: preview,
          durationMs: null,
        };
      })
      .filter((s): s is Song => !!s);
    if (songs.length === 0) throw new Error('empty top songs feed');
    return songs;
  }

  /** Apple Music's most played chart, looked up for previews. The fallback. */
  private async mostPlayedChart(): Promise<Song[]> {
    const feed = await this.getJson(
      `https://rss.marketingtools.apple.com/api/v2/${COUNTRY}/music/most-played/30/songs.json`,
    );
    const ids = (feed.feed.results as { id: string }[]).map((r) => r.id);
    // The chart has no previews: look the songs up for them, keeping the chart's order.
    const body = await this.getJson(
      `https://itunes.apple.com/lookup?id=${ids.join(',')}&country=${COUNTRY}&entity=song`,
    );
    const byId = new Map(
      (body.results as ItunesTrack[])
        .map(toSong)
        .filter((s): s is Song => !!s)
        .map((s) => [s.id, s]),
    );
    return ids.map((id) => byId.get(id)).filter((s): s is Song => !!s);
  }

  /**
   * Synced lyrics from LRCLIB (an open lyrics database), by title and artist, or null
   * when it has none with timings. `id` lets a moment fetch the same lyrics later.
   */
  lyrics(title: string, artist: string, durationMs?: number) {
    const key = `lyrics:${title}|${artist}`.toLowerCase();
    const hit = this.lyricsCache.get(key);
    if (hit && (hit.value || Date.now() < hit.until))
      return Promise.resolve(hit.value);
    return this.findLyrics(title, artist, durationMs).then((value) => {
      // LRCLIB couldn't be reached: nothing is known, so nothing is cached.
      if (value === undefined) return null;
      if (this.lyricsCache.size >= MAX_CACHED)
        this.lyricsCache.delete(this.lyricsCache.keys().next().value!);
      // Lyrics are kept; "none" only a while, since new songs get lyrics added later.
      this.lyricsCache.set(key, { value, until: Date.now() + NO_LYRICS_TTL });
      return value;
    });
  }

  private readonly lyricsCache = new Map<
    string,
    { value: { id: number; lines: LyricLine[] } | null; until: number }
  >();

  private async findLyrics(title: string, artist: string, durationMs?: number) {
    // "A, B & C (feat. D)": search by the first artist; titles lose "(feat. …)".
    const mainArtist = artist.split(/,|&| x | feat\.?|\(/i)[0].trim();
    const cleanTitle = title
      .replace(/\s*[([](feat|ft|with)[^)\]]*[)\]]/gi, '')
      .trim();
    const attempts = [
      new URLSearchParams({ track_name: cleanTitle, artist_name: mainArtist }),
      new URLSearchParams({ q: `${cleanTitle} ${mainArtist}` }),
    ];
    let failed = false;
    for (const params of attempts) {
      let results: any[];
      try {
        results = await this.getJson(`https://lrclib.net/api/search?${params}`);
      } catch (error) {
        // A dropped connection on one search: the next one may still get through.
        this.logger.warn(`lyrics search failed: ${(error as Error).message}`);
        failed = true;
        continue;
      }
      const synced = results.filter((r) => typeof r.syncedLyrics === 'string');
      if (synced.length === 0) continue;
      // The recording whose length matches best (when we know it).
      const best = durationMs
        ? synced.reduce((a, b) =>
            Math.abs(a.duration * 1000 - durationMs) <=
            Math.abs(b.duration * 1000 - durationMs)
              ? a
              : b,
          )
        : synced[0];
      const lines = parseLrc(best.syncedLyrics);
      if (lines.length > 0) return { id: Number(best.id), lines };
    }
    // Undefined: a search failed, so "no lyrics" isn't known for sure.
    return failed ? undefined : null;
  }

  /** The lyrics with this LRCLIB id (what a lyrics moment is posted with). */
  async lyricsById(id: number): Promise<LyricLine[] | null> {
    try {
      const body = await this.getJson(`https://lrclib.net/api/get/${id}`);
      return typeof body.syncedLyrics === 'string'
        ? parseLrc(body.syncedLyrics)
        : null;
    } catch {
      return null;
    }
  }
}
