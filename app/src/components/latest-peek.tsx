import { Image } from 'expo-image';
import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { Colors, Radius, Spacing } from '@/constants/theme';
import { mediaUrl } from '@/lib/api';
import { timeAgo } from '@/lib/time';
import type { Moment } from '@/lib/types';
import { VoiceThumb } from './voice-player';
import { Icon } from './icon';
import { AppText, Avatar } from './ui';
import { themedStyles } from '@/lib/themed-styles';

/**
 * Under the shutter: a little card with the newest moment (yours or a friend's) and a
 * bobbing arrow. Tapping it scrolls down to the moments.
 */
export function LatestPeek({
  moment,
  meId,
  onPress,
}: {
  moment: Moment | null;
  meId: string;
  onPress: () => void;
}) {
  const bob = useSharedValue(0);
  useEffect(() => {
    bob.set(
      withRepeat(
        withSequence(
          withTiming(1, { duration: 550, easing: Easing.inOut(Easing.quad) }),
          withTiming(0, { duration: 550, easing: Easing.inOut(Easing.quad) }),
        ),
        -1,
      ),
    );
  }, [bob]);
  const arrowStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: bob.get() * 5 }],
    opacity: 0.6 + bob.get() * 0.4,
  }));

  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel="Xem các khoảnh khắc"
      style={({ pressed }) => [styles.card, pressed && { opacity: 0.8 }]}>
      <View style={styles.thumb}>
        {moment ? (
          moment.mediaType === 'voice' ? (
            <VoiceThumb />
          ) : moment.mediaType === 'video' ? (
            <View style={[StyleSheet.absoluteFill, styles.videoThumb]}>
              <Icon name="play" size={16} color="#fff" />
            </View>
          ) : (
            <Image
              source={{ uri: mediaUrl(moment.imageUrl) }}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
              transition={150}
            />
          )
        ) : (
          <Icon name="history" size={18} color={Colors.textMuted} />
        )}
        {moment && (
          <View style={styles.avatar}>
            <Avatar user={moment.author} size={18} />
          </View>
        )}
      </View>
      <View style={{ maxWidth: 120 }}>
        <AppText variant="caption" numberOfLines={1}>
          {moment
            ? moment.author.id === meId
              ? 'Bạn'
              : moment.author.displayName.split(' ')[0]
            : 'Khoảnh khắc'}
        </AppText>
        <AppText variant="muted" style={{ fontSize: 11 }} numberOfLines={1}>
          {moment ? timeAgo(moment.createdAt) : 'Chưa có gì'}
        </AppText>
      </View>
      <Animated.View style={arrowStyle}>
        <Icon name="down" size={16} color={Colors.accent} />
      </Animated.View>
    </Pressable>
  );
}

const styles = themedStyles(() => ({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingLeft: 4,
    paddingRight: Spacing.three,
    height: 52,
    borderRadius: Radius.pill,
    backgroundColor: Colors.surfaceRaised,
  },
  thumb: {
    width: 44,
    height: 44,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  videoThumb: { backgroundColor: '#3a2a4a', alignItems: 'center', justifyContent: 'center' },
  avatar: {
    position: 'absolute',
    right: 1,
    bottom: 1,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: Colors.surfaceRaised,
  },
}));
