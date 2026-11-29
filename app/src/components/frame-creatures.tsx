import { useEffect, useId, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedProps,
  useAnimatedReaction,
  useDerivedValue,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Stop } from 'react-native-svg';

import { pointAt, polyline, trailPoints } from '@/lib/frame-path';

const AnimatedPath = Animated.createAnimatedComponent(Path);

type PathProps = Omit<React.ComponentProps<typeof Path>, 'd'>;

/**
 * An SVG path whose shape is worked out each frame of an animation. On phones the shape
 * goes straight to the native view on the UI thread; on the web (where that isn't
 * supported for SVG) it comes back to React as state.
 */
function LivePath(props: PathProps & { d: SharedValue<string> }) {
  return Platform.OS === 'web' ? <WebPath {...props} /> : <NativePath {...props} />;
}

function NativePath({ d, ...rest }: PathProps & { d: SharedValue<string> }) {
  const animatedProps = useAnimatedProps(() => ({ d: d.get() }));
  return <AnimatedPath {...rest} animatedProps={animatedProps} />;
}

function WebPath({ d, ...rest }: PathProps & { d: SharedValue<string> }) {
  const [shape, setShape] = useState(d.get());
  useAnimatedReaction(
    () => d.get(),
    (next) => scheduleOnRN(setShape, next),
  );
  return <Path {...rest} d={shape} />;
}

/** The frame's inner track that creatures follow. */
export interface Track {
  side: number;
  radius: number;
  inset: number;
  length: number;
}

const TAU = Math.PI * 2;

// ─── Serpents: a dragon or a snake, its whole body drawn along the frame ────────────

const PALETTES = {
  dragon: {
    body: ['#FFD54A', '#FF9F1C', '#E8202A'],
    outline: '#6E1406',
    scales: '#FFF1B8',
    belly: '#FFF4D6',
    spikes: '#D7261E',
    claws: '#7A1F0A',
    tail: ['#FF3D00', '#FFB347', '#FFE27A'],
  },
  snake: {
    body: ['#B8F25C', '#2ED67A', '#0F7A3C'],
    outline: '#0B3D1E',
    scales: '#0F5A2C',
    belly: '#E8F7C8',
    spikes: '#0F5A2C',
    claws: '#0B3D1E',
    tail: ['#2ED67A', '#0F7A3C', '#0F7A3C'],
  },
} as const;

/**
 * A dragon (or a snake) slithering around the frame: a body that narrows to the tail,
 * scales, a pale belly, spikes along the back, clawed legs and a flame of a tail for the
 * dragon; a drawn head in front. The body waves as it goes.
 */
export function Serpent({
  kind,
  lap,
  track,
  size,
}: {
  kind: 'dragon' | 'snake';
  lap: SharedValue<number>;
  track: Track;
  size: number;
}) {
  const pal = PALETTES[kind];
  const gid = `s${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const W = Math.min(22, Math.max(8, size * (kind === 'dragon' ? 0.075 : 0.06)));
  const bodyLength = track.length * (kind === 'dragon' ? 0.46 : 0.32);
  const N = 44;
  const { side, radius, inset, length } = track;
  const dragon = kind === 'dragon';

  /** The body's centre line, waving, from head (index 0) to tail. */
  const spine = (at: number) => {
    'worklet';
    const head = at * length;
    const pts = trailPoints(head, bodyLength, N, side, radius, inset);
    const phase = at * TAU * 10;
    return pts.map((p) => {
      const wave = Math.sin(p.u * TAU * 2.2 - phase) * W * 0.55 * (0.25 + 0.75 * p.u);
      return { ...p, x: p.x + p.nx * wave, y: p.y + p.ny * wave };
    });
  };

  // Three overlapping strokes of the body, shorter and wider toward the head: a taper.
  const full = useDerivedValue(() => polyline(spine(lap.get())));
  const mid = useDerivedValue(() => polyline(spine(lap.get()).slice(0, Math.round(N * 0.68))));
  const neck = useDerivedValue(() => polyline(spine(lap.get()).slice(0, Math.round(N * 0.36))));

  const belly = useDerivedValue(() => {
    const pts = spine(lap.get()).slice(1, Math.round(N * 0.82));
    return polyline(
      pts.map((p) => ({
        x: p.x + p.nx * W * 0.26 * (1 - p.u * 0.6),
        y: p.y + p.ny * W * 0.26 * (1 - p.u * 0.6),
      })),
    );
  });

  const scales = useDerivedValue(() => polyline(spine(lap.get()).slice(0, Math.round(N * 0.9))));

  /** Spikes along the back (the outside of the frame). */
  const spikes = useDerivedValue(() => {
    const pts = spine(lap.get());
    let d = '';
    for (let i = 3; i < N - 4; i += 2) {
      const p = pts[i];
      const h = W * (dragon ? 0.62 : 0.28) * (1 - p.u * 0.55);
      const half = W * 0.2;
      const bx = p.x - p.nx * W * 0.42;
      const by = p.y - p.ny * W * 0.42;
      d += `M${(bx - p.tx * half).toFixed(1)} ${(by - p.ty * half).toFixed(1)}`;
      d += `L${(bx - p.nx * h + p.tx * half * 0.6).toFixed(1)} ${(by - p.ny * h + p.ty * half * 0.6).toFixed(1)}`;
      d += `L${(bx + p.tx * half).toFixed(1)} ${(by + p.ty * half).toFixed(1)}Z`;
    }
    return d;
  });

  /** Four legs with three claws each (dragon). */
  const legs = useDerivedValue(() => {
    if (!dragon) return '';
    const pts = spine(lap.get());
    let d = '';
    const step = Math.sin(lap.get() * TAU * 14);
    for (const [at, side_, swing] of [
      [0.2, 1, 1],
      [0.24, -1, -1],
      [0.58, 1, -1],
      [0.62, -1, 1],
    ] as const) {
      const p = pts[Math.round(at * (N - 1))];
      const w = W * (1 - at * 0.5);
      const sx = p.x + p.nx * side_ * w * 0.4;
      const sy = p.y + p.ny * side_ * w * 0.4;
      // Thigh, then the foot reaching forward and back as it walks.
      const kx = sx + p.nx * side_ * w * 0.55 + p.tx * w * 0.35 * swing * step;
      const ky = sy + p.ny * side_ * w * 0.55 + p.ty * w * 0.35 * swing * step;
      const fx = kx + p.tx * w * 0.35;
      const fy = ky + p.ty * w * 0.35;
      d += `M${sx.toFixed(1)} ${sy.toFixed(1)}L${kx.toFixed(1)} ${ky.toFixed(1)}L${fx.toFixed(1)} ${fy.toFixed(1)}`;
      for (const spread of [-0.5, 0, 0.5]) {
        const cx = fx + (p.tx + p.nx * side_ * spread) * w * 0.28;
        const cy = fy + (p.ty + p.ny * side_ * spread) * w * 0.28;
        d += `M${fx.toFixed(1)} ${fy.toFixed(1)}L${cx.toFixed(1)} ${cy.toFixed(1)}`;
      }
    }
    return d;
  });

  /** A flame of a tail (dragon) or a point (snake). */
  const tail = useDerivedValue(() => {
    const pts = spine(lap.get());
    const p = pts[N - 1];
    const flick = Math.sin(lap.get() * TAU * 12);
    const L = W * (dragon ? 1.5 : 0.8);
    let d = '';
    for (const fan of dragon ? [-0.9, -0.3, 0.35, 0.9] : [0]) {
      const ang = Math.atan2(-p.ty, -p.tx) + fan * 0.55 + flick * 0.12;
      const tipx = p.x + Math.cos(ang) * L * (1 - Math.abs(fan) * 0.25);
      const tipy = p.y + Math.sin(ang) * L * (1 - Math.abs(fan) * 0.25);
      d += `M${(p.x + p.nx * W * 0.2).toFixed(1)} ${(p.y + p.ny * W * 0.2).toFixed(1)}`;
      d += `Q${((p.x + tipx) / 2 + p.nx * W * 0.4 * fan).toFixed(1)} ${((p.y + tipy) / 2 + p.ny * W * 0.4 * fan).toFixed(1)} ${tipx.toFixed(1)} ${tipy.toFixed(1)}`;
      d += `L${(p.x - p.nx * W * 0.2).toFixed(1)} ${(p.y - p.ny * W * 0.2).toFixed(1)}Z`;
    }
    return d;
  });

  return (
    <>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill} pointerEvents="none">
        <Defs>
          <LinearGradient id={`${gid}b`} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={pal.body[0]} />
            <Stop offset="0.5" stopColor={pal.body[1]} />
            <Stop offset="1" stopColor={pal.body[2]} />
          </LinearGradient>
          <LinearGradient id={`${gid}t`} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={pal.tail[0]} />
            <Stop offset="0.5" stopColor={pal.tail[1]} />
            <Stop offset="1" stopColor={pal.tail[2]} />
          </LinearGradient>
        </Defs>
        <LivePath d={tail} fill={`url(#${gid}t)`} stroke={pal.outline} strokeWidth={1} />
        <LivePath d={spikes} fill={pal.spikes} stroke={pal.outline} strokeWidth={0.8} />
        <LivePath
          d={legs}
          fill="none"
          stroke={pal.claws}
          strokeWidth={Math.max(1.6, W * 0.16)}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Outline, then the body, a little narrower: a dark edge all round. */}
        <LivePath
          d={full}
          fill="none"
          stroke={pal.outline}
          strokeWidth={W * 0.5 + 2.4}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <LivePath
          d={mid}
          fill="none"
          stroke={pal.outline}
          strokeWidth={W * 0.78 + 2.4}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <LivePath
          d={neck}
          fill="none"
          stroke={pal.outline}
          strokeWidth={W + 2.4}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <LivePath
          d={full}
          fill="none"
          stroke={`url(#${gid}b)`}
          strokeWidth={W * 0.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <LivePath
          d={mid}
          fill="none"
          stroke={`url(#${gid}b)`}
          strokeWidth={W * 0.78}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <LivePath
          d={neck}
          fill="none"
          stroke={`url(#${gid}b)`}
          strokeWidth={W}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Scales: rows of little arcs along the back. */}
        <LivePath
          d={scales}
          fill="none"
          stroke={pal.scales}
          strokeOpacity={dragon ? 0.75 : 0.55}
          strokeWidth={W * 0.34}
          strokeDasharray={`${(W * 0.22).toFixed(1)} ${(W * 0.32).toFixed(1)}`}
          strokeLinecap="round"
        />
        <LivePath
          d={belly}
          fill="none"
          stroke={pal.belly}
          strokeOpacity={0.9}
          strokeWidth={W * 0.2}
          strokeLinecap="round"
          strokeDasharray={dragon ? `${(W * 0.3).toFixed(1)} ${(W * 0.12).toFixed(1)}` : undefined}
        />
      </Svg>
      <Head kind={kind} lap={lap} track={track} W={W} />
    </>
  );
}

/** The head, turned to where it's going, its neck joined to the body. */
function Head({
  kind,
  lap,
  track,
  W,
}: {
  kind: 'dragon' | 'snake';
  lap: SharedValue<number>;
  track: Track;
  W: number;
}) {
  const dragon = kind === 'dragon';
  const w = W * (dragon ? 3.8 : 2.6);
  const h = w * (dragon ? 0.68 : 0.6);
  const style = useAnimatedStyle(() => {
    const d = lap.get() * track.length;
    const p = pointAt(d, track.side, track.radius, track.inset);
    const a = (p.angle * Math.PI) / 180;
    const tx = Math.cos(a);
    const ty = Math.sin(a);
    // The neck (the drawing's left edge) sits on the body's front.
    const reach = w * 0.38;
    const bob = Math.sin(lap.get() * TAU * 10) * W * 0.12;
    const cx = p.x + tx * reach - ty * bob;
    const cy = p.y + ty * reach + tx * bob;
    return {
      transform: [
        { translateX: cx - w / 2 },
        { translateY: cy - h / 2 },
        { rotate: `${p.angle}deg` },
      ],
    };
  });
  return (
    <Animated.View style={[{ position: 'absolute', left: 0, top: 0, width: w, height: h }, style]}>
      {dragon ? <DragonHead width={w} height={h} /> : <SnakeHead width={w} height={h} />}
    </Animated.View>
  );
}

/** A Chinese dragon's head, facing right: mane, horns, an open jaw, whiskers. */
function DragonHead({ width, height }: { width: number; height: number }) {
  const gid = `h${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  return (
    <Svg width={width} height={height} viewBox="0 0 120 82">
      <Defs>
        <LinearGradient id={`${gid}s`} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#FFE27A" />
          <Stop offset="0.55" stopColor="#FFB020" />
          <Stop offset="1" stopColor="#F2661A" />
        </LinearGradient>
        <LinearGradient id={`${gid}m`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#FF3D00" />
          <Stop offset="1" stopColor="#B3120A" />
        </LinearGradient>
      </Defs>
      {/* Mane: flames behind the head. */}
      <Path
        d="M30 40 C14 30 10 14 24 8 C22 18 30 20 34 16 C32 6 44 0 52 8 C46 12 48 20 56 22 L44 40 Z"
        fill={`url(#${gid}m)`}
      />
      <Path
        d="M30 44 C14 52 10 68 24 76 C22 66 30 64 34 68 C32 78 44 82 52 74 C46 70 48 62 56 60 L44 44 Z"
        fill={`url(#${gid}m)`}
      />
      {/* Horns sweeping back. */}
      <Path
        d="M58 22 C50 12 42 8 28 6"
        stroke="#FFF1C9"
        strokeWidth={5}
        strokeLinecap="round"
        fill="none"
      />
      <Path
        d="M66 21 C62 10 56 4 46 1"
        stroke="#F5DFA0"
        strokeWidth={4}
        strokeLinecap="round"
        fill="none"
      />
      {/* Whiskers trailing back from the snout. */}
      <Path
        d="M106 46 C116 60 100 74 80 78"
        stroke="#FFE27A"
        strokeWidth={2.2}
        fill="none"
        strokeLinecap="round"
      />
      <Path
        d="M104 34 C116 22 102 10 86 8"
        stroke="#FFE27A"
        strokeWidth={2.2}
        fill="none"
        strokeLinecap="round"
      />
      {/* Lower jaw, then the open mouth, then the head over them. */}
      <Path
        d="M44 50 C60 54 80 56 96 54 C104 54 108 58 104 62 C90 66 66 64 48 60 C40 58 38 52 44 50 Z"
        fill={`url(#${gid}s)`}
        stroke="#6E1406"
        strokeWidth={2}
      />
      <Path d="M70 48 C84 48 96 48 110 45 C104 52 90 56 72 54 Z" fill="#7A0F0F" />
      <Path
        d="M80 48 L82 52 L84 48 Z M88 48 L90 52 L92 48 Z M96 47 L98 51 L100 47 Z M82 54 L84 51 L86 55 Z M92 54 L94 51 L96 54 Z"
        fill="#FFFFFF"
      />
      <Path
        d="M30 34 C40 20 66 18 84 24 C98 28 112 30 117 38 C116 44 108 46 98 46 C84 47 66 47 50 50 C38 52 28 46 30 34 Z"
        fill={`url(#${gid}s)`}
        stroke="#6E1406"
        strokeWidth={2}
      />
      {/* Cheek scales and the brow. */}
      <Path
        d="M40 38 q4 -4 8 0 M48 42 q4 -4 8 0 M40 46 q4 -4 8 0"
        stroke="#C25A10"
        strokeWidth={1.6}
        fill="none"
      />
      <Path
        d="M56 26 C64 20 74 22 80 28"
        stroke="#8A1C0A"
        strokeWidth={3.4}
        fill="none"
        strokeLinecap="round"
      />
      {/* Eye with a glint, and the nostril. */}
      <Ellipse
        cx={68}
        cy={33}
        rx={7.5}
        ry={5.5}
        fill="#FFFFFF"
        stroke="#6E1406"
        strokeWidth={1.5}
      />
      <Circle cx={70} cy={33} r={3.4} fill="#C40000" />
      <Circle cx={70.5} cy={33} r={1.8} fill="#111111" />
      <Circle cx={71.6} cy={31.4} r={1.1} fill="#FFFFFF" />
      <Ellipse cx={110} cy={36} rx={2.4} ry={1.6} fill="#6E1406" />
    </Svg>
  );
}

/** A snake's head, facing right, its forked tongue flicking in and out. */
function SnakeHead({ width, height }: { width: number; height: number }) {
  const gid = `n${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const flick = useSharedValue(0);
  useEffect(() => {
    flick.set(
      withRepeat(
        withSequence(
          withTiming(1, { duration: 120 }),
          withTiming(0, { duration: 120 }),
          withTiming(1, { duration: 120 }),
          withTiming(0, { duration: 900 }),
        ),
        -1,
      ),
    );
  }, [flick]);
  const tongue = useAnimatedStyle(() => ({
    opacity: flick.get(),
    transform: [{ translateX: -width * 0.12 * (1 - flick.get()) }],
  }));
  return (
    <View style={{ width, height }}>
      <Animated.View style={[StyleSheet.absoluteFill, tongue]}>
        <Svg width={width} height={height} viewBox="0 0 120 70">
          <Path
            d="M96 37 L114 37 L120 31 M114 37 L120 43"
            stroke="#E8202A"
            strokeWidth={3}
            strokeLinecap="round"
            fill="none"
          />
        </Svg>
      </Animated.View>
      <Svg width={width} height={height} viewBox="0 0 120 70" style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id={`${gid}s`} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#B8F25C" />
            <Stop offset="1" stopColor="#1E9E4E" />
          </LinearGradient>
        </Defs>
        <Path
          d="M14 35 C14 18 44 10 72 16 C94 20 102 30 100 36 C102 42 94 52 72 54 C44 60 14 52 14 35 Z"
          fill={`url(#${gid}s)`}
          stroke="#0B3D1E"
          strokeWidth={2}
        />
        <Path
          d="M40 26 l6 -4 l6 4 l-6 4 Z M56 24 l6 -4 l6 4 l-6 4 Z M40 44 l6 -4 l6 4 l-6 4 Z"
          fill="#0F5A2C"
          opacity={0.7}
        />
        <Ellipse cx={72} cy={27} rx={6} ry={5} fill="#FFE27A" stroke="#0B3D1E" strokeWidth={1.4} />
        <Ellipse cx={73} cy={27} rx={1.6} ry={4} fill="#111111" />
        <Circle cx={92} cy={32} r={1.6} fill="#0B3D1E" />
        <Path d="M78 46 C86 46 94 42 98 38" stroke="#0B3D1E" strokeWidth={1.6} fill="none" />
      </Svg>
    </View>
  );
}

// ─── Ribbons: soft trails behind the other travellers ──────────────────────────────

export type RibbonStyle = 'rainbow' | 'flame' | 'rocket' | 'water';

const RIBBONS: Record<RibbonStyle, { colors: string[]; length: number; wave: number }> = {
  rainbow: {
    colors: ['#FF5C7A', '#FFB347', '#FFE27A', '#43E5A0', '#4CC3FF', '#A66BFF'],
    length: 0.34,
    wave: 0.25,
  },
  flame: { colors: ['#B3120A', '#FF3D00', '#FF8A3D', '#FFE27A'], length: 0.3, wave: 0.5 },
  rocket: { colors: ['#6B7BFF', '#4CC3FF', '#FFFFFF'], length: 0.26, wave: 0.15 },
  water: { colors: ['#90E0EF', '#FFFFFF'], length: 0.24, wave: 0.6 },
};

/**
 * A soft trail behind a traveller: a rainbow (bands side by side), a flame or a rocket's
 * exhaust (layers growing narrower and brighter toward it), or a wake of water.
 */
export function Ribbon({
  kind,
  lap,
  track,
  size,
  lead,
  offset = 0,
}: {
  kind: RibbonStyle;
  lap: SharedValue<number>;
  track: Track;
  size: number;
  /** The traveller's size: the trail starts just behind it. */
  lead: number;
  /** For several travellers: how far back this one is. */
  offset?: number;
}) {
  const spec = RIBBONS[kind];
  return (
    <Svg width={size} height={size} style={StyleSheet.absoluteFill} pointerEvents="none">
      <G>
        {spec.colors.map((color, i) => (
          <RibbonLayer
            key={i}
            kind={kind}
            index={i}
            color={color}
            lap={lap}
            track={track}
            lead={lead}
            offset={offset}
          />
        ))}
      </G>
    </Svg>
  );
}

function RibbonLayer({
  kind,
  index,
  color,
  lap,
  track,
  lead,
  offset,
}: {
  kind: RibbonStyle;
  index: number;
  color: string;
  lap: SharedValue<number>;
  track: Track;
  lead: number;
  offset: number;
}) {
  const spec = RIBBONS[kind];
  const N = 30;
  const layers = spec.colors.length;
  const length = track.length * spec.length;
  const band = Math.max(1.6, lead * 0.12);
  const flat = kind === 'rainbow';
  const { side, radius, inset } = track;
  const props = useDerivedValue(() => {
    const head = lap.get() * track.length - offset - lead * 0.45;
    const pts = trailPoints(head, length, N, side, radius, inset);
    const phase = lap.get() * TAU * 9;
    // A rainbow's bands sit side by side; the others are stacked layers that get
    // shorter toward the bright core.
    const share = flat ? 1 : 1 - index / (layers + 0.6);
    const across = flat ? (index - (layers - 1) / 2) * band : 0;
    const out = pts.slice(0, Math.max(2, Math.round(N * share))).map((p) => {
      const wave = Math.sin(p.u * TAU * 1.6 - phase) * lead * spec.wave * 0.4 * p.u;
      const k = across * (1 - p.u * 0.6) + wave;
      return { x: p.x + p.nx * k, y: p.y + p.ny * k };
    });
    return polyline(out);
  });
  return (
    <LivePath
      d={props}
      fill="none"
      stroke={color}
      strokeWidth={flat ? band : lead * (0.55 - (index / layers) * 0.38)}
      strokeOpacity={flat ? 0.85 : kind === 'water' ? 0.55 : 0.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeDasharray={
        kind === 'water' ? `${(lead * 0.3).toFixed(1)} ${(lead * 0.22).toFixed(1)}` : undefined
      }
    />
  );
}
