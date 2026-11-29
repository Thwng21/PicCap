import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { Colors } from '@/constants/theme';
import { themedStyles } from '@/lib/themed-styles';

type Point = { x: number; y: number };

/** A soft coloured light that drifts between two spots and breathes, forever. */
function Blob({
  colors,
  size,
  from,
  to,
  duration,
  opacity,
}: {
  colors: readonly [string, string];
  size: number;
  /** Where it drifts between, as fractions of the screen. */
  from: Point;
  to: Point;
  duration: number;
  opacity: number;
}) {
  const { width, height } = useWindowDimensions();
  const t = useSharedValue(0);

  useEffect(() => {
    t.set(withRepeat(withTiming(1, { duration, easing: Easing.inOut(Easing.sin) }), -1, true));
  }, [t, duration]);

  const style = useAnimatedStyle(() => {
    const p = t.get();
    return {
      transform: [
        { translateX: (from.x + (to.x - from.x) * p) * width },
        { translateY: (from.y + (to.y - from.y) * p) * height },
        { scale: 0.9 + 0.2 * p },
        { rotate: `${p * 40}deg` },
      ],
    };
  });

  return (
    <Animated.View
      style={[styles.blob, { width: size, height: size, borderRadius: size / 2, opacity }, style]}>
      <LinearGradient
        colors={colors}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
    </Animated.View>
  );
}

/**
 * The moving background of the welcome and sign-in screens: brand-coloured lights
 * drifting under a heavy blur, fading into the app's near-black at the bottom.
 */
export function Aurora({ dim = false }: { /** Calmer, for screens with forms. */ dim?: boolean }) {
  const { width } = useWindowDimensions();
  const s = Math.max(width, 420);
  const o = dim ? 0.45 : 0.75;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Blob
        colors={['#FF5C7A', '#FF8A5C']}
        size={s * 0.95}
        from={{ x: -0.35, y: -0.2 }}
        to={{ x: 0.05, y: -0.05 }}
        duration={9000}
        opacity={o}
      />
      <Blob
        colors={['#A66BFF', '#6B7BFF']}
        size={s * 0.85}
        from={{ x: 0.55, y: -0.05 }}
        to={{ x: 0.25, y: 0.18 }}
        duration={11000}
        opacity={o * 0.85}
      />
      <Blob
        colors={['#FFD25C', '#FF5C7A']}
        size={s * 0.6}
        from={{ x: 0.1, y: 0.42 }}
        to={{ x: 0.5, y: 0.3 }}
        duration={13000}
        opacity={o * 0.5}
      />
      <BlurView intensity={100} tint="dark" style={StyleSheet.absoluteFill} />
      <LinearGradient
        colors={['rgba(11,11,15,0.1)', 'rgba(11,11,15,0.55)', Colors.background]}
        locations={[0, 0.55, 0.9]}
        style={StyleSheet.absoluteFill}
      />
    </View>
  );
}

const styles = themedStyles(() => ({
  blob: { position: 'absolute', top: 0, left: 0, overflow: 'hidden' },
}));
