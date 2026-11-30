import { LinearGradient } from 'expo-linear-gradient';
import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';

import { Colors } from '@/constants/theme';
import { themedStyles } from '@/lib/themed-styles';

/** The logo's own colours: the brand, the same whatever theme is chosen. */
export const LOGO_GRADIENT = ['#FF4D7A', '#FF9A5C'] as const;

const DURATION = 2100;
/** The tile's size on screen; the mark is drawn in a 100-unit box inside it. */
const TILE = 120;
const U = TILE / 100;
/** The lens ring: centre (52, 42), radius 14, as in the app icon. */
const RING_R = 14;
const RING_LEN = 2 * Math.PI * RING_R;
const SPARKLE = 'M76 17 Q76 24 83 24 Q76 24 76 31 Q76 24 69 24 Q76 24 76 17 Z';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** 0 before `a`, 1 after `b`, eased in between. */
const step = (p: number, a: number, b: number) => {
  'worklet';
  const t = Math.min(1, Math.max(0, (p - a) / (b - a)));
  return 1 - Math.pow(1 - t, 3);
};

/** Like `step`, overshooting a little before it settles: a pop. */
const pop = (p: number, a: number, b: number) => {
  'worklet';
  const t = Math.min(1, Math.max(0, (p - a) / (b - a)));
  const c = 1.9;
  return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
};

/**
 * PicCap's opening, played over the first screen when the app starts: the tile pops in,
 * the P draws itself (stem, then the lens ring, then the lens), the flash sparkles with
 * a "tách", the name rises, then the tile zooms through to show the app. A tap skips it.
 */
export function AppIntro({ onDone }: { onDone: () => void }) {
  const reduceMotion = useReducedMotion();
  const p = useSharedValue(0);

  useEffect(() => {
    const finish = (done?: boolean) => {
      'worklet';
      if (done) scheduleOnRN(onDone);
    };
    if (reduceMotion) {
      // Only the ending's fade, without movement.
      p.set(0.82);
      p.set(withTiming(1, { duration: 300 }, finish));
    } else {
      p.set(withTiming(1, { duration: DURATION, easing: Easing.linear }, finish));
    }
  }, [onDone, p, reduceMotion]);

  const skip = () => {
    if (p.get() < 0.82)
      p.set(
        withTiming(1, { duration: 280 }, (done) => {
          'worklet';
          if (done) scheduleOnRN(onDone);
        }),
      );
  };

  const root = useAnimatedStyle(() => ({
    opacity: 1 - step(p.get(), 0.86, 1),
  }));

  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.root, root]}>
      <Pressable style={styles.center} onPress={skip} accessibilityLabel="PicCap">
        <Glow p={p} />
        <Tile p={p} />
        <Wordmark p={p} />
      </Pressable>
      <Flash p={p} />
    </Animated.View>
  );
}

function Tile({ p }: { p: SharedValue<number> }) {
  const tile = useAnimatedStyle(() => {
    const v = p.get();
    const enter = pop(v, 0, 0.24);
    const out = step(v, 0.8, 1);
    return {
      opacity: step(v, 0, 0.08),
      transform: [
        { translateY: -18 * step(v, 0.5, 0.66) },
        { scale: 0.3 + 0.7 * enter + 9 * out * out },
        { rotate: `${-14 * (1 - step(v, 0, 0.3))}deg` },
      ],
    };
  });
  const stem = useAnimatedStyle(() => ({
    transform: [{ scaleY: step(p.get(), 0.14, 0.3) }],
  }));
  const ring = useAnimatedProps(() => ({
    strokeDashoffset: RING_LEN * (1 - step(p.get(), 0.24, 0.44)),
  }));
  const lens = useAnimatedStyle(() => ({
    transform: [{ scale: Math.max(0, pop(p.get(), 0.42, 0.52)) }],
  }));
  const sparkle = useAnimatedStyle(() => {
    const v = p.get();
    const s = Math.max(0, pop(v, 0.48, 0.6));
    return {
      opacity: step(v, 0.48, 0.52),
      transform: [{ scale: s }, { rotate: `${90 * (1 - step(v, 0.48, 0.64))}deg` }],
    };
  });

  return (
    <Animated.View style={[styles.tileWrap, tile]}>
      <LinearGradient
        colors={LOGO_GRADIENT}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.tile}>
        {/* The stem grows up from its foot. */}
        <View style={styles.stemBox}>
          <Animated.View style={[styles.stem, stem]} />
        </View>
        <Svg width={TILE} height={TILE} viewBox="0 0 100 100" style={StyleSheet.absoluteFill}>
          <AnimatedCircle
            cx={52}
            cy={42}
            r={RING_R}
            stroke="#FFFFFF"
            strokeWidth={11}
            strokeLinecap="round"
            fill="none"
            strokeDasharray={`${RING_LEN} ${RING_LEN}`}
            rotation={-90}
            origin="52, 42"
            animatedProps={ring}
          />
        </Svg>
        <Animated.View style={[styles.lens, lens]} />
        <Animated.View style={[StyleSheet.absoluteFill, sparkle]}>
          <Svg width={TILE} height={TILE} viewBox="0 0 100 100">
            <Path d={SPARKLE} fill="#FFFFFF" />
          </Svg>
        </Animated.View>
      </LinearGradient>
    </Animated.View>
  );
}

/** A soft halo of the brand colour behind the tile, breathing out as it lands. */
function Glow({ p }: { p: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    const v = p.get();
    return {
      opacity: 0.45 * step(v, 0.1, 0.4) * (1 - step(v, 0.78, 0.9)),
      transform: [
        { translateY: -18 * step(v, 0.5, 0.66) },
        { scale: 0.6 + 0.6 * step(v, 0.1, 0.6) },
      ],
    };
  });
  return (
    <Animated.View pointerEvents="none" style={[styles.glowBox, style]}>
      <View style={[styles.glow, { width: 300, height: 300, opacity: 0.12 }]} />
      <View style={[styles.glow, { width: 220, height: 220, opacity: 0.18 }]} />
      <View style={[styles.glow, { width: 160, height: 160, opacity: 0.3 }]} />
    </Animated.View>
  );
}

/** The camera's flash: a quick white wash as the sparkle appears. */
function Flash({ p }: { p: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    const v = p.get();
    return { opacity: 0.22 * Math.max(0, 1 - Math.abs(v - 0.5) / 0.05) };
  });
  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.flash, style]} />
  );
}

function Wordmark({ p }: { p: SharedValue<number> }) {
  const name = useAnimatedStyle(() => {
    const v = p.get();
    const t = step(v, 0.52, 0.68);
    return { opacity: t * (1 - step(v, 0.8, 0.9)), transform: [{ translateY: 22 * (1 - t) }] };
  });
  const tagline = useAnimatedStyle(() => {
    const v = p.get();
    const t = step(v, 0.6, 0.74);
    return { opacity: t * (1 - step(v, 0.8, 0.9)), transform: [{ translateY: 14 * (1 - t) }] };
  });
  return (
    <View style={styles.words}>
      <Animated.View style={name}>
        <Text style={styles.name}>
          Pic<Text style={styles.nameAccent}>Cap</Text>
        </Text>
      </Animated.View>
      <Animated.Text style={[styles.tagline, tagline]}>
        Khoảnh khắc, gửi ngay cho bạn thân
      </Animated.Text>
    </View>
  );
}

const styles = themedStyles(() => ({
  root: { backgroundColor: Colors.background, zIndex: 100 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  tileWrap: {
    width: TILE,
    height: TILE,
    borderRadius: TILE * 0.235,
    shadowColor: LOGO_GRADIENT[0],
    shadowOpacity: 0.55,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 10 },
  },
  tile: { flex: 1, borderRadius: TILE * 0.235, overflow: 'hidden' },
  // Stem: x 28.5..39.5, y 22.5..77.5 in the 100-unit box.
  stemBox: {
    position: 'absolute',
    left: 28.5 * U,
    top: 22.5 * U,
    width: 11 * U,
    height: 55 * U,
    justifyContent: 'flex-end',
  },
  stem: {
    width: 11 * U,
    height: 55 * U,
    borderRadius: 5.5 * U,
    backgroundColor: '#FFFFFF',
    transformOrigin: 'bottom',
  },
  lens: {
    position: 'absolute',
    left: 48 * U,
    top: 38 * U,
    width: 8 * U,
    height: 8 * U,
    borderRadius: 4 * U,
    backgroundColor: '#FFFFFF',
  },
  glowBox: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  glow: { position: 'absolute', borderRadius: 999, backgroundColor: LOGO_GRADIENT[0] },
  flash: { backgroundColor: '#FFFFFF' },
  words: { position: 'absolute', top: '50%', marginTop: TILE / 2 + 6, alignItems: 'center' },
  name: { color: '#FFFFFF', fontSize: 36, fontWeight: '800', letterSpacing: -0.8 },
  nameAccent: { color: LOGO_GRADIENT[1] },
  tagline: { color: Colors.textSecondary, fontSize: 14, marginTop: 6 },
}));
