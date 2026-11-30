import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { Colors } from '@/constants/theme';

const HEIGHT = 96;
export const MONTH_CONNECTOR_HEIGHT = HEIGHT;
const DASH = 6;
const GAP = 6;
const PLANE = 22;

const AnimatedPath = Animated.createAnimatedComponent(Path);

/** A small seeded random generator: the same month always gets the same trail. */
function random(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Between two months of the timeline (newest first): a dashed trail running out of the
 * older month's title ("Tháng 10, 2026 - - -") and sweeping up in a soft S, with a paper
 * plane at its tip pointing at the last day of the newer month above. Each gap curves
 * its own way.
 */
export function MonthConnector({
  above,
  width,
  cell,
  gap,
  from,
}: {
  /** The newer month, just above. */
  above: { year: number; month: number };
  width: number;
  /** A day's size in the calendar, and the space between days. */
  cell: number;
  gap: number;
  /** Where the trail starts: just after this month's title, below (null until measured). */
  from: { x: number; y: number } | null;
}) {
  const march = useSharedValue(0);
  const bob = useSharedValue(0);
  useEffect(() => {
    march.set(withRepeat(withTiming(1, { duration: 900, easing: Easing.linear }), -1));
    bob.set(
      withRepeat(withTiming(1, { duration: 1500, easing: Easing.inOut(Easing.sin) }), -1, true),
    );
  }, [march, bob]);

  // Where the month above ends: its last day's column, in its bottom row.
  const { year, month } = above;
  const lead = (new Date(year, month, 1).getDay() + 6) % 7;
  const days = new Date(year, month + 1, 0).getDate();
  const column = (lead + days - 1) % 7;
  const target = { x: column * (cell + gap) + cell / 2, y: 2 };

  // Out of the end of this month's title in one long, smooth sweep: off to the right,
  // round, and back up into that day from below. No sharp turns anywhere.
  const rnd = random((year * 12 + month) * 2654435761);
  const clamp = (x: number) => Math.min(width - 16, Math.max(16, x));
  const start = from ?? { x: width * 0.45, y: HEIGHT + 14 };
  const tip = { x: target.x, y: target.y + PLANE * 0.9 };
  // Where it turns: far out past the title when the day is back to the left (a wide
  // "C"), or a little past the day when it's ahead; none when the day is at the edge.
  const swing =
    target.x < start.x + 70
      ? {
          x: clamp(Math.max(start.x, target.x) + 90 + rnd() * 60),
          y: HEIGHT * (0.5 + rnd() * 0.12),
        }
      : width - target.x > 60
        ? { x: clamp(target.x + 45 + rnd() * 30), y: HEIGHT * (0.5 + rnd() * 0.12) }
        : null;
  let d: string;
  let into: { x: number; y: number };
  if (swing) {
    const c1 = { x: start.x + 0.6 * Math.abs(swing.x - start.x), y: start.y };
    const c2 = { x: swing.x, y: swing.y + 0.55 * (start.y - swing.y) };
    const c3 = { x: swing.x, y: swing.y - 0.7 * (swing.y - tip.y) };
    into = {
      x: tip.x + Math.min(36, 0.3 * Math.abs(swing.x - tip.x)),
      y: tip.y + 0.9 * (swing.y - tip.y),
    };
    d =
      `M ${start.x} ${start.y} C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${swing.x} ${swing.y}` +
      ` C ${c3.x} ${c3.y}, ${into.x} ${into.y}, ${tip.x} ${tip.y}`;
  } else {
    const dx = tip.x - start.x;
    const c1 = { x: start.x + 0.55 * dx, y: start.y };
    into = { x: tip.x - 0.05 * dx, y: tip.y + 0.55 * (start.y - tip.y) };
    d = `M ${start.x} ${start.y} C ${c1.x} ${c1.y}, ${into.x} ${into.y}, ${tip.x} ${tip.y}`;
  }
  // The plane sits at the tip, nose on the day, heading the way the trail arrives.
  const angle = (Math.atan2(tip.y - into.y, tip.x - into.x) * 180) / Math.PI;
  const svgHeight = Math.max(HEIGHT, start.y + 4);

  const dashes = useAnimatedProps(() => ({
    strokeDashoffset: -(DASH + GAP) * march.get(),
  }));
  const plane = useAnimatedStyle(() => ({
    transform: [{ translateY: 2 - 4 * bob.get() }, { rotate: `${angle - 6 + 12 * bob.get()}deg` }],
  }));

  return (
    <View style={{ height: HEIGHT, zIndex: 1 }} pointerEvents="none">
      {/* Taller than the gap: it reaches down to the title below. */}
      <Svg width={width} height={svgHeight} style={{ position: 'absolute', overflow: 'visible' }}>
        <AnimatedPath
          d={d}
          stroke={Colors.accent}
          strokeOpacity={0.75}
          strokeWidth={2}
          strokeLinecap="round"
          strokeDasharray={`${DASH} ${GAP}`}
          fill="none"
          animatedProps={dashes}
        />
      </Svg>
      <Animated.View
        style={[
          {
            position: 'absolute',
            left: tip.x - PLANE / 2,
            top: tip.y - PLANE / 2,
            width: PLANE,
            height: PLANE,
          },
          plane,
        ]}>
        <Svg width={PLANE} height={PLANE} viewBox="0 0 24 24">
          <Path d="M2.01 21 23 12 2.01 3 2 10l15 2-15 2z" fill={Colors.accent} />
        </Svg>
      </Animated.View>
    </View>
  );
}
