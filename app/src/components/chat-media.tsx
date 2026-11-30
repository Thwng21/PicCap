import { Image } from 'expo-image';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Pressable, View } from 'react-native';

import { mediaUrl } from '@/lib/api';
import { formatClock } from '@/lib/voice';
import { themedStyles } from '@/lib/themed-styles';
import { Icon } from './icon';
import { AppText } from './ui';

/** What a photo or video without a caption says (the server's MEDIA_BODY). */
export const MEDIA_LABELS = new Set(['📷 Ảnh', '🎬 Video']);

const WIDTH = 232;

/**
 * A photo or video in a chat bubble, sized from its proportions before it loads. A video
 * shows its first frame, a play button and its length; a tap opens it full screen.
 */
export function ChatMedia({
  uri,
  kind,
  aspect,
  durationMs,
  onOpen,
  onHold,
}: {
  uri: string;
  kind: 'photo' | 'video';
  aspect: number | null | undefined;
  durationMs?: number | null;
  onOpen: () => void;
  onHold: () => void;
}) {
  const ratio = Math.min(1.5, Math.max(0.6, aspect || 1));
  const size = { width: WIDTH, height: Math.round(WIDTH * ratio) };
  const src = mediaUrl(uri)!;
  return (
    <Pressable
      onPress={onOpen}
      onLongPress={onHold}
      delayLongPress={280}
      accessibilityLabel={kind === 'video' ? 'Xem video' : 'Xem ảnh'}
      style={({ pressed }) => [styles.frame, size, pressed && { opacity: 0.85 }]}>
      {kind === 'video' ? (
        <VideoFrame uri={src} durationMs={durationMs} />
      ) : (
        <Image source={{ uri: src }} style={styles.fill} contentFit="cover" transition={150} />
      )}
    </Pressable>
  );
}

/** A paused, silent player: on screen it shows the video's first frame. */
function VideoFrame({ uri, durationMs }: { uri: string; durationMs?: number | null }) {
  const player = useVideoPlayer(uri, (p) => {
    p.muted = true;
  });
  return (
    <>
      <VideoView
        player={player}
        style={styles.fill}
        contentFit="cover"
        nativeControls={false}
        pointerEvents="none"
      />
      <View style={styles.play} pointerEvents="none">
        <Icon name="play" size={26} color="#fff" />
      </View>
      {!!durationMs && (
        <View style={styles.duration} pointerEvents="none">
          <AppText style={styles.durationText}>{formatClock(durationMs)}</AppText>
        </View>
      )}
    </>
  );
}

const styles = themedStyles(() => ({
  frame: { borderRadius: 18, overflow: 'hidden', backgroundColor: '#1c1c24' },
  fill: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  play: {
    position: 'absolute',
    alignSelf: 'center',
    top: '50%',
    marginTop: -26,
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  duration: {
    position: 'absolute',
    right: 8,
    bottom: 8,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  durationText: { color: '#fff', fontSize: 12, fontWeight: '700' },
}));
