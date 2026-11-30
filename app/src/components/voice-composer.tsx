import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import Animated, {
  FadeIn,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { Colors, Radius, Spacing } from '@/constants/theme';
import { mix } from '@/constants/themes';
import { api } from '@/lib/api';
import { useMe } from '@/lib/auth';
import { themedStyles } from '@/lib/themed-styles';
import type { CaptionStyle, Group, User } from '@/lib/types';
import { MAX_VOICE_MS, formatClock, useVoiceRecorder } from '@/lib/voice';
import { CaptionBadge } from './caption-badge';
import { CaptionSheet } from './caption-sheet';
import { Icon } from './icon';
import { RecipientPicker } from './recipient-picker';
import { AppText, IconButton } from './ui';
import { VoiceMoment, Waveform } from './voice-player';

/**
 * Post a voice recording instead of a photo: record up to a minute, listen back (or
 * record again), add a caption if you like, pick who gets it, send. Friends see a play
 * button and the waveform in the frame, and play / pause it as they like.
 */
export function VoiceComposer({
  visible,
  friends,
  groups,
  defaultGroupId,
  onClose,
  onSent,
}: {
  visible: boolean;
  friends: User[];
  groups: Group[];
  defaultGroupId?: string;
  onClose: () => void;
  onSent: () => void;
}) {
  const { width, height } = useWindowDimensions();
  const size = Math.min(width - Spacing.three * 2, height * 0.46, 560);
  const rec = useVoiceRecorder();
  const me = useMe();
  const [caption, setCaption] = useState('');
  /** A quick caption's kind and icon ('text' with the mic: your own words). */
  const [captionStyle, setCaptionStyle] = useState<CaptionStyle>(VOICE_TEXT);
  const [captionSheet, setCaptionSheet] = useState(false);
  const [editingCaption, setEditingCaption] = useState(false);
  const [recipients, setRecipients] = useState<string[]>([]);
  const [groupTargets, setGroupTargets] = useState<string[]>(
    defaultGroupId ? [defaultGroupId] : [],
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [wasVisible, setWasVisible] = useState(visible);
  if (wasVisible !== visible) {
    setWasVisible(visible);
    if (visible) setGroupTargets(defaultGroupId ? [defaultGroupId] : []);
  }

  async function toggleRecording() {
    if (Platform.OS !== 'web') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    if (rec.phase === 'recording') await rec.stop();
    else await rec.start();
  }

  function reset() {
    void rec.discard();
    setCaption('');
    setCaptionStyle(VOICE_TEXT);
    setRecipients([]);
    setError(null);
    setBusy(false);
  }

  function close() {
    reset();
    onClose();
  }

  async function send() {
    if (!rec.clip || busy) return;
    setBusy(true);
    setError(null);
    try {
      await api.createVoiceMoment(rec.clip, caption, recipients, {
        captionStyle,
        groupIds: groupTargets,
      });
      if (Platform.OS !== 'web')
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      reset();
      onSent();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  const shownError = error ?? rec.error;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={close}>
      <SafeAreaProvider>
        <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
          <KeyboardAvoidingView
            style={{ flex: 1 }}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            <View style={styles.header}>
              <IconButton name="close" onPress={close} />
              <AppText variant="heading">Ghi âm</AppText>
              <View style={{ width: 44 }} />
            </View>

            <View style={styles.body}>
              <View style={[styles.frame, { width: size, height: size }]}>
                {rec.phase === 'done' && rec.clip ? (
                  <Animated.View entering={FadeIn}>
                    <VoiceMoment
                      uri={rec.clip.uri}
                      durationMs={rec.clip.durationMs}
                      waveform={rec.clip.waveform}
                      size={size}
                      active={visible}
                    />
                  </Animated.View>
                ) : (
                  <Recording
                    size={size}
                    recording={rec.phase === 'recording'}
                    elapsedMs={rec.elapsedMs}
                    live={rec.live}
                    onPress={toggleRecording}
                  />
                )}
                {rec.phase === 'done' && (
                  <View style={styles.captionWrap}>
                    {caption && captionStyle.kind !== 'text' && !editingCaption ? (
                      // A quick caption: tap it to pick another.
                      <Pressable onPress={() => setCaptionSheet(true)} style={{ maxWidth: '86%' }}>
                        <CaptionBadge text={caption} style={captionStyle} />
                      </Pressable>
                    ) : (
                      <TextInput
                        value={caption}
                        onChangeText={(t) => {
                          setCaption(t);
                          // Typing over a quick caption turns it into your own words.
                          if (captionStyle.kind !== 'text')
                            setCaptionStyle({ ...VOICE_TEXT, effect: captionStyle.effect });
                        }}
                        onFocus={() => setEditingCaption(true)}
                        onBlur={() => setEditingCaption(false)}
                        autoFocus={editingCaption}
                        maxLength={80}
                        placeholder="Thêm chú thích…"
                        placeholderTextColor="rgba(255,255,255,0.7)"
                        style={styles.caption}
                        returnKeyType="done"
                      />
                    )}
                    <Pressable
                      onPress={() => setCaptionSheet(true)}
                      style={({ pressed }) => [styles.quickButton, pressed && { opacity: 0.7 }]}
                      accessibilityLabel="Chú thích nhanh">
                      <AppText style={{ fontSize: 16 }}>✨</AppText>
                    </Pressable>
                  </View>
                )}
              </View>

              <View style={styles.actions}>
                <Pressable
                  onPress={() => void rec.discard()}
                  disabled={rec.phase !== 'done' || busy}
                  style={({ pressed }) => [
                    styles.side,
                    (rec.phase !== 'done' || busy) && { opacity: 0 },
                    pressed && { opacity: 0.7 },
                  ]}>
                  <View style={styles.sideIcon}>
                    <Icon name="mic" size={18} color={Colors.text} />
                  </View>
                  <AppText variant="caption">Ghi lại</AppText>
                </Pressable>
                <Pressable
                  style={[styles.send, (rec.phase !== 'done' || busy) && { opacity: 0.45 }]}
                  disabled={rec.phase !== 'done' || busy}
                  accessibilityLabel="Đăng ghi âm"
                  onPress={send}>
                  {busy ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <Icon name="send" size={30} color="#fff" />
                  )}
                </Pressable>
                <View style={styles.side} />
              </View>
              {shownError && <AppText style={styles.error}>{shownError}</AppText>}
            </View>

            <View style={styles.recipients}>
              <RecipientPicker
                friends={friends}
                groups={groups}
                selected={recipients}
                selectedGroups={groupTargets}
                onChange={setRecipients}
                onChangeGroups={setGroupTargets}
              />
            </View>
          </KeyboardAvoidingView>
        </SafeAreaView>
        <CaptionSheet
          visible={captionSheet}
          meId={me.id}
          value={
            caption && captionStyle.kind !== 'text' ? { text: caption, style: captionStyle } : null
          }
          palette={null}
          voiceMs={rec.clip?.durationMs}
          onChange={(c) => {
            setCaption(c?.text ?? '');
            setCaptionStyle(c?.style ?? { ...VOICE_TEXT, effect: captionStyle.effect });
          }}
          onWrite={() => {
            setCaptionSheet(false);
            if (captionStyle.kind !== 'text') {
              setCaption('');
              setCaptionStyle({ ...VOICE_TEXT, effect: captionStyle.effect });
            }
            setEditingCaption(true);
          }}
          onClose={() => setCaptionSheet(false)}
        />
      </SafeAreaProvider>
    </Modal>
  );
}

/** A caption you write yourself, shown with the mic. */
const VOICE_TEXT: CaptionStyle = { kind: 'text', icon: '🎙️' };

/** The frame before and while recording: the mic button, the time, the live waveform. */
function Recording({
  size,
  recording,
  elapsedMs,
  live,
  onPress,
}: {
  size: number;
  recording: boolean;
  elapsedMs: number;
  live: number[];
  onPress: () => void;
}) {
  const beat = useSharedValue(0);
  useEffect(() => {
    beat.set(recording ? withRepeat(withTiming(1, { duration: 700 }), -1, true) : 0);
  }, [recording, beat]);
  const glow = useAnimatedStyle(() => ({
    opacity: recording ? 0.25 + 0.35 * beat.get() : 0,
    transform: [{ scale: 1.15 + 0.25 * beat.get() }],
  }));
  const button = Math.round(size * 0.27);
  const left = MAX_VOICE_MS - elapsedMs;
  return (
    <View style={[styles.recording, { width: size, height: size }]}>
      <AppText style={styles.clock}>
        {formatClock(elapsedMs)}
        <AppText style={styles.clockMax}> / {formatClock(MAX_VOICE_MS)}</AppText>
      </AppText>
      <View style={styles.progressTrack}>
        <View style={[styles.progressFill, { width: `${(elapsedMs / MAX_VOICE_MS) * 100}%` }]} />
      </View>
      <View style={{ width: size * 0.8, height: size * 0.16, justifyContent: 'center' }}>
        {recording ? (
          <Waveform bars={padLeft(live, 48)} height={size * 0.16} color={Colors.accent} />
        ) : (
          <AppText variant="muted" style={{ textAlign: 'center' }}>
            Chạm micro để bắt đầu · tối đa 1 phút
          </AppText>
        )}
      </View>
      <Pressable
        onPress={onPress}
        accessibilityLabel={recording ? 'Dừng ghi âm' : 'Bắt đầu ghi âm'}
        style={{ width: button, height: button, alignItems: 'center', justifyContent: 'center' }}>
        <Animated.View
          style={[
            { position: 'absolute', width: button, height: button, borderRadius: button / 2 },
            { backgroundColor: Colors.accent },
            glow,
          ]}
        />
        <View
          style={[
            styles.mic,
            { width: button, height: button, borderRadius: button / 2 },
            recording && { backgroundColor: '#FF3B30' },
          ]}>
          {recording ? (
            <View style={styles.stopSquare} />
          ) : (
            <Icon name="mic" size={button * 0.42} color="#fff" />
          )}
        </View>
      </Pressable>
      <AppText variant="muted" style={{ fontSize: 13, minHeight: 18 }}>
        {recording
          ? left <= 10_000
            ? `Còn ${Math.ceil(left / 1000)} giây`
            : 'Đang ghi… chạm để dừng'
          : ' '}
      </AppText>
    </View>
  );
}

/** Quiet bars in front until there are enough samples, so the wave grows from the right. */
const padLeft = (bars: number[], n: number) =>
  bars.length >= n ? bars : [...Array.from({ length: n - bars.length }, () => 0.04), ...bars];

const styles = themedStyles(() => ({
  safe: { flex: 1, backgroundColor: Colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.three,
    paddingBottom: Spacing.two,
  },
  body: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.three },
  frame: { borderRadius: Radius.photo, overflow: 'hidden', backgroundColor: Colors.surface },
  recording: { alignItems: 'center', justifyContent: 'center', gap: Spacing.three },
  clock: { fontSize: 40, fontWeight: '800', color: Colors.text, fontVariant: ['tabular-nums'] },
  clockMax: { fontSize: 18, fontWeight: '600', color: Colors.textSecondary },
  progressTrack: {
    width: '60%',
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.surfaceRaised,
    overflow: 'hidden',
  },
  progressFill: { height: 4, backgroundColor: Colors.accent },
  mic: {
    backgroundColor: mix(Colors.accent, '#000000', 0.1),
    alignItems: 'center',
    justifyContent: 'center',
  },
  stopSquare: { width: 26, height: 26, borderRadius: 6, backgroundColor: '#FFFFFF' },
  captionWrap: {
    position: 'absolute',
    bottom: Spacing.three,
    left: Spacing.four,
    right: Spacing.four,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
  },
  quickButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  caption: {
    minWidth: 160,
    flexShrink: 1,
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
    textAlign: 'center',
    paddingHorizontal: Spacing.three,
    paddingVertical: 8,
    borderRadius: Radius.pill,
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    paddingHorizontal: Spacing.four,
  },
  side: { width: 88, alignItems: 'center', gap: 4 },
  sideIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.surfaceRaised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  send: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: Colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  error: { color: Colors.danger, textAlign: 'center', paddingHorizontal: Spacing.three },
  recipients: { paddingBottom: Spacing.two },
}));
