import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { Colors, Spacing } from '@/constants/theme';
import { mix } from '@/constants/themes';
import { themedStyles } from '@/lib/themed-styles';

/** One loop: aim, snap snap, the photo pops out, the timeline fills. */
const LOOP_MS = 2600;
const THUMBS = 5;

/** 1 at `at`, falling to 0 within `width` either side: a quick flash. */
const blip = (t: number, at: number, width = 0.035) => {
  'worklet';
  return Math.max(0, 1 - Math.abs(t - at) / width);
};

/**
 * PicCap's loading animation, for anything that takes a moment: a little camera wobbles
 * as it aims, snaps twice ("tách tách") with a flash, a square photo pops out of it and
 * a row of moments fills in underneath, like the timeline. Shows only after `delay` ms,
 * so a quick load doesn't flash it.
 */
export function PicLoader({
  label = 'Đang tải',
  delay = 250,
  compact = false,
}: {
  label?: string;
  delay?: number;
  /** Smaller, for inside a sheet or a list. */
  compact?: boolean;
}) {
  const [shown, setShown] = useState(delay <= 0);
  useEffect(() => {
    if (delay <= 0) return;
    const t = setTimeout(() => setShown(true), delay);
    return () => clearTimeout(t);
  }, [delay]);

  const t = useSharedValue(0);
  useEffect(() => {
    if (!shown) return;
    t.set(withRepeat(withTiming(1, { duration: LOOP_MS, easing: Easing.linear }), -1));
  }, [shown, t]);

  if (!shown) return <View style={styles.root} />;
  const k = compact ? 0.72 : 1;
  return (
    <View style={styles.root} accessibilityRole="progressbar" accessibilityLabel={label}>
      <View style={{ transform: [{ scale: k }], alignItems: 'center' }}>
        <View style={styles.stage}>
          <Photo t={t} />
          <Camera t={t} />
        </View>
        <Timeline t={t} />
      </View>
      <Label text={label} />
    </View>
  );
}

function Camera({ t }: { t: SharedValue<number> }) {
  // Wobbles while aiming, steadies for the shots, a little kick at each snap.
  const body = useAnimatedStyle(() => {
    const p = t.get();
    const aim = p < 0.3 ? Math.sin((p / 0.3) * Math.PI * 3) * 9 * (1 - p / 0.3) : 0;
    const kick = blip(p, 0.34, 0.03) + blip(p, 0.44, 0.03);
    return { transform: [{ rotate: `${aim}deg` }, { scale: 1 - kick * 0.06 }] };
  });
  const lens = useAnimatedStyle(() => {
    const p = t.get();
    return { transform: [{ scale: 1 - 0.35 * (blip(p, 0.34) + blip(p, 0.44)) }] };
  });
  const flash = useAnimatedStyle(() => {
    const p = t.get();
    const f = Math.max(blip(p, 0.345, 0.04), blip(p, 0.445, 0.04));
    return { opacity: f, transform: [{ scale: 0.7 + 0.5 * f }] };
  });
  const sparkle = useAnimatedStyle(() => {
    const p = t.get();
    const f = Math.max(blip(p, 0.35, 0.05), blip(p, 0.45, 0.05));
    return { opacity: f, transform: [{ scale: 0.4 + 0.9 * f }, { rotate: `${f * 40}deg` }] };
  });
  return (
    <>
      {/* The flash: soft rings of light, and a sparkle off the corner. */}
      <Animated.View pointerEvents="none" style={[styles.flash, flash]}>
        <View style={[styles.glow, { width: 150, height: 150, opacity: 0.08 }]} />
        <View style={[styles.glow, { width: 110, height: 110, opacity: 0.12 }]} />
        <View style={[styles.glow, { width: 74, height: 74, opacity: 0.2 }]} />
      </Animated.View>
      <Animated.Text pointerEvents="none" style={[styles.sparkle, sparkle]}>
        ✨
      </Animated.Text>
      <Animated.View style={[styles.camera, body]}>
        <View style={styles.cameraTop} />
        <LinearGradient
          colors={[Colors.accent, mix(Colors.accent, '#A66BFF', 0.45)]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.cameraBody}>
          <View style={styles.cameraLight} />
          <View style={styles.lensRing}>
            <Animated.View style={[styles.lens, lens]}>
              <View style={styles.lensShine} />
            </Animated.View>
          </View>
        </LinearGradient>
      </Animated.View>
    </>
  );
}

/** The photo that pops up out of the camera after the snaps. */
function Photo({ t }: { t: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    const p = t.get();
    const out = interpolate(p, [0.48, 0.64], [0, 1], 'clamp');
    const fade = interpolate(p, [0.9, 1], [1, 0], 'clamp');
    // A small overshoot as it lands.
    const settle = 1 + 0.08 * Math.sin(Math.min(1, Math.max(0, (p - 0.62) / 0.12)) * Math.PI);
    return {
      opacity: out * fade,
      transform: [
        { translateY: interpolate(out, [0, 1], [26, -58]) },
        { scale: interpolate(out, [0, 1], [0.35, 1]) * settle },
        { rotate: `${interpolate(out, [0, 1], [0, -6])}deg` },
      ],
    };
  });
  return (
    <Animated.View style={[styles.photo, style]}>
      <LinearGradient
        colors={['#3DD5F3', mix(Colors.accent, '#6B7BFF', 0.5)]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.photoInner}>
        <Text style={{ fontSize: 22 }}>🏞️</Text>
      </LinearGradient>
    </Animated.View>
  );
}

/** A row of little moments appearing one after another, like the history. */
function Timeline({ t }: { t: SharedValue<number> }) {
  return (
    <View style={styles.timeline}>
      <View style={styles.track} />
      {Array.from({ length: THUMBS }, (_, i) => (
        <Thumb key={i} t={t} i={i} />
      ))}
    </View>
  );
}

function Thumb({ t, i }: { t: SharedValue<number>; i: number }) {
  const style = useAnimatedStyle(() => {
    const p = t.get();
    const start = 0.6 + i * 0.055;
    const on = interpolate(p, [start, start + 0.07], [0, 1], 'clamp');
    const fade = interpolate(p, [0.92, 1], [1, 0], 'clamp');
    return {
      opacity: 0.25 + 0.75 * on * fade,
      transform: [{ scale: 0.6 + 0.4 * on }, { translateY: (1 - on) * 6 }],
    };
  });
  const colors = ['#FFB347', '#43E5A0', '#4CC3FF', '#A66BFF', '#FF5C7A'];
  return (
    <Animated.View style={[styles.thumb, { backgroundColor: colors[i % colors.length] }, style]} />
  );
}

/** "Đang tải tin nhắn" and three dots taking turns. */
function Label({ text }: { text: string }) {
  const [dots, setDots] = useState(1);
  useEffect(() => {
    const id = setInterval(() => setDots((d) => (d % 3) + 1), 420);
    return () => clearInterval(id);
  }, []);
  return (
    <Text style={styles.label}>
      {text}
      <Text style={{ color: Colors.accent }}>{'.'.repeat(dots)}</Text>
      <Text style={{ opacity: 0 }}>{'.'.repeat(3 - dots)}</Text>
    </Text>
  );
}

const styles = themedStyles(() => ({
  root: {
    flex: 1,
    minHeight: 220,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
    padding: Spacing.four,
  },
  stage: { width: 160, height: 150, alignItems: 'center', justifyContent: 'flex-end' },
  flash: {
    position: 'absolute',
    bottom: -45,
    width: 150,
    height: 150,
    alignItems: 'center',
    justifyContent: 'center',
  },
  glow: { position: 'absolute', borderRadius: 999, backgroundColor: '#FFFFFF' },
  sparkle: { position: 'absolute', bottom: 46, right: 30, fontSize: 22 },
  camera: { alignItems: 'center' },
  cameraTop: {
    width: 26,
    height: 8,
    marginBottom: -1,
    borderTopLeftRadius: 5,
    borderTopRightRadius: 5,
    backgroundColor: mix(Colors.accent, '#000000', 0.25),
  },
  cameraBody: {
    width: 78,
    height: 54,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cameraLight: {
    position: 'absolute',
    top: 8,
    left: 9,
    width: 10,
    height: 6,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.85)',
  },
  lensRing: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  lens: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#1B1B24',
  },
  lensShine: {
    position: 'absolute',
    top: 4,
    left: 5,
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.7)',
  },
  photo: {
    position: 'absolute',
    bottom: 30,
    width: 62,
    height: 62,
    padding: 4,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 6 },
  },
  photoInner: { flex: 1, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  timeline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: Spacing.three,
  },
  track: {
    position: 'absolute',
    left: 4,
    right: 4,
    height: 2,
    borderRadius: 1,
    backgroundColor: Colors.border,
  },
  thumb: { width: 18, height: 18, borderRadius: 5 },
  label: { color: Colors.textSecondary, fontSize: 14, fontWeight: '600' },
}));
