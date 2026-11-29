import { useEffect, useId } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { CUSTOM_FRAME, NO_FRAME, customSpec, frameById, type Traveler } from '@/constants/frames';
import type { FrameCustom } from '@/lib/types';
import { pointAt } from '@/lib/frame-path';
import { Ribbon, Serpent } from './frame-creatures';

const AnimatedRect = Animated.createAnimatedComponent(Rect);

/**
 * Where the emoji sit: on the edge just past the rounded corner (the photo is clipped to
 * its rounded shape), top-left and bottom-right first.
 */
const corners = (r: number) => [
  { top: 2, left: r * 0.62, rotate: '-14deg' },
  { bottom: 2, right: r * 0.62, rotate: '12deg' },
  { top: 2, right: r * 0.62, rotate: '10deg' },
  { bottom: 2, left: r * 0.62, rotate: '-10deg' },
];

/**
 * A PicCap Up member's frame around a photo: a ring in the frame's colours with bright
 * streaks running around it (and a glow behind them), some with emoji at the corners.
 * Sits over the photo's edge; `animated` false keeps it still (photos out of view).
 */
export function UpFrame({
  frameId,
  custom,
  ...rest
}: {
  frameId: string | null | undefined;
  /** For 'custom': their own design. */
  custom?: FrameCustom | null;
  size: number;
  radius: number;
  width?: number;
  animated?: boolean;
}) {
  // Turned off (or a custom frame whose design didn't come with it).
  if (frameId === NO_FRAME) return null;
  if (frameId === CUSTOM_FRAME) return custom ? <Ring custom={custom} {...rest} /> : null;
  return <Ring frameId={frameId} {...rest} />;
}

function Ring({
  frameId,
  custom,
  size,
  radius,
  width = 4,
  animated = true,
}: {
  frameId?: string | null;
  custom?: FrameCustom;
  size: number;
  radius: number;
  width?: number;
  animated?: boolean;
}) {
  const frame = custom ? customSpec(custom) : frameById(frameId);
  const gradientId = `up-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;

  const side = size - width;
  const rx = Math.max(0, radius - width / 2);
  // The length of the rounded square's outline: the streaks are dashes along it.
  const perimeter = 4 * side - 8 * rx + 2 * Math.PI * rx;
  const period = perimeter / Math.max(1, frame.runners);
  const streak = period * Math.min(0.32, 0.16 * frame.runners);

  const run = useSharedValue(0);
  const breathe = useSharedValue(1);
  useEffect(() => {
    if (!animated) {
      cancelAnimation(run);
      cancelAnimation(breathe);
      return;
    }
    run.set(0);
    run.set(
      withRepeat(
        withTiming(1, {
          duration: frame.lapMs / Math.max(1, frame.runners),
          easing: Easing.linear,
        }),
        -1,
      ),
    );
    if (frame.pulse)
      breathe.set(
        withRepeat(withTiming(0.55, { duration: 900, easing: Easing.inOut(Easing.sin) }), -1, true),
      );
  }, [animated, frame.lapMs, frame.runners, frame.pulse, run, breathe]);

  const runnerProps = useAnimatedProps(() => ({ strokeDashoffset: -run.get() * period }));
  const ringProps = useAnimatedProps(() => ({ strokeOpacity: 0.55 + 0.45 * breathe.get() }));
  const bob = useAnimatedStyle(() => ({
    transform: [{ scale: 0.92 + 0.12 * (frame.pulse ? breathe.get() : 1) }],
  }));

  const box = { x: width / 2, y: width / 2, width: side, height: side, rx, ry: rx };
  const dash = `${streak} ${period - streak}`;

  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: 'visible' }]}>
      <Svg width={size} height={size}>
        <Defs>
          <LinearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
            {frame.colors.map((c, i) => (
              <Stop key={i} offset={i / (frame.colors.length - 1)} stopColor={c} />
            ))}
          </LinearGradient>
        </Defs>
        {/* The ring. */}
        <AnimatedRect
          {...box}
          fill="none"
          stroke={`url(#${gradientId})`}
          strokeWidth={width}
          animatedProps={ringProps}
        />
        {/* A soft glow under the streaks, then the streaks. */}
        {frame.runners > 0 && (
          <AnimatedRect
            {...box}
            fill="none"
            stroke={frame.runner}
            strokeOpacity={0.28}
            strokeWidth={width * 2.6}
            strokeLinecap="round"
            strokeDasharray={dash}
            animatedProps={runnerProps}
          />
        )}
        {frame.runners > 0 && (
          <AnimatedRect
            {...box}
            fill="none"
            stroke={frame.runner}
            strokeWidth={width}
            strokeLinecap="round"
            strokeDasharray={dash}
            animatedProps={runnerProps}
          />
        )}
      </Svg>
      {frame.traveler && (
        <TravelerLayer
          traveler={frame.traveler}
          lap={run}
          size={size}
          side={side}
          radius={rx}
          inset={width / 2}
          perimeter={perimeter}
        />
      )}
      {custom && (
        <RunningText
          custom={custom}
          lap={run}
          size={size}
          side={side}
          radius={rx}
          inset={width / 2}
        />
      )}
      {frame.emojis?.map((e, i) => {
        const { rotate, ...at } = corners(radius)[i % 4];
        return (
          <Animated.View key={i} style={[styles.corner, at, { transform: [{ rotate }] }, bob]}>
            <Text style={{ fontSize: Math.max(12, size * 0.07) }}>{e}</Text>
          </Animated.View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  corner: { position: 'absolute' },
  glyph: {
    position: 'absolute',
    left: 0,
    top: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

/** The creature (or train, or rocket…) running around the frame, its body following. */
function TravelerLayer({
  traveler,
  lap,
  size,
  side,
  radius,
  inset,
  perimeter,
}: {
  traveler: Traveler;
  lap: SharedValue<number>;
  size: number;
  side: number;
  radius: number;
  inset: number;
  perimeter: number;
}) {
  const lead = Math.min(34, Math.max(14, size * 0.13));
  // Runs just inside the ring, so the photo's rounded clip doesn't cut it in half.
  const inward = lead * 0.42;
  const path = {
    side: side - 2 * inward,
    radius: Math.max(0, radius - inward),
    inset: inset + inward,
  };
  const lapLength = 4 * path.side - 8 * path.radius + 2 * Math.PI * path.radius;
  perimeter = lapLength;
  const track = { ...path, length: lapLength };

  // A dragon or a snake: its whole body is drawn, head and all.
  if (traveler.style === 'dragon' || traveler.style === 'snake')
    return <Serpent kind={traveler.style} lap={lap} track={track} size={size} />;

  const gap = lead * traveler.spacing;
  const count = traveler.count ?? 1;
  const parts: { emoji?: string; dot?: string; back: number; size: number; isLead: boolean }[] = [];
  for (let c = 0; c < count; c++) {
    const start = (perimeter / count) * c;
    parts.push({ emoji: traveler.lead, back: -start, size: lead, isLead: true });
    traveler.trail.forEach((p, i) => {
      // A body narrows toward the tail; emoji in the trail stay a little smaller.
      const shrink = 'dot' in p ? 0.5 * (1 - (i / traveler.trail.length) * 0.55) : 0.72;
      parts.push({
        ...p,
        back: gap * (i + 1) + (i === 0 ? lead * 0.2 : 0) - start,
        size: lead * shrink,
        isLead: false,
      });
    });
  }
  const ribbon = traveler.style;
  return (
    <>
      {/* A soft trail (rainbow, flame, exhaust, wake) under whoever leads. */}
      {ribbon &&
        Array.from({ length: count }, (_, c) => (
          <Ribbon
            key={`r${c}`}
            kind={ribbon}
            lap={lap}
            track={track}
            size={size}
            lead={lead}
            offset={(lapLength / count) * c}
          />
        ))}
      {/* Drawn tail first, so the head is on top. */}
      {[...parts].reverse().map((p, i) => (
        <Part
          key={i}
          part={p}
          faces={traveler.faces}
          lap={lap}
          side={path.side}
          radius={path.radius}
          inset={path.inset}
          perimeter={lapLength}
        />
      ))}
    </>
  );
}

function Part({
  part,
  faces,
  lap,
  side,
  radius,
  inset,
  perimeter,
}: {
  part: { emoji?: string; dot?: string; back: number; size: number; isLead: boolean };
  faces: Traveler['faces'];
  lap: SharedValue<number>;
  side: number;
  radius: number;
  inset: number;
  perimeter: number;
}) {
  const style = useAnimatedStyle(() => {
    const p = pointAt(lap.get() * perimeter - part.back, side, radius, inset);
    const turn = part.emoji && faces !== 'front';
    // Emoji drawn facing left are mirrored, then turned to where they're going.
    const rotate =
      faces === 'up-right' ? p.angle + 45 : faces === 'right' || faces === 'left' ? p.angle : 0;
    return {
      transform: [
        { translateX: p.x - part.size / 2 },
        { translateY: p.y - part.size / 2 },
        { rotate: `${turn ? rotate : 0}deg` },
        { scaleX: turn && faces === 'left' ? -1 : 1 },
      ],
    };
  });
  return (
    <Animated.View
      style={[
        { position: 'absolute', left: 0, top: 0, width: part.size, height: part.size },
        { alignItems: 'center', justifyContent: 'center' },
        style,
      ]}>
      {part.emoji ? (
        <Text style={{ fontSize: part.size * 0.86, lineHeight: part.size }}>{part.emoji}</Text>
      ) : (
        <View
          style={{
            width: part.size,
            height: part.size,
            borderRadius: part.size / 2,
            backgroundColor: part.dot,
            borderWidth: 1,
            borderColor: 'rgba(0,0,0,0.25)',
          }}
        />
      )}
    </Animated.View>
  );
}

/**
 * Your own frame: your words (and an emoji between repeats) running around the frame,
 * each letter turned to follow the edge, repeated to go all the way round.
 */
function RunningText({
  custom,
  lap,
  size,
  side,
  radius,
  inset,
}: {
  custom: FrameCustom;
  lap: SharedValue<number>;
  size: number;
  side: number;
  radius: number;
  inset: number;
}) {
  const font = Math.min(17, Math.max(7, size * 0.062));
  // Just inside the ring.
  const inward = font * 0.75;
  const track = {
    side: side - 2 * inward,
    radius: Math.max(0, radius - inward),
    inset: inset + inward,
  };
  const length = 4 * track.side - 8 * track.radius + 2 * Math.PI * track.radius;
  const words = Array.from(custom.text.normalize('NFC').trim());
  const unit = [...words, ' ', ...(custom.emoji ? [custom.emoji, ' '] : ['•', ' '])];
  // Roughly the width of a letter; repeat the words as many times as fit, then spread
  // them evenly so the ends meet.
  const advance = font * 0.62;
  const repeats = Math.max(1, Math.floor(length / (unit.length * advance)));
  const glyphs = Array.from({ length: repeats }, () => unit).flat();
  const step = length / glyphs.length;
  return (
    <>
      {glyphs.map((g, i) =>
        g === ' ' ? null : (
          <Glyph
            key={i}
            glyph={g}
            back={-i * step}
            font={font}
            color={custom.textColor}
            lap={lap}
            track={track}
            length={length}
            isEmoji={g === custom.emoji}
          />
        ),
      )}
    </>
  );
}

function Glyph({
  glyph,
  back,
  font,
  color,
  lap,
  track,
  length,
  isEmoji,
}: {
  glyph: string;
  back: number;
  font: number;
  color: string;
  lap: SharedValue<number>;
  track: { side: number; radius: number; inset: number };
  length: number;
  isEmoji: boolean;
}) {
  const box = font * 1.5;
  const style = useAnimatedStyle(() => {
    // The last letter leads, so on the top edge the words read left to right.
    const p = pointAt(lap.get() * length - back, track.side, track.radius, track.inset);
    return {
      transform: [
        { translateX: p.x - box / 2 },
        { translateY: p.y - box / 2 },
        { rotate: `${p.angle}deg` },
      ],
    };
  });
  const dark = color === '#111111';
  return (
    <Animated.View style={[styles.glyph, { width: box, height: box }, style]}>
      <Text
        style={{
          color,
          fontSize: isEmoji ? font * 0.95 : font,
          lineHeight: box,
          fontWeight: '900',
          textShadowColor: dark ? 'rgba(255,255,255,0.7)' : 'rgba(0,0,0,0.6)',
          textShadowRadius: 3,
          textShadowOffset: { width: 0, height: 0 },
        }}>
        {glyph}
      </Text>
    </Animated.View>
  );
}
