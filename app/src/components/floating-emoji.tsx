import { useEffect, useState } from 'react';

import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { themedStyles } from '@/lib/themed-styles';

/** An emoji that rises and fades over the photo after you react. */
export function FloatingEmoji({
  id,
  emoji,
  x,
  onDone,
}: {
  id: number;
  emoji: string;
  /** Horizontal start, in px from the left of the photo. */
  x: number;
  /** Must be stable (useCallback): a new function restarts the animation. */
  onDone: (id: number) => void;
}) {
  const progress = useSharedValue(0);
  const [drift] = useState(() => (Math.random() - 0.5) * 80);

  useEffect(() => {
    progress.value = withTiming(1, { duration: 1400, easing: Easing.out(Easing.cubic) }, (done) => {
      if (done) scheduleOnRN(onDone, id);
    });
  }, [progress, onDone, id]);

  const style = useAnimatedStyle(() => ({
    opacity: 1 - progress.value,
    transform: [
      { translateY: -260 * progress.value },
      { translateX: drift * progress.value },
      { scale: 0.6 + progress.value * 0.9 },
    ],
  }));

  return (
    <Animated.Text pointerEvents="none" style={[styles.emoji, { left: x }, style]}>
      {emoji}
    </Animated.Text>
  );
}

const styles = themedStyles(() => ({
  emoji: { position: 'absolute', bottom: 24, fontSize: 44 },
}));
