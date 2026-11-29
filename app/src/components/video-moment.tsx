import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Colors, Spacing } from '@/constants/theme';
import { FILTERS } from '@/lib/filters';
import type { MomentEffects } from '@/lib/types';
import { Icon } from './icon';
import { LiveFilter } from './live-filter';
import { StickerLayer } from './sticker-layer';
import { themedStyles } from '@/lib/themed-styles';

/**
 * A looping square video with its filter and stickers drawn on top (videos can't have
 * them baked in from Expo Go). Plays only while `active`; tap to toggle sound.
 */
export function VideoMoment({
  uri,
  size,
  active,
  effects,
  silent = false,
}: {
  uri: string;
  size: number;
  active: boolean;
  effects: MomentEffects | null;
  /** The moment has a song: the video's own sound stays off. */
  silent?: boolean;
}) {
  const [muted, setMuted] = useState(false);
  const player = useVideoPlayer(uri, (p) => {
    p.loop = true;
  });

  useEffect(() => {
    if (active) player.play();
    else player.pause();
  }, [active, player]);

  useEffect(() => {
    // expo-video's player is imperative: properties are set on it directly.
    // eslint-disable-next-line react-hooks/immutability
    player.muted = muted || silent;
  }, [muted, silent, player]);

  const filter = FILTERS.find((f) => f.id === effects?.filterId);

  return (
    <Pressable
      style={StyleSheet.absoluteFill}
      disabled={silent}
      onPress={() => setMuted((m) => !m)}>
      <VideoView
        player={player}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        nativeControls={false}
      />
      {filter && <LiveFilter filter={filter} />}
      <StickerLayer stickers={effects?.stickers ?? []} size={size} />
      {!silent && (
        <View style={styles.badge} pointerEvents="none">
          <Icon name={muted ? 'muted' : 'sound'} size={14} color="#fff" />
        </View>
      )}
    </Pressable>
  );
}

const styles = themedStyles(() => ({
  badge: {
    position: 'absolute',
    top: Spacing.three,
    right: Spacing.three,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: Colors.overlay,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
