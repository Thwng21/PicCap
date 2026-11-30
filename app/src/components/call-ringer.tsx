import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { api } from '@/lib/api';
import { useRealtime, type IncomingCall } from '@/lib/realtime';
import { themedStyles } from '@/lib/themed-styles';
import { Icon } from './icon';
import { Avatar } from './ui';

/**
 * An incoming video call, over whatever screen is open: who is calling, "Từ chối" and
 * "Trả lời". It goes away when they hang up, nobody answers, or I pick up elsewhere.
 * (While PicCap is open: Expo Go can't ring a closed app.)
 */
export function CallRinger() {
  const [call, setCall] = useState<IncomingCall | null>(null);

  useRealtime((event) => {
    if (event.type === 'call.ringing') setCall((c) => c ?? event.call);
    else if (
      (event.type === 'call.ended' || event.type === 'call.answered') &&
      event.callId === call?.id
    )
      setCall(null);
  });

  // A buzz every second and a half while it rings.
  useEffect(() => {
    if (!call || Platform.OS === 'web') return;
    const buzz = () => void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    buzz();
    const t = setInterval(buzz, 1500);
    return () => clearInterval(t);
  }, [call]);

  const pulse = useSharedValue(0);
  useEffect(() => {
    pulse.set(
      call ? withRepeat(withTiming(1, { duration: 1400, easing: Easing.out(Easing.quad) }), -1) : 0,
    );
  }, [call, pulse]);
  const ring = useAnimatedStyle(() => ({
    opacity: 0.5 * (1 - pulse.get()),
    transform: [{ scale: 1 + 0.6 * pulse.get() }],
  }));

  if (!call) return null;

  const decline = () => {
    setCall(null);
    api.declineCall(call.id).catch(() => {});
  };
  const answer = () => {
    setCall(null);
    router.push({
      pathname: '/call/[id]',
      params: { id: call.id, title: call.groupName ?? call.caller.displayName },
    });
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={decline}>
      <LinearGradient colors={['#2A0F1A', '#0B0B0F']} style={StyleSheet.absoluteFill} />
      <SafeAreaView style={styles.root}>
        <View style={styles.who}>
          <Text style={styles.kind}>
            {call.groupName ? `Cuộc gọi video nhóm · ${call.groupName}` : 'Cuộc gọi video đến'}
          </Text>
          <View style={styles.avatarBox}>
            <Animated.View style={[styles.ring, ring]} />
            <Avatar user={call.caller} size={120} />
          </View>
          <Text style={styles.name} numberOfLines={1}>
            {call.caller.displayName}
          </Text>
          <Text style={styles.sub}>
            {call.groupName ? 'đang gọi cả nhóm…' : 'đang gọi cho bạn…'}
          </Text>
        </View>

        <View style={styles.actions}>
          <View style={styles.action}>
            <Pressable
              onPress={decline}
              style={({ pressed }) => [styles.button, styles.decline, pressed && { opacity: 0.8 }]}
              accessibilityLabel="Từ chối">
              <Icon name="phoneDown" size={30} color="#fff" />
            </Pressable>
            <Text style={styles.label}>Từ chối</Text>
          </View>
          <View style={styles.action}>
            <Pressable
              onPress={answer}
              style={({ pressed }) => [styles.button, styles.accept, pressed && { opacity: 0.8 }]}
              accessibilityLabel="Trả lời">
              <Icon name="videoCall" size={30} color="#fff" />
            </Pressable>
            <Text style={styles.label}>Trả lời</Text>
          </View>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = themedStyles(() => ({
  root: { flex: 1, justifyContent: 'space-between', paddingVertical: 48 },
  who: { alignItems: 'center', gap: 10, paddingTop: 40, paddingHorizontal: 24 },
  kind: { color: 'rgba(255,255,255,0.7)', fontSize: 15, fontWeight: '600' },
  avatarBox: {
    width: 180,
    height: 180,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 16,
  },
  ring: {
    position: 'absolute',
    width: 132,
    height: 132,
    borderRadius: 66,
    backgroundColor: '#FF5C7A',
  },
  name: { color: '#fff', fontSize: 30, fontWeight: '800', maxWidth: '100%' },
  sub: { color: 'rgba(255,255,255,0.7)', fontSize: 16 },
  actions: { flexDirection: 'row', justifyContent: 'space-evenly' },
  action: { alignItems: 'center', gap: 10 },
  button: {
    width: 76,
    height: 76,
    borderRadius: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  decline: { backgroundColor: '#FF3B30' },
  accept: { backgroundColor: '#34C759' },
  label: { color: '#fff', fontSize: 14, fontWeight: '600' },
}));
