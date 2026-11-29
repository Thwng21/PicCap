import { Image } from 'expo-image';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Modal, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, {
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Colors, Radius, Spacing } from '@/constants/theme';
import { Icon } from './icon';
import { AppText } from './ui';
import { themedStyles } from '@/lib/themed-styles';

export interface ViewerMedia {
  uri: string;
  mediaType: 'photo' | 'video';
  caption?: string | null;
}

const MAX_SCALE = 5;

/**
 * Full-screen viewer for a photo or video. Pinch or double-tap to zoom, drag to pan
 * while zoomed, swipe down to close.
 */
export function MediaViewer({
  media,
  onClose,
}: {
  media: ViewerMedia | null;
  onClose: () => void;
}) {
  return (
    <Modal
      visible={!!media}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}>
      {/* A Modal is its own native root: gestures need their own root view inside it. */}
      <GestureHandlerRootView style={{ flex: 1 }}>
        {media && <Viewer media={media} onClose={onClose} />}
      </GestureHandlerRootView>
    </Modal>
  );
}

function Viewer({ media, onClose }: { media: ViewerMedia; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const side = Math.min(width, height);

  const scale = useSharedValue(1);
  const savedScale = useSharedValue(1);
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const savedTx = useSharedValue(0);
  const savedTy = useSharedValue(0);
  /** Vertical drag at 1x, for swipe-to-close. */
  const dismiss = useSharedValue(0);

  /** Keeps the zoomed image covering the screen instead of sliding off. */
  const clamp = (v: number, s: number) => {
    'worklet';
    const max = (side * s - side) / 2;
    return Math.min(max, Math.max(-max, v));
  };

  const pinch = Gesture.Pinch()
    .onStart(() => {
      savedScale.set(scale.get());
    })
    .onUpdate((e) => {
      scale.set(Math.min(MAX_SCALE, Math.max(0.8, savedScale.get() * e.scale)));
    })
    .onEnd(() => {
      if (scale.get() < 1) {
        scale.set(withSpring(1));
        tx.set(withSpring(0));
        ty.set(withSpring(0));
      } else {
        tx.set(withSpring(clamp(tx.get(), scale.get())));
        ty.set(withSpring(clamp(ty.get(), scale.get())));
      }
    });

  const pan = Gesture.Pan()
    .maxPointers(1)
    .onStart(() => {
      savedTx.set(tx.get());
      savedTy.set(ty.get());
    })
    .onUpdate((e) => {
      if (scale.get() > 1.01) {
        tx.set(savedTx.get() + e.translationX);
        ty.set(savedTy.get() + e.translationY);
      } else {
        dismiss.set(Math.max(0, e.translationY));
      }
    })
    .onEnd((e) => {
      if (scale.get() > 1.01) {
        tx.set(withSpring(clamp(tx.get(), scale.get())));
        ty.set(withSpring(clamp(ty.get(), scale.get())));
      } else if (dismiss.get() > 120 || e.velocityY > 900) {
        dismiss.set(withTiming(height, { duration: 180 }));
        scheduleOnRN(onClose);
      } else {
        dismiss.set(withSpring(0));
      }
    });

  const doubleTap = Gesture.Tap()
    .numberOfTaps(2)
    .onEnd((e) => {
      if (scale.get() > 1.01) {
        scale.set(withSpring(1));
        tx.set(withSpring(0));
        ty.set(withSpring(0));
      } else {
        // Zoom in on the spot that was tapped.
        const s = 2.5;
        scale.set(withSpring(s));
        tx.set(withSpring(clamp((width / 2 - e.x) * (s - 1), s)));
        ty.set(withSpring(clamp((height / 2 - e.y) * (s - 1), s)));
      }
    });

  const gesture = Gesture.Simultaneous(pinch, pan, doubleTap);

  const mediaStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: tx.get() },
      { translateY: ty.get() + dismiss.get() },
      { scale: scale.get() * interpolate(dismiss.get(), [0, height], [1, 0.7], 'clamp') },
    ],
  }));
  const backdropStyle = useAnimatedStyle(() => ({
    opacity: interpolate(dismiss.get(), [0, height * 0.5], [1, 0.2], 'clamp'),
  }));

  return (
    <View style={StyleSheet.absoluteFill}>
      <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, backdropStyle]} />
      <GestureDetector gesture={gesture}>
        <View style={styles.stage}>
          <Animated.View style={[{ width: side, height: side }, mediaStyle]}>
            {media.mediaType === 'video' ? (
              <ViewerVideo uri={media.uri} />
            ) : (
              <Image
                source={{ uri: media.uri }}
                style={StyleSheet.absoluteFill}
                contentFit="contain"
              />
            )}
          </Animated.View>
        </View>
      </GestureDetector>

      <Pressable
        onPress={onClose}
        hitSlop={10}
        accessibilityLabel="Đóng"
        style={[styles.close, { top: insets.top + Spacing.two }]}>
        <Icon name="close" size={22} color="#fff" />
      </Pressable>
      {!!media.caption && (
        <View
          style={[styles.captionWrap, { bottom: insets.bottom + Spacing.four }]}
          pointerEvents="none">
          <AppText style={styles.caption}>{media.caption}</AppText>
        </View>
      )}
    </View>
  );
}

function ViewerVideo({ uri }: { uri: string }) {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = true;
    p.play();
  });
  return (
    <VideoView
      player={player}
      style={StyleSheet.absoluteFill}
      contentFit="contain"
      nativeControls={false}
    />
  );
}

const styles = themedStyles(() => ({
  backdrop: { backgroundColor: '#000' },
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  close: {
    position: 'absolute',
    right: Spacing.three,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  captionWrap: {
    position: 'absolute',
    left: Spacing.four,
    right: Spacing.four,
    alignItems: 'center',
  },
  caption: {
    color: '#fff',
    fontWeight: '600',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: Radius.pill,
    backgroundColor: Colors.overlay,
    overflow: 'hidden',
  },
}));
