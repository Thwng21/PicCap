import { useAudioPlayer, useAudioPlayerStatus, type AudioPlayer } from 'expo-audio';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, Text, View, type GestureResponderEvent } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';

import { Colors } from '@/constants/theme';
import { mix } from '@/constants/themes';
import { mediaUrl } from '@/lib/api';
import { themedStyles } from '@/lib/themed-styles';
import { formatClock, toBars } from '@/lib/voice';
import { Icon } from './icon';

/** Only one recording plays at a time: starting one pauses the one before. */
let playingNow: AudioPlayer | null = null;

/**
 * Plays a recording on demand: play, pause, carry on, seek; back to the start when it
 * ends. `durationMs` is what the poster's phone measured (web recordings don't say).
 */
export function useVoicePlayback(uri: string | null | undefined, durationMs: number) {
  const source = useMemo(() => (uri ? { uri: mediaUrl(uri)! } : null), [uri]);
  const player = useAudioPlayer(source, { updateInterval: 100 });
  const status = useAudioPlayerStatus(player);
  const length = durationMs || (status.duration ? status.duration * 1000 : 0);
  const positionMs = Math.min(length, status.currentTime * 1000);

  // At the end: back to the start, ready to play again.
  useEffect(() => {
    if (status.didJustFinish) {
      player.pause();
      void player.seekTo(0);
      if (playingNow === player) playingNow = null;
    }
  }, [status.didJustFinish, player]);

  useEffect(
    () => () => {
      if (playingNow === player) playingNow = null;
    },
    [player],
  );

  function play() {
    if (playingNow && playingNow !== player) {
      try {
        playingNow.pause();
      } catch {}
    }
    playingNow = player;
    if (length && positionMs >= length - 150) void player.seekTo(0);
    player.play();
  }

  function pause() {
    player.pause();
  }

  function toggle() {
    if (Platform.OS !== 'web') void Haptics.selectionAsync();
    if (status.playing) pause();
    else play();
  }

  /** Jumps to `share` (0–1) of the way through, and plays from there. */
  function seek(share: number) {
    if (!length) return;
    void player.seekTo((Math.min(1, Math.max(0, share)) * length) / 1000);
    if (!status.playing) play();
  }

  return {
    playing: status.playing,
    loading: !!uri && !status.isLoaded,
    positionMs,
    lengthMs: length,
    progress: length ? positionMs / length : 0,
    toggle,
    pause,
    seek,
  };
}

/**
 * Loudness bars. With `progress`, the part already heard is bright and the rest dim;
 * tapping a bar jumps there (`onSeek`).
 */
export function Waveform({
  bars,
  progress = 1,
  height,
  color = '#FFFFFF',
  dimColor = 'rgba(255,255,255,0.35)',
  onSeek,
  count,
}: {
  bars: number[] | null | undefined;
  progress?: number;
  height: number;
  color?: string;
  dimColor?: string;
  onSeek?: (share: number) => void;
  /** Squeeze into this many bars (default: as given). */
  count?: number;
}) {
  const [width, setWidth] = useState(0);
  const shown = count ? toBars(bars ?? [], count) : bars?.length ? bars : toBars([], 32);
  const content = (
    <View
      style={{ flexDirection: 'row', alignItems: 'center', height, gap: 2 }}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {shown.map((b, i) => (
        <View
          key={i}
          style={{
            flex: 1,
            height: Math.max(3, b * height),
            borderRadius: 99,
            backgroundColor: (i + 0.5) / shown.length <= progress ? color : dimColor,
          }}
        />
      ))}
    </View>
  );
  if (!onSeek) return content;
  return (
    <Pressable
      hitSlop={8}
      accessibilityLabel="Tua đoạn ghi âm"
      onPress={(e: GestureResponderEvent) => width && onSeek(e.nativeEvent.locationX / width)}>
      {content}
    </Pressable>
  );
}

/** Soft rings spreading from the play button while it plays. */
function Pulse({ on, size }: { on: boolean; size: number }) {
  const t = useSharedValue(0);
  useEffect(() => {
    if (on)
      t.set(withRepeat(withTiming(1, { duration: 1400, easing: Easing.out(Easing.quad) }), -1));
    else {
      cancelAnimation(t);
      t.set(0);
    }
  }, [on, t]);
  const ring = (delay: number) => () => {
    'worklet';
    const p = (t.get() + delay) % 1;
    return { opacity: on ? 0.45 * (1 - p) : 0, transform: [{ scale: 1 + p * 0.7 }] };
  };
  const a = useAnimatedStyle(ring(0));
  const b = useAnimatedStyle(ring(0.5));
  const base = {
    position: 'absolute' as const,
    width: size,
    height: size,
    borderRadius: size / 2,
    borderWidth: 2,
    borderColor: '#FFFFFF',
  };
  return (
    <>
      <Animated.View pointerEvents="none" style={[base, a]} />
      <Animated.View pointerEvents="none" style={[base, b]} />
    </>
  );
}

/**
 * A voice moment in the frame: a big play / pause button, the recording's waveform
 * filling as it plays (tap it to jump), and the time. Pauses when scrolled away.
 */
export function VoiceMoment({
  uri,
  durationMs,
  waveform,
  size,
  active,
}: {
  uri: string;
  durationMs: number;
  waveform: number[] | null | undefined;
  size: number;
  active: boolean;
}) {
  const voice = useVoicePlayback(uri, durationMs);
  const { pause, playing } = voice;
  useEffect(() => {
    if (!active && playing) pause();
  }, [active, playing, pause]);

  const button = Math.round(size * 0.26);
  return (
    <LinearGradient
      colors={[mix(Colors.accent, '#1B1035', 0.25), mix(Colors.accent, '#0B0B1A', 0.7)]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{ width: size, height: size, alignItems: 'center' }}>
      <View style={[styles.tag, { top: size * 0.08 }]}>
        <Icon name="mic" size={13} color="#fff" />
        <Text style={styles.tagText}>Ghi âm</Text>
      </View>
      <Pressable
        onPress={voice.toggle}
        accessibilityLabel={voice.playing ? 'Tạm dừng' : 'Nghe ghi âm'}
        style={{
          position: 'absolute',
          top: size * 0.24,
          width: button,
          height: button,
          alignItems: 'center',
          justifyContent: 'center',
        }}>
        <Pulse on={voice.playing} size={button} />
        <View style={[styles.play, { width: button, height: button, borderRadius: button / 2 }]}>
          <Icon
            name={voice.playing ? 'pause' : 'play'}
            size={button * 0.42}
            color={mix(Colors.accent, '#000000', 0.25)}
          />
        </View>
      </Pressable>
      <View style={{ position: 'absolute', top: size * 0.56, left: size * 0.1, right: size * 0.1 }}>
        <Waveform
          bars={waveform}
          progress={voice.progress}
          height={size * 0.14}
          onSeek={voice.seek}
        />
        <View style={styles.times}>
          <Text style={styles.time}>{formatClock(voice.positionMs)}</Text>
          <Text style={styles.time}>{formatClock(voice.lengthMs)}</Text>
        </View>
      </View>
    </LinearGradient>
  );
}

/** A voice message in the chat: play / pause, its waveform, its length. */
export function VoiceBubble({
  uri,
  durationMs,
  waveform,
  mine,
}: {
  uri: string;
  durationMs: number;
  waveform: number[] | null | undefined;
  mine: boolean;
}) {
  const voice = useVoicePlayback(uri, durationMs);
  return (
    <View style={styles.bubble}>
      <Pressable
        onPress={voice.toggle}
        hitSlop={8}
        accessibilityLabel={voice.playing ? 'Tạm dừng' : 'Nghe tin nhắn thoại'}
        style={[styles.bubblePlay, { backgroundColor: mine ? '#FFFFFF' : Colors.accent }]}>
        <Icon
          name={voice.playing ? 'pause' : 'play'}
          size={16}
          color={mine ? Colors.accent : Colors.onAccent}
        />
      </Pressable>
      <View style={{ width: 132 }}>
        <Waveform
          bars={waveform}
          count={28}
          progress={voice.playing || voice.positionMs > 0 ? voice.progress : 0}
          height={26}
          dimColor="rgba(255,255,255,0.4)"
          onSeek={voice.seek}
        />
      </View>
      <Text style={styles.bubbleTime}>
        {formatClock(voice.playing || voice.positionMs > 0 ? voice.positionMs : voice.lengthMs)}
      </Text>
    </View>
  );
}

/** In thumbnails (history, chat, the latest moment): a voice moment's look. */
export function VoiceThumb({ iconSize = 18 }: { iconSize?: number }) {
  return (
    <LinearGradient
      colors={[mix(Colors.accent, '#1B1035', 0.25), mix(Colors.accent, '#0B0B1A', 0.7)]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        top: 0,
        bottom: 0,
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      <Icon name="mic" size={iconSize} color="#fff" />
    </LinearGradient>
  );
}

const styles = themedStyles(() => ({
  tag: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 99,
    backgroundColor: 'rgba(0,0,0,0.25)',
  },
  tagText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  play: {
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
  },
  times: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
  time: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  bubble: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 2 },
  bubblePlay: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bubbleTime: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
    minWidth: 32,
    fontVariant: ['tabular-nums'],
  },
}));
