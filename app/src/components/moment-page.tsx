import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { useCallback, useRef, useState, type ComponentRef } from 'react';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  FadeOut,
  ZoomIn,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';

import { Colors, Radius, Spacing } from '@/constants/theme';
import { api, mediaUrl } from '@/lib/api';
import { useKeyboardHeight } from '@/lib/keyboard';
import { reactionBar, rememberReaction, useRecentReactions } from '@/lib/reactions';
import { shareMoment } from '@/lib/share';
import { timeAgo } from '@/lib/time';
import type { Moment, Reaction } from '@/lib/types';
import { CaptionBadge } from './caption-badge';
import { EmojiPicker } from './emoji-picker';
import { FloatingEmoji } from './floating-emoji';
import { LyricsView } from './lyrics-view';
import { VoiceMoment } from './voice-player';
import { ViewersRow, useRecordView } from './moment-viewers';
import { MusicBadge } from './music-badge';
import { UpBadge } from './up-badge';
import { UpFrame } from './up-frame';
import { Icon } from './icon';
import { AppText, Avatar } from './ui';
import { VideoMoment } from './video-moment';
import { themedStyles } from '@/lib/themed-styles';

let floatId = 0;

/** Space between the reply field and the top of the keyboard. */
const KEYBOARD_GAP = 12;

type GroupLabel = { name: string; emoji: string };
export type Float = { id: number; emoji: string; x: number };

/** Emoji rising over a photo after a reaction. */
export function useFloats() {
  const [floats, setFloats] = useState<Float[]>([]);
  const remove = useCallback((id: number) => setFloats((f) => f.filter((x) => x.id !== id)), []);
  /** A little burst of `emoji` across a photo `width` wide. */
  const burst = useCallback((emoji: string, width: number) => {
    const items = Array.from({ length: 5 }, () => ({
      id: ++floatId,
      emoji,
      x: width / 2 - 22 + (Math.random() - 0.5) * width * 0.6,
    }));
    setFloats((f) => [...f, ...items]);
  }, []);
  return { floats, burst, remove };
}

export function FloatLayer({ floats, onDone }: { floats: Float[]; onDone: (id: number) => void }) {
  return (
    <>
      {floats.map((f) => (
        <FloatingEmoji key={f.id} id={f.id} emoji={f.emoji} x={f.x} onDone={onDone} />
      ))}
    </>
  );
}

/** Who posted and when; the bin for your own. (The group shows in the reply box.) */
export function MomentHeader({
  moment,
  meId,
  onDelete,
}: {
  moment: Moment;
  meId: string;
  onDelete: (m: Moment) => void;
}) {
  const mine = moment.author.id === meId;
  return (
    <View style={styles.meta}>
      <Avatar user={moment.author} size={28} />
      <AppText variant="caption" numberOfLines={1} style={{ flexShrink: 1 }}>
        {mine ? 'Bạn' : moment.author.displayName}
      </AppText>
      {moment.author.up && <UpBadge small />}
      <AppText variant="muted">{timeAgo(moment.createdAt)}</AppText>
      {mine && (
        <Pressable
          hitSlop={10}
          onPress={() => onDelete(moment)}
          style={{ marginLeft: Spacing.one }}>
          <Icon name="trash" size={16} color={Colors.textMuted} />
        </Pressable>
      )}
    </View>
  );
}

/**
 * Shares a moment's photo or video to other apps (the system share sheet). On the feed it
 * sits in the top bar; elsewhere in the photo's corner.
 */
export function ShareMomentButton({ moment, overPhoto }: { moment: Moment; overPhoto?: boolean }) {
  const [sharing, setSharing] = useState(false);
  async function share() {
    if (sharing) return;
    setSharing(true);
    try {
      await shareMoment(moment);
    } catch (e) {
      if (Platform.OS === 'web') window.alert((e as Error).message);
      else Alert.alert('Không chia sẻ được', (e as Error).message);
    } finally {
      setSharing(false);
    }
  }
  const color = overPhoto ? '#fff' : Colors.text;
  return (
    <Pressable
      onPress={share}
      hitSlop={8}
      accessibilityLabel="Chia sẻ khoảnh khắc"
      style={({ pressed }) => [
        overPhoto ? styles.share : styles.shareBar,
        pressed && { opacity: 0.7 },
      ]}>
      {sharing ? (
        <ActivityIndicator size="small" color={color} />
      ) : (
        <Icon name="share" size={overPhoto ? 20 : 22} color={color} weight="bold" />
      )}
    </Pressable>
  );
}

/** The photo or video, pinch to zoom, with its caption and (unless `noShare`) a share button. */
export function MomentPhoto({
  moment,
  size,
  active = true,
  floats = [],
  onFloatDone,
  noShare,
}: {
  moment: Moment;
  size: number;
  /** The share button is elsewhere (the feed's top bar). */
  noShare?: boolean;
  /** Videos only play when true. */
  active?: boolean;
  floats?: Float[];
  onFloatDone?: (id: number) => void;
}) {
  // A friend's moment on screen for a second: they've seen it ("Ai đã xem", with Up).
  useRecordView(moment, active);

  // Pinch with two fingers to look closer: the photo grows over everything around it,
  // follows the fingers, and springs back when you let go (like Instagram).
  const zoomScale = useSharedValue(1);
  const zoomFocal = useSharedValue({ x: 0, y: 0 });
  const zoomPan = useSharedValue({ x: 0, y: 0 });
  const resetZoom = () => {
    'worklet';
    zoomScale.set(withSpring(1, { damping: 18 }));
    zoomPan.set(withSpring({ x: 0, y: 0 }, { damping: 18 }));
  };
  const zoomGesture = Gesture.Simultaneous(
    Gesture.Pinch()
      .onStart((e) => {
        zoomFocal.set({ x: e.focalX - size / 2, y: e.focalY - size / 2 });
      })
      .onUpdate((e) => {
        zoomScale.set(Math.min(4, Math.max(1, e.scale)));
      })
      .onFinalize(resetZoom),
    Gesture.Pan()
      .minPointers(2)
      .maxPointers(2)
      .onUpdate((e) => {
        zoomPan.set({ x: e.translationX, y: e.translationY });
      })
      .onFinalize(resetZoom),
  );
  const zoomStyle = useAnimatedStyle(() => {
    const k = zoomScale.get();
    const f = zoomFocal.get();
    const p = zoomPan.get();
    return {
      // Grow around the point between the fingers, not the centre.
      transform: [
        { translateX: p.x - f.x * (k - 1) },
        { translateY: p.y - f.y * (k - 1) },
        { scale: k },
      ],
      zIndex: k > 1.01 ? 100 : 0,
    };
  });

  return (
    // On web the detector would otherwise set `touch-action: none` on the photo, so a
    // swipe that starts on it couldn't scroll the feed. `pan-y` leaves vertical swipes
    // to the browser and still hands two-finger pinches to the zoom gesture.
    <GestureDetector gesture={zoomGesture} touchAction="pan-y">
      <Animated.View style={[styles.photo, { width: size, height: size }, zoomStyle]}>
        {moment.mediaType === 'lyrics' && moment.music ? (
          <LyricsView
            song={moment.music}
            lines={moment.lyrics}
            offsetMs={moment.music.lyricsOffsetMs}
            size={size}
            live={active}
          />
        ) : moment.mediaType === 'voice' ? (
          <VoiceMoment
            uri={moment.imageUrl}
            durationMs={moment.durationMs ?? 0}
            waveform={moment.waveform}
            size={size}
            active={active}
          />
        ) : moment.mediaType === 'video' ? (
          <VideoMoment
            uri={mediaUrl(moment.imageUrl)!}
            size={size}
            active={active}
            effects={moment.effects}
            silent={!!moment.music}
          />
        ) : (
          <Image
            source={{ uri: mediaUrl(moment.imageUrl) }}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            transition={150}
            recyclingKey={moment.id}
          />
        )}
        {moment.caption && (
          <View style={styles.captionWrap} pointerEvents="none">
            <CaptionBadge text={moment.caption} style={moment.captionStyle} animated={active} />
          </View>
        )}
        {moment.music && (
          <View style={styles.musicWrap}>
            <MusicBadge song={moment.music} active={active} maxWidth={size - 80} />
          </View>
        )}
        {/* PicCap Up: a gold frame around everything its members post. */}
        {moment.author.up && (
          <UpFrame
            frameId={moment.author.upFrame}
            custom={moment.author.upFrameCustom}
            size={size}
            radius={Radius.photo}
            animated={active}
          />
        )}
        {onFloatDone && <FloatLayer floats={floats} onDone={onFloatDone} />}
        {!noShare && <ShareMomentButton moment={moment} overPhoto />}
      </Animated.View>
    </GestureDetector>
  );
}

/**
 * Under the photo: your own moment's activity, or a reply field and reactions that fit
 * the photo, with "+" for any other emoji. Lifts itself above the keyboard while you type.
 */
export function MomentActions({
  moment,
  meId,
  group,
  width,
  onReacted,
  onBurst,
  reactions = true,
}: {
  moment: Moment;
  meId: string;
  group?: GroupLabel;
  width: number;
  onReacted: (momentId: string, r: Reaction) => void;
  /** Shows the reaction rising over the photo. */
  onBurst: (emoji: string) => void;
  /**
   * False when the screen shows its own fixed ReactionBar (someone else's moment) or
   * MomentActivity (mine).
   */
  reactions?: boolean;
}) {
  const mine = moment.author.id === meId;
  const [reply, setReply] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  const { height: windowHeight } = useWindowDimensions();
  const keyboard = useKeyboardHeight();
  const replyRow = useRef<ComponentRef<typeof View>>(null);
  const replyBottom = useSharedValue(0);
  const lifting = useSharedValue(0);
  const keyboardLift = useAnimatedStyle(() => {
    const overlap = keyboard.get() + KEYBOARD_GAP - (windowHeight - replyBottom.get());
    return { transform: [{ translateY: -Math.max(0, overlap) * lifting.get() }] };
  });

  function onReplyFocus() {
    replyRow.current?.measureInWindow((_x, y, _w, h) => {
      replyBottom.set(y + h);
      lifting.set(1);
    });
  }

  async function sendReply() {
    const body = reply.trim();
    if (!body) return;
    setSending(true);
    try {
      // A group's moment is answered in the group's chat; any other goes to its author.
      await api.sendMessage(
        moment.groupId
          ? { kind: 'group', id: moment.groupId }
          : { kind: 'dm', id: moment.author.id },
        body,
        { momentId: moment.id },
      );
      setReply('');
      setSent(true);
      setTimeout(() => setSent(false), 1800);
    } finally {
      setSending(false);
    }
  }

  if (mine) {
    return (
      <View style={{ width, gap: Spacing.two }}>
        <ViewersRow moment={moment} />
        {/* Without `reactions`, the screen shows the activity in its own fixed bar. */}
        {reactions && <MomentActivity moment={moment} width={width} />}
      </View>
    );
  }

  return (
    <Animated.View style={[styles.actions, { width }, keyboardLift]}>
      <View ref={replyRow} style={styles.replyRow}>
        <TextInput
          onFocus={onReplyFocus}
          value={reply}
          onChangeText={setReply}
          placeholder={
            sent
              ? 'Đã gửi ✓'
              : group
                ? `Trả lời trong ${[...group.name].length > 16 ? `${[...group.name].slice(0, 15).join('').trimEnd()}…` : `${group.name}…`}`
                : `Trả lời ${moment.author.displayName.split(' ')[0]}…`
          }
          placeholderTextColor={sent ? Colors.accent : Colors.textMuted}
          style={styles.replyInput}
          returnKeyType="send"
          onSubmitEditing={sendReply}
          editable={!sending}
        />
        {!!reply.trim() && (
          <Pressable style={styles.replySend} onPress={sendReply}>
            <Icon name="up" size={18} color="#fff" />
          </Pressable>
        )}
      </View>
      {reactions && (
        <ReactionBar moment={moment} meId={meId} onReacted={onReacted} onBurst={onBurst} />
      )}
    </Animated.View>
  );
}

/**
 * Who reacted to my moment and with what, grouped by person: "Lan 😍🔥".
 * `compact` fits the home screen's fixed bar, which is shorter than the reply field.
 */
export function MomentActivity({
  moment,
  width,
  compact = false,
}: {
  moment: Moment;
  width: number;
  compact?: boolean;
}) {
  const activity = new Map<string, { user: Reaction['user']; emojis: string[] }>();
  for (const r of moment.reactions) {
    const entry = activity.get(r.user.id) ?? { user: r.user, emojis: [] };
    entry.emojis.push(r.emoji);
    activity.set(r.user.id, entry);
  }
  return (
    <View style={[styles.activity, compact && styles.activityCompact, { width }]}>
      {activity.size === 0 ? (
        <AppText variant="muted">Chưa có hoạt động nào</AppText>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: Spacing.three, alignItems: 'center' }}>
          {[...activity.values()].map(({ user, emojis }) => (
            <View key={user.id} style={styles.activityItem}>
              <Avatar user={user} size={24} />
              <AppText variant="caption">{user.displayName.split(' ')[0]}</AppText>
              <AppText>{emojis.slice(-4).join('')}</AppText>
            </View>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

/**
 * The reactions that fit a moment's photo (the AI's picks, else a guess), with "+" for
 * any other emoji. When the moment changes, the icons pop in one after another.
 */
export function ReactionBar({
  moment,
  meId,
  onReacted,
  onBurst,
}: {
  moment: Moment;
  meId: string;
  onReacted: (momentId: string, r: Reaction) => void;
  onBurst: (emoji: string) => void;
}) {
  const [picking, setPicking] = useState(false);
  const recent = useRecentReactions();
  const bar = reactionBar(moment, recent);

  async function react(emoji: string) {
    if (Platform.OS !== 'web') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onBurst(emoji);
    try {
      const r = await api.react(moment.id, emoji);
      onReacted(moment.id, {
        ...r,
        user: { id: meId, username: '', displayName: 'Bạn', avatarUrl: null },
      });
    } catch {}
  }

  function pickOther(emoji: string) {
    setPicking(false);
    rememberReaction(emoji);
    void react(emoji);
  }

  return (
    <View style={styles.reactions}>
      {bar.map((e, i) => (
        // Keyed by moment and emoji: a new photo (or the AI's picks arriving) swaps them in.
        <Animated.View
          key={`${moment.id}-${e}`}
          entering={ZoomIn.delay(i * 45)
            .springify()
            .damping(12)}
          exiting={FadeOut.duration(120)}>
          <Pressable
            onPress={() => react(e)}
            accessibilityLabel={`Thả ${e}`}
            style={({ pressed }) => [styles.reaction, pressed && { transform: [{ scale: 1.25 }] }]}>
            <AppText style={{ fontSize: 28 }}>{e}</AppText>
          </Pressable>
        </Animated.View>
      ))}
      <Pressable
        onPress={() => setPicking(true)}
        accessibilityLabel="Thêm cảm xúc khác"
        style={({ pressed }) => [styles.more, pressed && { opacity: 0.7 }]}>
        <Icon name="plus" size={18} color={Colors.text} />
      </Pressable>
      <EmojiPicker
        visible={picking}
        recent={recent}
        onPick={pickOther}
        onClose={() => setPicking(false)}
      />
    </View>
  );
}

/**
 * One moment as a whole page (history and the laptop feed): who and when, the photo,
 * then reactions or activity. The phone's home feed lays the same parts out itself.
 */
export function MomentPage({
  moment,
  group,
  meId,
  size,
  height,
  active = true,
  onDelete,
  onReacted,
}: {
  moment: Moment;
  /** The group it was posted to (when it was). */
  group?: GroupLabel;
  meId: string;
  size: number;
  height: number;
  /** Videos play only on the page in view. */
  active?: boolean;
  onDelete: (m: Moment) => void;
  onReacted: (momentId: string, r: Reaction) => void;
}) {
  const { floats, burst, remove } = useFloats();
  return (
    <View style={[styles.page, { height }]}>
      <MomentHeader moment={moment} meId={meId} onDelete={onDelete} />
      <MomentPhoto
        moment={moment}
        size={size}
        active={active}
        floats={floats}
        onFloatDone={remove}
      />
      <MomentActions
        moment={moment}
        meId={meId}
        group={group}
        width={size}
        onReacted={onReacted}
        onBurst={(e) => burst(e, size)}
      />
    </View>
  );
}

const styles = themedStyles(() => ({
  page: { alignItems: 'center', justifyContent: 'center', gap: Spacing.three },
  meta: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, maxWidth: '100%' },
  photo: {
    borderRadius: Radius.photo,
    overflow: 'hidden',
    backgroundColor: Colors.surface,
  },
  share: {
    position: 'absolute',
    right: Spacing.three,
    bottom: Spacing.three,
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: Colors.overlay,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shareBar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  musicWrap: { position: 'absolute', top: Spacing.three, left: Spacing.three },
  captionWrap: {
    position: 'absolute',
    bottom: Spacing.three,
    // Clear of the share button in the corner.
    left: 60,
    right: 60,
    alignItems: 'center',
  },
  actions: { gap: Spacing.three },
  activity: {
    minHeight: 52,
    borderRadius: Radius.pill,
    backgroundColor: Colors.surface,
    paddingHorizontal: Spacing.three,
    justifyContent: 'center',
  },
  activityCompact: { minHeight: 0, height: 44 },
  activityItem: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  replyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 52,
    borderRadius: Radius.pill,
    backgroundColor: Colors.surface,
    paddingLeft: Spacing.three,
    paddingRight: Spacing.one,
  },
  replyInput: { flex: 1, color: Colors.text, fontSize: 16, height: '100%' },
  replySend: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reactions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: Spacing.one,
  },
  reaction: { padding: 2 },
  more: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: Colors.surfaceRaised,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
