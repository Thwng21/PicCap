import { LinearGradient } from 'expo-linear-gradient';
import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { Gradients } from '@/constants/theme';
import { themedStyles } from '@/lib/themed-styles';

/**
 * PicCap's mark: a rounded camera frame on the brand gradient, with a little
 * shutter dot that blinks now and then, and a soft glow behind it.
 */
export function LogoMark({ size = 56, animated = true }: { size?: number; animated?: boolean }) {
  const blink = useSharedValue(1);
  const glow = useSharedValue(0);

  useEffect(() => {
    if (!animated) return;
    blink.set(
      withRepeat(
        withSequence(
          withDelay(2600, withTiming(0.2, { duration: 120 })),
          withTiming(1, { duration: 180 }),
        ),
        -1,
      ),
    );
    glow.set(
      withRepeat(withTiming(1, { duration: 2400, easing: Easing.inOut(Easing.sin) }), -1, true),
    );
  }, [animated, blink, glow]);

  const dot = useAnimatedStyle(() => ({
    opacity: blink.get(),
    transform: [{ scale: blink.get() }],
  }));
  const halo = useAnimatedStyle(() => ({
    opacity: 0.35 + glow.get() * 0.35,
    transform: [{ scale: 1.05 + glow.get() * 0.15 }],
  }));

  const r = size * 0.32;
  return (
    <View style={{ width: size, height: size }}>
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          { borderRadius: r, backgroundColor: Gradients.brand[0] },
          styles.halo,
          halo,
        ]}
      />
      <LinearGradient
        colors={Gradients.brand}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.mark, { borderRadius: r }]}>
        <View
          style={[
            styles.frame,
            {
              width: size * 0.48,
              height: size * 0.48,
              borderRadius: size * 0.16,
              borderWidth: Math.max(3, size * 0.075),
            },
          ]}>
          <Animated.View
            style={[
              { width: size * 0.1, height: size * 0.1, borderRadius: size * 0.05 },
              styles.dot,
              dot,
            ]}
          />
        </View>
      </LinearGradient>
    </View>
  );
}

/** "PicCap" with the "Cap" in the brand colour. */
export function Wordmark({ size = 28 }: { size?: number }) {
  return (
    <Text style={[styles.word, { fontSize: size, letterSpacing: -size * 0.04 }]}>
      Pic<Text style={{ color: Gradients.brand[0] }}>Cap</Text>
    </Text>
  );
}

const styles = themedStyles(() => ({
  halo: { shadowColor: '#FF5C7A', shadowOpacity: 0.9, shadowRadius: 24 },
  mark: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  frame: { borderColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  dot: { backgroundColor: '#fff' },
  word: { color: '#fff', fontWeight: '800' },
}));
