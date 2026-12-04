import { useEffect, useState } from 'react';
import { Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { Colors, Radius, Spacing } from '@/constants/theme';
import type { CaptionStyle } from '@/lib/types';
import { themedStyles } from '@/lib/themed-styles';

const RAINBOW = ['#ff5c7a', '#ffb347', '#ffe27a', '#6cdc8a', '#4fa3ff', '#b07dff'];

/**
 * A caption pill: its icon, its text (or palette), and its animation. Used on the
 * capture screen and everywhere a moment is shown, so friends see the same effect.
 */
export function CaptionBadge({
  text,
  style,
  containerStyle,
  animated = true,
}: {
  text: string;
  style: CaptionStyle | null | undefined;
  containerStyle?: StyleProp<ViewStyle>;
  /** False while off screen: the effect holds still (no timers, no frames). */
  animated?: boolean;
}) {
  const effect = style?.effect ?? 'none';
  const t = useSharedValue(0);

  useEffect(() => {
    // Rainbow and typewriter run on JS timers; the others animate numbers on the UI thread.
    if (!animated || effect === 'none' || effect === 'typewriter' || effect === 'rainbow') {
      cancelAnimation(t);
      return;
    }
    const duration = effect === 'wave' ? 1400 : 900;
    t.set(0);
    t.set(
      effect === 'wave'
        ? withRepeat(withTiming(1, { duration, easing: Easing.linear }), -1)
        : withRepeat(
            withSequence(
              withTiming(1, { duration, easing: Easing.inOut(Easing.quad) }),
              withTiming(0, { duration, easing: Easing.inOut(Easing.quad) }),
            ),
            -1,
          ),
    );
  }, [effect, t, animated]);

  const pillStyle = useAnimatedStyle(() => {
    if (effect === 'bounce') {
      return { transform: [{ translateY: -5 * t.get() }, { scale: 1 + 0.05 * t.get() }] };
    }
    if (effect === 'glow') {
      return {
        // Numbers only: animating colours on the UI thread can crash iOS (new architecture).
        shadowOpacity: 0.35 + 0.55 * t.get(),
        shadowRadius: 6 + 10 * t.get(),
      };
    }
    return {};
  });

  const isColors = style?.kind === 'colors' && !!style.colors?.length;

  return (
    <Animated.View
      style={[styles.pill, effect === 'glow' && styles.glow, pillStyle, containerStyle]}
      pointerEvents="none">
      {!!style?.icon && <Text style={styles.icon}>{style.icon}</Text>}
      {isColors ? (
        <View style={styles.swatches}>
          {style.colors!.map((c) => (
            <View key={c} style={[styles.swatch, { backgroundColor: c }]} />
          ))}
        </View>
      ) : effect === 'wave' ? (
        <WaveText text={text} t={t} />
      ) : effect === 'typewriter' ? (
        <TypewriterText text={text} animated={animated} />
      ) : effect === 'rainbow' ? (
        <RainbowText text={text} animated={animated} />
      ) : (
        <Text style={styles.text} numberOfLines={2}>
          {text}
        </Text>
      )}
    </Animated.View>
  );
}

/** Each letter rides a sine wave a little behind the one before it. */
function WaveText({ text, t }: { text: string; t: SharedValue<number> }) {
  return (
    <View style={styles.wave}>
      {Array.from(text).map((ch, i) => (
        <WaveChar key={i} ch={ch} index={i} t={t} />
      ))}
    </View>
  );
}

function WaveChar({ ch, index, t }: { ch: string; index: number; t: SharedValue<number> }) {
  const style = useAnimatedStyle(() => ({
    transform: [{ translateY: Math.sin(t.get() * Math.PI * 2 - index * 0.45) * 3.5 }],
  }));
  return <Animated.Text style={[styles.text, style]}>{ch === ' ' ? ' ' : ch}</Animated.Text>;
}

/**
 * Each letter a colour of the rainbow, the colours flowing along the text. Driven by a
 * JS timer with plain styles: no animated text colour, which crashes on iOS.
 */
function RainbowText({ text, animated }: { text: string; animated: boolean }) {
  const [offset, setOffset] = useState(0);
  useEffect(() => {
    if (!animated) return;
    const t = setInterval(() => setOffset((o) => (o + 1) % RAINBOW.length), 140);
    return () => clearInterval(t);
  }, [animated]);
  return (
    <Text style={styles.text} numberOfLines={2}>
      {Array.from(text).map((ch, i) => (
        <Text key={i} style={{ color: RAINBOW[(i + RAINBOW.length - offset) % RAINBOW.length] }}>
          {ch}
        </Text>
      ))}
    </Text>
  );
}

/** Types itself out, holds, then starts again. */
function TypewriterText({ text, animated }: { text: string; animated: boolean }) {
  const chars = Array.from(text);
  const [step, setShown] = useState(0);
  // Still: the whole text.
  const shown = animated ? step : chars.length;
  useEffect(() => {
    if (!animated) return;
    const done = shown >= chars.length;
    const t = setTimeout(() => setShown(done ? 0 : shown + 1), done ? 1600 : 85);
    return () => clearTimeout(t);
  }, [shown, chars.length, animated]);
  return (
    <Text style={styles.text} numberOfLines={2}>
      {chars.slice(0, shown).join('')}
      <Text style={{ color: Colors.accent }}>▍</Text>
    </Text>
  );
}

const styles = themedStyles(() => ({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    maxWidth: '100%',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: Radius.pill,
    backgroundColor: Colors.overlay,
  },
  glow: {
    borderWidth: 1.5,
    borderColor: '#ff9fb8',
    shadowColor: '#ff5c7a',
    shadowOffset: { width: 0, height: 0 },
  },
  icon: { fontSize: 16 },
  text: { color: '#fff', fontSize: 16, fontWeight: '700', flexShrink: 1 },
  wave: { flexDirection: 'row', flexWrap: 'wrap', flexShrink: 1 },
  swatches: { flexDirection: 'row', gap: 6 },
  swatch: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.85)',
  },
}));
