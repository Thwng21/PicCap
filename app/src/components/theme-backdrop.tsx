import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, Pattern, Rect } from 'react-native-svg';

import { Theme } from '@/constants/theme';
import {
  EMOJI_PATTERNS,
  mix,
  withAlpha,
  type EmojiPatternSpec,
  type ThemeChoice,
} from '@/constants/themes';

/**
 * The app's background: the theme's colour and its pattern (glow, aurora, dots, stars,
 * waves). Drawn once behind every screen; screens leave their own background clear.
 * `theme` previews another choice (the appearance screen).
 */
export function ThemeBackdrop({
  theme = Theme,
  still = false,
}: {
  theme?: ThemeChoice;
  /** Nothing moving (small previews: many on screen at once). */
  still?: boolean;
}) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (width !== size.width || height !== size.height) setSize({ width, height });
  };
  return (
    <View
      pointerEvents="none"
      onLayout={onLayout}
      style={[StyleSheet.absoluteFill, { backgroundColor: theme.background, overflow: 'hidden' }]}>
      {size.width > 0 && (
        <Pattern_ theme={theme} width={size.width} height={size.height} still={still} />
      )}
    </View>
  );
}

function Pattern_({
  theme,
  width,
  height,
  still,
}: {
  theme: ThemeChoice;
  width: number;
  height: number;
  still: boolean;
}) {
  const emoji = EMOJI_PATTERNS[theme.pattern];
  if (emoji) return <EmojiPattern spec={emoji} width={width} height={height} still={still} />;
  const { background: bg, accent } = theme;
  switch (theme.pattern) {
    case 'glow':
      return (
        <>
          <LinearGradient
            colors={[withAlpha(accent, 0.3), withAlpha(accent, 0.08), withAlpha(accent, 0)]}
            locations={[0, 0.3, 0.6]}
            style={StyleSheet.absoluteFill}
          />
          <LinearGradient
            colors={[withAlpha(accent, 0), withAlpha(mix(accent, '#6B7BFF', 0.5), 0.12)]}
            start={{ x: 0, y: 0.6 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
        </>
      );
    case 'aurora':
      return <AuroraPattern accent={accent} bg={bg} width={width} height={height} />;
    case 'dots':
      return (
        <Svg width={width} height={height}>
          <Defs>
            <Pattern id="dots" width={22} height={22} patternUnits="userSpaceOnUse">
              <Circle cx={11} cy={11} r={1.3} fill="rgba(255,255,255,0.11)" />
            </Pattern>
          </Defs>
          <Rect width={width} height={height} fill="url(#dots)" />
          <Rect width={width} height={height} fill={withAlpha(accent, 0.035)} />
        </Svg>
      );
    case 'stars':
      return <Stars width={width} height={height} accent={accent} />;
    case 'waves':
      return (
        <LinearGradient
          colors={[mix(bg, accent, 0.22), bg, mix(bg, mix(accent, '#6B7BFF', 0.6), 0.16)]}
          locations={[0, 0.5, 1]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
      );
    default:
      return null;
  }
}

/** Three lights in the accent's family drifting under a blur. */
function AuroraPattern({
  accent,
  bg,
  width,
  height,
}: {
  accent: string;
  bg: string;
  width: number;
  height: number;
}) {
  const s = Math.max(width, height) * 0.75;
  return (
    <>
      <Blob
        color={accent}
        size={s}
        from={[-0.3, -0.15]}
        to={[0.1, 0.0]}
        w={width}
        h={height}
        ms={11000}
      />
      <Blob
        color={mix(accent, '#6B7BFF', 0.55)}
        size={s * 0.9}
        from={[0.55, 0.15]}
        to={[0.2, 0.35]}
        w={width}
        h={height}
        ms={13000}
      />
      <Blob
        color={mix(accent, '#FFD25C', 0.5)}
        size={s * 0.7}
        from={[0.0, 0.7]}
        to={[0.4, 0.55]}
        w={width}
        h={height}
        ms={15000}
      />
      <BlurView intensity={90} tint="dark" style={StyleSheet.absoluteFill} />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: withAlpha(bg, 0.45) }]} />
    </>
  );
}

function Blob({
  color,
  size,
  from,
  to,
  w,
  h,
  ms,
}: {
  color: string;
  size: number;
  from: [number, number];
  to: [number, number];
  w: number;
  h: number;
  ms: number;
}) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.set(withRepeat(withTiming(1, { duration: ms, easing: Easing.inOut(Easing.sin) }), -1, true));
  }, [t, ms]);
  const style = useAnimatedStyle(() => ({
    transform: [
      { translateX: (from[0] + (to[0] - from[0]) * t.get()) * w },
      { translateY: (from[1] + (to[1] - from[1]) * t.get()) * h },
      { scale: 0.9 + 0.2 * t.get() },
    ],
  }));
  return (
    <Animated.View
      style={[
        { position: 'absolute', width: size, height: size, borderRadius: size / 2, opacity: 0.5 },
        { backgroundColor: color },
        style,
      ]}
    />
  );
}

/** The same stars every time (a seeded random), so the sky doesn't change between screens. */
function makeSky(width: number, height: number) {
  let seed = 7;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const count = Math.round((width * height) / 6500);
  return Array.from({ length: count }, (_, i) => ({
    x: rand() * width,
    y: rand() * height,
    r: 0.5 + rand() * 1.3,
    tint: i % 7 === 0,
    twinkle: i % 6 === 0,
    delay: rand() * 3000,
  }));
}

/** A fixed sky, a few of its stars twinkling. */
function Stars({ width, height, accent }: { width: number; height: number; accent: string }) {
  const stars = useMemo(() => makeSky(width, height), [width, height]);
  return (
    <>
      <LinearGradient
        colors={[withAlpha(accent, 0.1), 'transparent']}
        locations={[0, 0.5]}
        style={StyleSheet.absoluteFill}
      />
      {stars.map((s, i) =>
        s.twinkle ? (
          <Twinkle key={i} star={s} color={s.tint ? accent : '#fff'} />
        ) : (
          <View
            key={i}
            style={{
              position: 'absolute',
              left: s.x,
              top: s.y,
              width: s.r * 2,
              height: s.r * 2,
              borderRadius: s.r,
              backgroundColor: s.tint ? accent : '#fff',
              opacity: 0.35 + (s.r / 1.8) * 0.3,
            }}
          />
        ),
      )}
    </>
  );
}

function Twinkle({
  star,
  color,
}: {
  star: { x: number; y: number; r: number; delay: number };
  color: string;
}) {
  const t = useSharedValue(0.2);
  useEffect(() => {
    t.set(withDelay(star.delay, withRepeat(withTiming(1, { duration: 1600 }), -1, true)));
  }, [t, star.delay]);
  const style = useAnimatedStyle(() => ({
    opacity: t.get(),
    transform: [{ scale: 0.7 + t.get() * 0.6 }],
  }));
  const d = star.r * 2 + 1;
  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          left: star.x,
          top: star.y,
          width: d,
          height: d,
          borderRadius: d / 2,
          backgroundColor: color,
          shadowColor: color,
          shadowOpacity: 0.9,
          shadowRadius: 4,
        },
        style,
      ]}
    />
  );
}

/** A seeded random: the same scatter every time for the same pattern and size. */
function seeded(seed: number) {
  let v = seed;
  return () => {
    v = (v * 16807) % 2147483647;
    return (v - 1) / 2147483646;
  };
}

/**
 * Emoji scattered on a loose grid (so they don't clump), faint and tilted; for a
 * falling or rising pattern, a few more drift across the screen, swaying a little.
 */
function EmojiPattern({
  spec,
  width,
  height,
  still,
}: {
  spec: EmojiPatternSpec;
  width: number;
  height: number;
  still: boolean;
}) {
  const scatter = useMemo(() => {
    const rand = seeded(spec.emojis.join('').length * 977 + 13);
    // Smaller previews get bigger cells relative to their size, so they stay airy.
    const cell = Math.max(30, Math.min(92, Math.sqrt((width * height) / 26)));
    const out: { x: number; y: number; size: number; rotate: number; emoji: string; o: number }[] =
      [];
    for (let y = -cell * 0.3; y < height; y += cell)
      for (let x = -cell * 0.3; x < width; x += cell) {
        if (rand() < 0.28) continue;
        out.push({
          x: x + rand() * cell * 0.7,
          y: y + rand() * cell * 0.7,
          size: cell * (0.24 + rand() * 0.16),
          rotate: (rand() - 0.5) * 50,
          emoji: spec.emojis[Math.floor(rand() * spec.emojis.length)],
          o: 0.16 + rand() * 0.14,
        });
      }
    return out;
  }, [spec, width, height]);

  const movers = useMemo(() => {
    if (spec.motion === 'still') return [];
    const rand = seeded(width + height);
    const count = Math.min(14, Math.max(5, Math.round((width * height) / 32000)));
    return Array.from({ length: count }, (_, i) => ({
      x: rand() * width,
      size: 16 + rand() * 14,
      ms: 9000 + rand() * 9000,
      delay: rand() * 9000,
      sway: 10 + rand() * 22,
      emoji: spec.emojis[i % spec.emojis.length],
    }));
  }, [spec, width, height]);

  return (
    <>
      {spec.wash && (
        <LinearGradient colors={spec.wash} locations={[0, 0.75]} style={StyleSheet.absoluteFill} />
      )}
      {scatter.map((e, i) => (
        <Text
          key={i}
          style={{
            position: 'absolute',
            left: e.x,
            top: e.y,
            fontSize: e.size,
            opacity: e.o,
            transform: [{ rotate: `${e.rotate}deg` }],
          }}>
          {e.emoji}
        </Text>
      ))}
      {!still &&
        movers.map((m, i) => (
          <Mover key={i} mover={m} height={height} rising={spec.motion === 'rise'} />
        ))}
    </>
  );
}

function Mover({
  mover,
  height,
  rising,
}: {
  mover: { x: number; size: number; ms: number; delay: number; sway: number; emoji: string };
  height: number;
  rising: boolean;
}) {
  const p = useSharedValue(0);
  useEffect(() => {
    p.set(
      withDelay(
        mover.delay,
        withRepeat(withTiming(1, { duration: mover.ms, easing: Easing.linear }), -1),
      ),
    );
  }, [p, mover.delay, mover.ms]);
  const style = useAnimatedStyle(() => {
    const t = p.get();
    const travel = height + mover.size * 3;
    const y = rising ? height + mover.size - t * travel : -mover.size * 2 + t * travel;
    return {
      transform: [
        { translateX: Math.sin(t * Math.PI * 4) * mover.sway },
        { translateY: y },
        { rotate: `${Math.sin(t * Math.PI * 2) * 30}deg` },
      ],
      // Fades in and out at the ends of its trip.
      opacity: Math.min(1, t * 8, (1 - t) * 8) * 0.55,
    };
  });
  return (
    <Animated.Text
      style={[{ position: 'absolute', left: mover.x, top: 0, fontSize: mover.size }, style]}>
      {mover.emoji}
    </Animated.Text>
  );
}
