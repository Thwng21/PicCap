import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  LinearTransition,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
  ZoomIn,
} from 'react-native-reanimated';

import { Colors } from '@/constants/theme';
import { themedStyles } from '@/lib/themed-styles';
import type { User } from '@/lib/types';
import { AppText, Avatar } from './ui';

type Person = Pick<User, 'id' | 'displayName' | 'avatarUrl'>;

/**
 * Under the last message someone has read: their small avatars (Messenger-style). When
 * they read further, the avatar moves down to the newer message.
 */
export function SeenBy({ people, mine }: { people: Person[]; mine: boolean }) {
  if (!people.length) return null;
  const shown = people.slice(0, 5);
  const more = people.length - shown.length;
  return (
    <Animated.View
      entering={FadeIn.duration(220)}
      layout={LinearTransition}
      style={[styles.seenRow, mine ? { alignSelf: 'flex-end' } : { alignSelf: 'flex-start' }]}
      accessibilityLabel={`Đã xem: ${people.map((p) => p.displayName).join(', ')}`}>
      {shown.map((p, i) => (
        <Animated.View
          key={p.id}
          entering={ZoomIn.springify().damping(14)}
          style={[styles.seenFace, { marginLeft: i ? -5 : 0, zIndex: shown.length - i }]}>
          <Avatar user={p} size={16} />
        </Animated.View>
      ))}
      {more > 0 && <AppText style={styles.more}>+{more}</AppText>}
    </Animated.View>
  );
}

/** "Đang nhập…": the typists' avatars and a bubble of three bouncing dots. */
export function TypingBubble({ people }: { people: Person[] }) {
  if (!people.length) return null;
  const names =
    people.length === 1 ? people[0].displayName.split(' ').slice(-1)[0] : `${people.length} người`;
  return (
    <Animated.View
      entering={FadeIn.duration(180)}
      exiting={FadeOut.duration(150)}
      layout={LinearTransition}
      style={styles.typingLine}
      accessibilityLabel={`${names} đang nhập`}>
      <View style={styles.typingFaces}>
        {people.slice(0, 3).map((p, i) => (
          <View key={p.id} style={{ marginLeft: i ? -10 : 0, zIndex: 3 - i }}>
            <Avatar user={p} size={28} />
          </View>
        ))}
      </View>
      <View style={styles.typingBubble}>
        {[0, 1, 2].map((i) => (
          <Dot key={i} delay={i * 160} />
        ))}
      </View>
      <AppText variant="muted" style={{ fontSize: 12 }}>
        {names} đang nhập…
      </AppText>
    </Animated.View>
  );
}

function Dot({ delay }: { delay: number }) {
  const y = useSharedValue(0);
  useEffect(() => {
    y.set(
      withDelay(
        delay,
        withRepeat(
          withSequence(
            withTiming(1, { duration: 280, easing: Easing.out(Easing.quad) }),
            withTiming(0, { duration: 280, easing: Easing.in(Easing.quad) }),
            withTiming(0, { duration: 320 }),
          ),
          -1,
        ),
      ),
    );
  }, [delay, y]);
  const style = useAnimatedStyle(() => ({
    opacity: 0.45 + 0.55 * y.get(),
    transform: [{ translateY: -4 * y.get() }],
  }));
  return <Animated.View style={[styles.dot, style]} />;
}

const styles = themedStyles(() => ({
  seenRow: { flexDirection: 'row', alignItems: 'center', marginTop: 2, paddingHorizontal: 2 },
  seenFace: { borderRadius: 9, borderWidth: 1, borderColor: Colors.screen },
  more: { fontSize: 10, color: Colors.textSecondary, marginLeft: 3, fontWeight: '700' },
  typingLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingTop: 6,
    paddingBottom: 2,
  },
  typingFaces: { flexDirection: 'row' },
  typingBubble: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 34,
    paddingHorizontal: 14,
    borderRadius: 18,
    borderBottomLeftRadius: 6,
    backgroundColor: Colors.surfaceRaised,
  },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: Colors.textSecondary },
}));
