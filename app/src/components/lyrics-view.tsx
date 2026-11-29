import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { previewPositionMs } from '@/lib/music';
import type { LyricLine, Song } from '@/lib/types';
import { themedStyles } from '@/lib/themed-styles';

/** How often the lyrics look at where the song is. */
const TICK_MS = 100;
/** A line's words light up over at most this long (long gaps are instrumental). */
const MAX_LINE_MS = 7_000;
/** The karaoke colour of words already sung. */
const SUNG = '#FFE27A';

/**
 * A song's lyrics in a moment's frame, karaoke style (like ZingMP3): the line being sung
 * sits in the middle, its words lighting up as they're sung, the rest fading out above
 * and below. Follows the shared player while it plays `song`. `offsetMs` is where the
 * 30-second preview starts in the song; until it's known, nothing is highlighted and
 * tapping a line (`onLinePress`) is how it gets set.
 */
export function LyricsView({
  song,
  lines,
  offsetMs,
  size,
  live,
  onLinePress,
}: {
  song: Song;
  lines: LyricLine[] | null | undefined;
  offsetMs: number | undefined;
  size: number;
  /** This moment is the one in view (its song is playing). */
  live: boolean;
  /** While posting: the line tapped and where the preview was at that moment. */
  onLinePress?: (line: LyricLine, previewMs: number) => void;
}) {
  const [previewMs, setPreviewMs] = useState<number | null>(null);

  useEffect(() => {
    if (!live) return;
    const t = setInterval(() => setPreviewMs(previewPositionMs(song.previewUrl)), TICK_MS);
    return () => clearInterval(t);
  }, [live, song.previewUrl]);

  const songMs = previewMs !== null && offsetMs !== undefined ? previewMs + offsetMs : null;
  return (
    <LyricsFrame
      song={song}
      lines={lines}
      songMs={songMs}
      size={size}
      spinning={live}
      aligning={!!onLinePress && offsetMs === undefined}
      onLinePress={onLinePress && previewMs !== null ? (l) => onLinePress(l, previewMs) : undefined}
    />
  );
}

/** What LyricsView draws, for a given point in the song (`songMs`, null: unknown). */
export function LyricsFrame({
  song,
  lines,
  songMs,
  size,
  spinning,
  aligning,
  onLinePress,
}: {
  song: Song;
  lines: LyricLine[] | null | undefined;
  songMs: number | null;
  size: number;
  spinning: boolean;
  /** Shows the "tap the line being sung" hint. */
  aligning?: boolean;
  onLinePress?: (line: LyricLine) => void;
}) {
  if (!lines?.length) return <Disc song={song} size={size} spinning={spinning} />;

  let current = -1;
  if (songMs !== null)
    for (let i = 0; i < lines.length && lines[i].timeMs <= songMs; i++) current = i;
  const line = lines[current];
  const next = lines[current + 1];
  const progress =
    line && songMs !== null
      ? Math.min(
          1,
          (songMs - line.timeMs) /
            Math.max(
              400,
              Math.min(MAX_LINE_MS, (next?.timeMs ?? line.timeMs + 4_000) - line.timeMs),
            ),
        )
      : 0;

  return (
    <View style={StyleSheet.absoluteFill}>
      <Backdrop song={song} />
      <Lines
        lines={lines}
        current={current}
        progress={progress}
        size={size}
        onLinePress={onLinePress}
      />
      <LinearGradient
        pointerEvents="none"
        colors={['rgba(10,8,14,0.9)', 'rgba(10,8,14,0)', 'rgba(10,8,14,0)', 'rgba(10,8,14,0.9)']}
        locations={[0, 0.25, 0.72, 1]}
        style={StyleSheet.absoluteFill}
      />
      {aligning && (
        <View style={styles.hintWrap} pointerEvents="none">
          <Text style={styles.hint}>🎤 Chạm vào câu đang được hát</Text>
        </View>
      )}
    </View>
  );
}

/** The song's cover, blurred and darkened, behind the lyrics. */
function Backdrop({ song }: { song: Song }) {
  return (
    <>
      <Image
        source={{ uri: song.artworkUrl }}
        style={[StyleSheet.absoluteFill, { transform: [{ scale: 1.3 }] }]}
        contentFit="cover"
        blurRadius={40}
      />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(12,8,20,0.55)' }]} />
    </>
  );
}

function Lines({
  lines,
  current,
  progress,
  size,
  onLinePress,
}: {
  lines: LyricLine[];
  current: number;
  progress: number;
  size: number;
  onLinePress?: (line: LyricLine) => void;
}) {
  // Where each line sits, measured, to bring the current one to the middle.
  const tops = useRef<number[]>([]);
  const heights = useRef<number[]>([]);
  const offset = useSharedValue(size * 0.42);
  const [laidOut, setLaidOut] = useState(0);

  useEffect(() => {
    const i = Math.max(0, current);
    const top = tops.current[i];
    if (top === undefined) return;
    const h = heights.current[i] ?? 0;
    offset.set(
      withTiming(size / 2 - top - h / 2, { duration: 420, easing: Easing.out(Easing.cubic) }),
    );
  }, [current, size, offset, laidOut]);

  const style = useAnimatedStyle(() => ({ transform: [{ translateY: offset.get() }] }));

  return (
    <Animated.View style={[styles.lines, style]}>
      {lines.map((l, i) => {
        const distance = current < 0 ? 1 : Math.abs(i - current);
        const isCurrent = i === current;
        return (
          <Pressable
            key={`${l.timeMs}-${i}`}
            disabled={!onLinePress}
            onPress={() => onLinePress?.(l)}
            onLayout={(e) => {
              tops.current[i] = e.nativeEvent.layout.y;
              heights.current[i] = e.nativeEvent.layout.height;
              if (i === Math.max(0, current)) setLaidOut((n) => n + 1);
            }}
            style={({ pressed }) => [styles.line, pressed && { opacity: 0.7 }]}>
            {isCurrent ? (
              <Text style={[styles.text, styles.current]}>
                <Words text={l.text} progress={progress} />
              </Text>
            ) : (
              <Text
                style={[
                  styles.text,
                  { opacity: distance === 1 ? 0.6 : distance === 2 ? 0.38 : 0.22 },
                ]}>
                {l.text}
              </Text>
            )}
          </Pressable>
        );
      })}
    </Animated.View>
  );
}

/** The current line's words, the ones already sung in the karaoke colour. */
function Words({ text, progress }: { text: string; progress: number }) {
  const words = text.split(/(\s+)/);
  const count = words.filter((w) => w.trim()).length;
  let seen = 0;
  return (
    <>
      {words.map((w, i) => {
        if (!w.trim()) return w;
        seen++;
        const sung = seen / count <= progress + 0.5 / count;
        return (
          <Text key={i} style={{ color: sung ? SUNG : '#fff' }}>
            {w}
          </Text>
        );
      })}
    </>
  );
}

/** No lyrics: the cover as a record turning while the song plays. */
function Disc({ song, size, spinning }: { song: Song; size: number; spinning: boolean }) {
  const turn = useSharedValue(0);
  useEffect(() => {
    if (spinning)
      turn.set(withRepeat(withTiming(1, { duration: 9_000, easing: Easing.linear }), -1));
  }, [spinning, turn]);
  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.get() * 360}deg` }] }));
  const d = size * 0.58;
  return (
    <View style={[StyleSheet.absoluteFill, styles.center]}>
      <Backdrop song={song} />
      <Animated.View style={[styles.disc, { width: d, height: d, borderRadius: d / 2 }, style]}>
        <Image source={{ uri: song.artworkUrl }} style={StyleSheet.absoluteFill} />
        <View style={styles.discHole} />
      </Animated.View>
    </View>
  );
}

const styles = themedStyles(() => ({
  center: { alignItems: 'center', justifyContent: 'center' },
  lines: { position: 'absolute', left: 0, right: 0, top: 0, paddingHorizontal: 22 },
  line: { paddingVertical: 7 },
  text: {
    color: '#fff',
    fontSize: 17,
    fontWeight: '700',
    textAlign: 'center',
    lineHeight: 24,
  },
  current: {
    fontSize: 23,
    fontWeight: '900',
    lineHeight: 31,
    textShadowColor: 'rgba(255,226,122,0.45)',
    textShadowRadius: 14,
  },
  hintWrap: { position: 'absolute', top: 14, left: 0, right: 0, alignItems: 'center' },
  hint: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '700',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    overflow: 'hidden',
    backgroundColor: 'rgba(255,92,122,0.85)',
  },
  disc: {
    overflow: 'hidden',
    borderWidth: 6,
    borderColor: 'rgba(0,0,0,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  discHole: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#0B0B0F',
    borderWidth: 3,
    borderColor: 'rgba(255,255,255,0.3)',
  },
}));
