import { Image } from 'expo-image';
import { useEffect } from 'react';
import { Pressable, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { Colors, Radius, Spacing } from '@/constants/theme';
import { setMusicMuted, useMusicMuted, useSongPlayback } from '@/lib/music';
import type { Song } from '@/lib/types';
import { Icon } from './icon';
import { AppText } from './ui';
import { themedStyles } from '@/lib/themed-styles';

/** Three little bars bouncing while music plays. */
function Equalizer() {
  return (
    <View style={styles.eq}>
      {[0, 1, 2].map((i) => (
        <Bar key={i} delay={i * 140} />
      ))}
    </View>
  );
}

function Bar({ delay }: { delay: number }) {
  const t = useSharedValue(0.3);
  useEffect(() => {
    t.set(
      withDelay(
        delay,
        withRepeat(withTiming(1, { duration: 380, easing: Easing.inOut(Easing.quad) }), -1, true),
      ),
    );
  }, [t, delay]);
  const style = useAnimatedStyle(() => ({ transform: [{ scaleY: t.get() }] }));
  return <Animated.View style={[styles.bar, style]} />;
}

/**
 * The song on a moment, over the photo: plays while the moment is the one in view;
 * tap to mute or unmute (one switch for every moment, remembered on the device).
 */
export function MusicBadge({
  song,
  active,
  maxWidth,
}: {
  song: Song;
  active: boolean;
  maxWidth: number;
}) {
  const muted = useMusicMuted();
  const playing = useSongPlayback(song, active);
  return (
    <Pressable
      onPress={() => setMusicMuted(!muted)}
      hitSlop={6}
      accessibilityLabel={muted ? 'Bật nhạc' : 'Tắt nhạc'}
      style={({ pressed }) => [styles.badge, { maxWidth }, pressed && { opacity: 0.8 }]}>
      <Image source={{ uri: song.artworkUrl }} style={styles.cover} />
      <View style={{ flexShrink: 1 }}>
        <AppText style={styles.title} numberOfLines={1}>
          {song.title}
        </AppText>
        <AppText style={styles.artist} numberOfLines={1}>
          {song.artist}
        </AppText>
      </View>
      <View style={styles.sound}>
        {playing && !muted ? <Equalizer /> : <Icon name="muted" size={13} color="#fff" />}
      </View>
    </Pressable>
  );
}

const styles = themedStyles(() => ({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingLeft: 4,
    paddingRight: 4,
    paddingVertical: 4,
    borderRadius: Radius.pill,
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  cover: { width: 28, height: 28, borderRadius: 14, backgroundColor: Colors.surfaceRaised },
  title: { color: '#fff', fontSize: 12, fontWeight: '700' },
  artist: { color: 'rgba(255,255,255,0.75)', fontSize: 11 },
  sound: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  eq: { flexDirection: 'row', alignItems: 'center', gap: 2, height: 12 },
  bar: { width: 3, height: 12, borderRadius: 1.5, backgroundColor: '#fff' },
}));
