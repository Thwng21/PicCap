import * as Haptics from 'expo-haptics';
import * as ImagePicker from 'expo-image-picker';
import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  FlatList,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  type TextInputInstance,
  View,
} from 'react-native';
import Animated, { FadeIn, useAnimatedStyle } from 'react-native-reanimated';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { ChatMedia, MEDIA_LABELS } from '@/components/chat-media';
import { SeenBy, TypingBubble } from '@/components/chat-presence';
import { Icon } from '@/components/icon';
import { MediaViewer, type ViewerMedia } from '@/components/media-viewer';
import { VoiceBubble, VoiceThumb, Waveform } from '@/components/voice-player';
import { formatClock, useVoiceRecorder } from '@/lib/voice';
import { AppText, Avatar, GroupAvatar, IconButton } from '@/components/ui';
import { Colors, Radius, Spacing, screenColumn } from '@/constants/theme';
import { api, mediaUrl, type VoiceClip } from '@/lib/api';
import { useMe } from '@/lib/auth';
import { toChatJpeg } from '@/lib/image';
import { useKeyboardHeight } from '@/lib/keyboard';
import { useRealtime, useRealtimeSend } from '@/lib/realtime';
import { timeAgo } from '@/lib/time';
import { useUnread } from '@/lib/unread';
import type { ChatTarget, Group, Message, MessageReaction, User } from '@/lib/types';
import { goBack } from '@/lib/navigation';
import { themedStyles } from '@/lib/themed-styles';
import { PicLoader } from '@/components/pic-loader';

/** New messages arrive over the socket; this slow poll only catches what a dropped socket missed. */
const POLL_MS = 20_000;

let tempSeq = 0;

/** My messages can be changed this long after sending (the server checks it too). */
const EDIT_WINDOW_MS = 60_000;

/** The quick reactions offered when you hold a message. */
const REACTIONS = ['❤️', '😂', '😮', '😢', '😡', '👍', '🔥'];

/**
 * A chat with one friend or with a group. Hold a message to react to it or answer it;
 * an answer quotes the message above it, and tapping the quote jumps back to it.
 */
export function ChatThread({ target }: { target: ChatTarget }) {
  const me = useMe();
  const isGroup = target.kind === 'group';
  const [friend, setFriend] = useState<User | null>(null);
  const [group, setGroup] = useState<Group | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  /** The first page has come in (until then, the loading animation). */
  const [loaded, setLoaded] = useState(false);
  const [text, setText] = useState('');
  /** Group members' read positions heard live (the group's own come with it). */
  const [liveReads, setLiveReads] = useState<Record<string, string>>({});
  /** Who is typing here now, and until when (it clears itself if they go quiet). */
  const [typers, setTypers] = useState<Record<string, number>>({});
  const sendUp = useRealtimeSend();
  const typingSentAt = useRef(0);
  /** The message being answered: quoted above the composer until sent. */
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  /** The message held down: its reaction bar and actions are open. */
  const [active, setActive] = useState<Message | null>(null);
  /** It was held within a minute of sending (mine, text): "Sửa" is offered. */
  const [activeEditable, setActiveEditable] = useState(false);
  /** My message being changed: its text is in the box until saved. */
  const [editing, setEditing] = useState<Message | null>(null);
  /** Briefly highlights the message a quote jumped to. */
  const [flash, setFlash] = useState<string | null>(null);
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardHeight();
  const input = useRef<TextInputInstance>(null);
  const list = useRef<FlatList<Message>>(null);
  // The safe area's bottom padding is already under the keyboard: don't count it twice.
  const keyboardLift = useAnimatedStyle(() => ({
    paddingBottom: Math.max(0, keyboard.get() - insets.bottom),
  }));
  /** The photo or video opened full screen from a reply. */
  const [viewing, setViewing] = useState<ViewerMedia | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [calling, setCalling] = useState(false);

  /** Rings the friend (or the whole group) and opens the call screen. */
  async function startCall() {
    setCalling(true);
    try {
      const { id, pageUrl } = await api.startCall(target);
      router.push({
        pathname: '/call/[id]',
        params: { id, pageUrl, title: (isGroup ? group?.name : friend?.displayName) ?? '' },
      });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setCalling(false);
    }
  }
  /** The voice-message bar is open (it replaces the text box while recording). */
  const [recordingVoice, setRecordingVoice] = useState(false);
  const voice = useVoiceRecorder();

  /** The mic button: recording starts at once (after the permission, the first time). */
  async function startVoice() {
    setError(null);
    const problem = await voice.start();
    if (problem) {
      setError(problem);
      return;
    }
    setRecordingVoice(true);
    if (Platform.OS !== 'web') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  }

  const targetKind = target.kind;
  const targetId = target.id;
  useEffect(() => {
    const t: ChatTarget = { kind: targetKind, id: targetId };
    if (t.kind === 'dm') {
      api
        .friends()
        .then((l) => setFriend(l.find((f) => f.id === t.id) ?? null))
        .catch(() => {});
    } else {
      api
        .group(t.id)
        .then(setGroup)
        .catch((e) => setError((e as Error).message));
    }
    // Messages still on their way (or that failed) stay on top of what the server has.
    const poll = () =>
      api
        .messages(t)
        .then((page) => setMessages((prev) => [...prev.filter((m) => m.status), ...page.items]));
    poll()
      .catch((e) => setError((e as Error).message))
      .finally(() => setLoaded(true));
    const timer = setInterval(() => poll().catch(() => {}), POLL_MS);
    return () => clearInterval(timer);
  }, [targetKind, targetId]);

  // While this chat is on screen its unread count is zero, from the first frame.
  const { setOpenChat } = useUnread();
  const chatKey = `${targetKind}:${targetId}`;
  useFocusEffect(
    useCallback(() => {
      setOpenChat(chatKey);
      return () => setOpenChat(null);
    }, [chatKey, setOpenChat]),
  );

  /** A message came in while reading: tell the server (once for a quick run of them). */
  const readTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  function markReadSoon() {
    if (readTimer.current) clearTimeout(readTimer.current);
    readTimer.current = setTimeout(() => {
      api.markChatRead({ kind: targetKind, id: targetId }).catch(() => {});
    }, 400);
  }
  useEffect(
    () => () => {
      if (readTimer.current) clearTimeout(readTimer.current);
    },
    [],
  );

  const inThread = (m: Message) =>
    isGroup
      ? m.groupId === targetId
      : !m.groupId &&
        ((m.senderId === targetId && m.receiverId === me.id) ||
          (m.senderId === me.id && m.receiverId === targetId));

  const setReactions = (messageId: string, reactions: MessageReaction[]) =>
    setMessages((l) => l.map((m) => (m.id === messageId ? { ...m, reactions } : m)));

  useRealtime((event) => {
    switch (event.type) {
      case 'message.created': {
        const m = event.message;
        if (!inThread(m)) return;
        setMessages((l) => {
          if (l.some((x) => x.id === m.id)) return l;
          // My own message, back over the socket before the send finished: it takes
          // the place of the copy shown while sending.
          if (m.senderId === me.id) {
            const i = l.findIndex((x) => x.status === 'sending' && x.body === m.body);
            if (i >= 0) return l.map((x, j) => (j === i ? m : x));
          }
          return [m, ...l];
        });
        if (m.senderId !== me.id) {
          markReadSoon();
          // Their message is here: they've stopped typing it.
          setTypers((t) => {
            if (!(m.senderId in t)) return t;
            const next = { ...t };
            delete next[m.senderId];
            return next;
          });
        }
        break;
      }
      case 'typing': {
        const here = event.chat.kind === targetKind && event.chat.id === targetId;
        if (!here || event.userId === me.id) break;
        setTypers((t) => {
          const next = { ...t };
          if (event.typing) next[event.userId] = Date.now() + 6000;
          else delete next[event.userId];
          return next;
        });
        break;
      }
      case 'chat.read':
        // A member read the group up to now: their "seen" avatar moves down.
        if (
          isGroup &&
          event.chat.kind === 'group' &&
          event.chat.id === targetId &&
          event.by !== me.id
        )
          setLiveReads((r) => ({ ...r, [event.by]: event.at }));
        // The friend opened this chat: my messages so far are seen.
        if (!isGroup && event.chat.kind === 'dm' && event.by === targetId)
          setMessages((l) =>
            l.map((x) =>
              x.senderId === me.id && !x.readAt && !x.status ? { ...x, readAt: event.at } : x,
            ),
          );
        break;
      case 'message.updated': {
        // Edited (here or on another device): the new text, and in quotes of it.
        const m = event.message;
        setMessages((l) =>
          l.map((x) =>
            x.id === m.id
              ? { ...m, reactions: x.reactions }
              : x.replyTo?.id === m.id
                ? { ...x, replyTo: { ...x.replyTo, body: m.body } }
                : x,
          ),
        );
        break;
      }
      case 'message.deleted':
        dropMessage(event.messageId);
        break;
      case 'message.reactions':
        setReactions(event.messageId, event.reactions);
        break;
      case 'group.updated':
        if (event.group.id === targetId) setGroup(event.group);
        break;
      case 'group.left':
        // Removed from, left, or the group was deleted: nothing to show here any more.
        if (event.groupId === targetId) router.replace('/messages');
        break;
      case 'chat.cleared':
        // An admin cleared the chat: only what's still on its way stays.
        if (event.chat.kind === targetKind && event.chat.id === targetId) {
          setMessages((l) => l.filter((m) => m.status));
          setReplyTo(null);
        }
        break;
    }
  });

  /**
   * The message shows at once, marked "Đang gửi…"; the server's copy takes its place
   * when it answers. If sending fails it stays, with a tap to try again.
   */
  function send() {
    const body = text.trim();
    if (!body) return;
    if (editing) void saveEdit(editing, body);
    else queue(body);
  }

  /** Gone (deleted here, or by its sender anywhere): out of the list and its quotes. */
  function dropMessage(id: string) {
    setMessages((l) =>
      l.filter((x) => x.id !== id).map((x) => (x.replyTo?.id === id ? { ...x, replyTo: null } : x)),
    );
    setReplyTo((r) => (r?.id === id ? null : r));
    setEditing((e) => {
      if (e?.id !== id) return e;
      setText('');
      return null;
    });
  }

  function startEdit(message: Message) {
    setActive(null);
    setReplyTo(null);
    setEditing(message);
    setText(message.body);
    input.current?.focus();
  }

  function cancelEdit() {
    setEditing(null);
    setText('');
  }

  /** The new text shows at once; if the server says no (too late), it goes back. */
  async function saveEdit(message: Message, body: string) {
    setEditing(null);
    setText('');
    setError(null);
    if (body === message.body) return;
    const before = message;
    setMessages((l) =>
      l.map((x) => (x.id === message.id ? { ...x, body, editedAt: new Date().toISOString() } : x)),
    );
    try {
      const saved = await api.editMessage(message.id, body);
      setMessages((l) =>
        l.map((x) => (x.id === saved.id ? { ...saved, reactions: x.reactions } : x)),
      );
    } catch (e) {
      setMessages((l) => l.map((x) => (x.id === before.id ? before : x)));
      setError((e as Error).message);
    }
  }

  /** Asks first; then it's gone for everyone (put back if the server says no). */
  function confirmDelete(message: Message) {
    setActive(null);
    const what = message.audioUrl
      ? 'tin nhắn thoại'
      : message.mediaUrl
        ? message.mediaType === 'video'
          ? 'video'
          : 'ảnh'
        : 'tin nhắn';
    const go = () => void removeMessage(message);
    if (Platform.OS === 'web') {
      if (window.confirm(`Xoá ${what} này với mọi người?`)) go();
      return;
    }
    Alert.alert(`Xoá ${what}?`, 'Tin nhắn sẽ bị xoá với mọi người trong cuộc trò chuyện.', [
      { text: 'Huỷ', style: 'cancel' },
      { text: 'Xoá', style: 'destructive', onPress: go },
    ]);
  }

  async function removeMessage(message: Message) {
    setError(null);
    const before = messages;
    dropMessage(message.id);
    try {
      await api.deleteMessage(message.id);
    } catch (e) {
      setMessages(before);
      setError((e as Error).message);
    }
  }

  /** A voice message: shown at once (playable from the phone), uploaded behind. */
  function sendVoice(clip: VoiceClip) {
    setRecordingVoice(false);
    queue(VOICE_BODY, clip);
  }

  /** A photo or video picked to send: shown at once from the phone, uploaded behind. */
  type PickedMedia = {
    uri: string;
    kind: 'photo' | 'video';
    aspect: number;
    durationMs?: number;
  };

  /**
   * Photos and videos from the library (up to 10 at once) or straight from the camera.
   * Text in the box goes with the first one as its caption.
   */
  async function pickMedia(from: 'library' | 'camera') {
    setError(null);
    const options: ImagePicker.ImagePickerOptions = {
      mediaTypes: ['images', 'videos'],
      quality: 1,
      videoMaxDuration: 180,
    };
    let result: ImagePicker.ImagePickerResult;
    if (from === 'camera') {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) return setError('Cần quyền camera: bật trong Cài đặt › PicCap');
      result = await ImagePicker.launchCameraAsync(options);
    } else {
      result = await ImagePicker.launchImageLibraryAsync({
        ...options,
        allowsMultipleSelection: true,
        selectionLimit: 10,
        orderedSelection: true,
      });
    }
    if (result.canceled || !result.assets.length) return;
    let caption = text.trim();
    for (const asset of result.assets) {
      const kind = asset.type === 'video' ? 'video' : 'photo';
      const aspect = asset.width && asset.height ? asset.height / asset.width : 1;
      try {
        const uri =
          kind === 'photo' ? await toChatJpeg(asset.uri, asset.width, asset.height) : asset.uri;
        queue(caption || (kind === 'video' ? '🎬 Video' : '📷 Ảnh'), undefined, {
          uri,
          kind,
          aspect,
          durationMs: asset.duration ?? undefined,
        });
        caption = '';
      } catch (e) {
        setError((e as Error).message);
      }
    }
  }

  /** "Đang nhập…" for the others: sent every few seconds while typing, and once when done. */
  function onType(value: string) {
    setText(value);
    const now = Date.now();
    if (value.trim()) {
      if (now - typingSentAt.current > 2500) {
        typingSentAt.current = now;
        sendUp({ type: 'typing', chat: { kind: targetKind, id: targetId }, typing: true });
      }
    } else stopTyping();
  }

  function stopTyping() {
    if (!typingSentAt.current) return;
    typingSentAt.current = 0;
    sendUp({ type: 'typing', chat: { kind: targetKind, id: targetId }, typing: false });
  }

  function queue(body: string, voice?: VoiceClip, media?: PickedMedia) {
    stopTyping();
    const answering = replyTo;
    setText('');
    setReplyTo(null);
    setError(null);
    const temp: Message = {
      id: `tmp-${++tempSeq}`,
      senderId: me.id,
      receiverId: isGroup ? null : targetId,
      groupId: isGroup ? targetId : null,
      body,
      audioUrl: voice?.uri ?? null,
      durationMs: voice?.durationMs ?? null,
      waveform: voice?.waveform ?? null,
      mediaUrl: media?.uri ?? null,
      mediaType: media?.kind ?? null,
      mediaAspect: media?.aspect ?? null,
      ...(media?.durationMs !== undefined && { durationMs: media.durationMs }),
      readAt: null,
      createdAt: new Date().toISOString(),
      sender: {
        id: me.id,
        username: me.username,
        displayName: me.displayName,
        avatarUrl: me.avatarUrl,
      },
      replyTo: answering
        ? {
            id: answering.id,
            body: answering.body,
            senderId: answering.senderId,
            senderName: answering.sender.displayName,
          }
        : null,
      reactions: [],
      moment: null,
      status: 'sending',
    };
    setMessages((l) => [temp, ...l]);
    list.current?.scrollToOffset({ offset: 0, animated: true });
    void deliver(temp);
  }

  async function deliver(temp: Message) {
    try {
      const m = temp.mediaUrl
        ? await api.sendMediaMessage(target, {
            uri: temp.mediaUrl,
            kind: temp.mediaType === 'video' ? 'video' : 'photo',
            aspect: temp.mediaAspect,
            durationMs: temp.durationMs,
            caption: MEDIA_LABELS.has(temp.body) ? undefined : temp.body,
            replyToId: temp.replyTo?.id,
          })
        : temp.audioUrl
          ? await api.sendVoiceMessage(
              target,
              {
                uri: temp.audioUrl,
                durationMs: temp.durationMs ?? 0,
                waveform: temp.waveform ?? [],
              },
              temp.replyTo?.id,
            )
          : await api.sendMessage(target, temp.body, { replyToId: temp.replyTo?.id });
      setMessages((l) =>
        l.some((x) => x.id === m.id)
          ? l.filter((x) => x.id !== temp.id)
          : l.map((x) => (x.id === temp.id ? m : x)),
      );
    } catch (e) {
      setMessages((l) => l.map((x) => (x.id === temp.id ? { ...x, status: 'failed' } : x)));
      setError((e as Error).message);
    }
  }

  function retry(m: Message) {
    setError(null);
    setMessages((l) => l.map((x) => (x.id === m.id ? { ...x, status: 'sending' } : x)));
    void deliver({ ...m, status: 'sending' });
  }

  async function react(message: Message, emoji: string) {
    setActive(null);
    if (Platform.OS !== 'web') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    // Shown at once; the server's answer (and the socket) settle it.
    const mine = message.reactions.find((r) => r.userId === me.id);
    const others = message.reactions.filter((r) => r.userId !== me.id);
    setReactions(
      message.id,
      mine?.emoji === emoji ? others : [...others, { emoji, userId: me.id }],
    );
    try {
      const r = await api.reactToMessage(message.id, emoji);
      setReactions(r.messageId, r.reactions);
    } catch (e) {
      setReactions(message.id, message.reactions);
      setError((e as Error).message);
    }
  }

  function hold(message: Message) {
    // Not on the server yet: nothing to react to or answer.
    if (message.status) return;
    if (Platform.OS !== 'web') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setActiveEditable(
      message.senderId === me.id &&
        !message.audioUrl &&
        !message.mediaUrl &&
        Date.now() - new Date(message.createdAt).getTime() < EDIT_WINDOW_MS,
    );
    setActive(message);
  }

  function answer(message: Message) {
    setActive(null);
    setReplyTo(message);
    input.current?.focus();
  }

  function jumpTo(id: string) {
    const index = messages.findIndex((m) => m.id === id);
    if (index < 0) return;
    list.current?.scrollToIndex({ index, viewPosition: 0.5, animated: true });
    setFlash(id);
    setTimeout(() => setFlash((f) => (f === id ? null : f)), 1200);
  }

  /**
   * Who has read up to which message: each reader's small avatar goes under the newest
   * message they've seen (anything they sent themselves counts as seen by them).
   */
  const readers: { user: User; upTo: number }[] = [];
  const addReader = (user: User, readAt: string | null | undefined) => {
    const own = messages.find((m) => m.senderId === user.id);
    const upTo = Math.max(readAt ? Date.parse(readAt) : 0, own ? Date.parse(own.createdAt) : 0);
    if (upTo) readers.push({ user, upTo });
  };
  if (isGroup && group) {
    for (const m of group.members)
      if (m.id !== me.id) addReader(m, liveReads[m.id] ?? m.lastReadAt);
  } else if (friend) {
    // A direct chat: the latest of my messages they've read.
    addReader(friend, messages.find((m) => m.senderId === me.id && m.readAt)?.readAt);
  }
  const seenBy = new Map<string, User[]>();
  for (const r of readers) {
    const at = messages.find((m) => !m.status && Date.parse(m.createdAt) <= r.upTo);
    // Not under their own message when it's the newest thing in the chat.
    if (!at || (at.senderId === r.user.id && at === messages[0])) continue;
    seenBy.set(at.id, [...(seenBy.get(at.id) ?? []), r.user]);
  }
  /** My newest message: "Đã gửi", or "Đã xem" once someone has read it. */
  const newestMine = messages.find((m) => m.senderId === me.id);
  const newestMineSeen =
    !!newestMine && readers.some((r) => r.upTo >= Date.parse(newestMine.createdAt));

  // Typists drop out a few seconds after their last "typing" (in case "stopped" got lost).
  const typingIds = Object.keys(typers);
  useEffect(() => {
    if (!typingIds.length) return;
    const t = setInterval(() => {
      const now = Date.now();
      setTypers((cur) => {
        const left = Object.fromEntries(Object.entries(cur).filter(([, until]) => until > now));
        return Object.keys(left).length === Object.keys(cur).length ? cur : left;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [typingIds.length]);
  const typing: User[] = typingIds
    .map((id) =>
      isGroup ? group?.members.find((m) => m.id === id) : friend?.id === id ? friend : undefined,
    )
    .filter((u): u is NonNullable<typeof u> => !!u);

  const nameOf = (id: string) =>
    id === me.id
      ? 'Bạn'
      : (group?.members.find((m) => m.id === id)?.displayName ??
        (friend?.id === id ? friend.displayName : 'Ai đó'));

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <IconButton name="back" onPress={() => goBack('/messages')} />
        <Pressable
          style={styles.headerTitle}
          disabled={!isGroup}
          onPress={() => router.push({ pathname: '/groups/[id]', params: { id: targetId } })}>
          {isGroup ? (
            <GroupAvatar emoji={group?.emoji ?? '👥'} size={36} />
          ) : (
            <Avatar user={friend} size={36} />
          )}
          <View style={{ flex: 1 }}>
            <AppText variant="heading" numberOfLines={1}>
              {(isGroup ? group?.name : friend?.displayName) ?? ''}
            </AppText>
            {typing.length > 0 ? (
              <AppText style={styles.typingNote} numberOfLines={1}>
                {isGroup
                  ? `${typing.map((u) => u.displayName.split(' ').slice(-1)[0]).join(', ')} đang nhập…`
                  : 'đang nhập…'}
              </AppText>
            ) : (
              isGroup &&
              group && (
                <AppText variant="muted" style={{ fontSize: 12 }} numberOfLines={1}>
                  {group.members.length} thành viên · chạm để xem
                </AppText>
              )
            )}
          </View>
        </Pressable>
        <IconButton
          name="videoCall"
          disabled={calling}
          onPress={startCall}
          accessibilityLabel={isGroup ? 'Gọi video nhóm' : 'Gọi video'}
        />
        {isGroup && (
          <IconButton
            name="more"
            onPress={() => router.push({ pathname: '/groups/[id]', params: { id: targetId } })}
          />
        )}
      </View>

      {/* Lifts the list and the composer by the keyboard's height, so what you type
          and the latest messages stay in view. */}
      <Animated.View style={[{ flex: 1 }, keyboardLift]}>
        <FlatList
          ref={list}
          inverted
          data={messages}
          keyExtractor={(m) => m.id}
          contentContainerStyle={{ padding: Spacing.three, gap: Spacing.two }}
          onScrollToIndexFailed={(info) =>
            list.current?.scrollToOffset({ offset: info.averageItemLength * info.index })
          }
          // Inverted: the header sits at the bottom, under the newest message.
          ListHeaderComponent={<TypingBubble people={typing} />}
          ListEmptyComponent={
            !loaded ? (
              // The list is upside down: so is anything shown in it.
              <View style={styles.flipped}>
                <PicLoader label="Đang tải tin nhắn" />
              </View>
            ) : (
              <AppText variant="muted" style={styles.empty}>
                {isGroup
                  ? 'Nhóm chưa có tin nhắn. Chào mọi người đi! 👋'
                  : 'Gửi lời chào đầu tiên 👋'}
              </AppText>
            )
          }
          renderItem={({ item, index }) => {
            const mine = item.senderId === me.id;
            // The list is upside down: the message shown just above is the next one in the array.
            const above = messages[index + 1];
            const firstOfRun = !above || above.senderId !== item.senderId;
            return (
              <Bubble
                message={item}
                mine={mine}
                meId={me.id}
                showSender={isGroup && !mine && firstOfRun}
                showAvatar={isGroup && !mine}
                delivery={
                  mine && item.id === newestMine?.id && !item.status
                    ? newestMineSeen
                      ? 'seen'
                      : 'sent'
                    : undefined
                }
                seenBy={seenBy.get(item.id)}
                onRetry={() => retry(item)}
                highlighted={flash === item.id}
                onOpenMoment={setViewing}
                onHold={() => hold(item)}
                onReact={(emoji) => react(item, emoji)}
                onJump={jumpTo}
                nameOf={nameOf}
              />
            );
          }}
        />
        {error && (
          <AppText style={{ color: Colors.danger, paddingHorizontal: Spacing.three }}>
            {error}
          </AppText>
        )}
        {editing && (
          <View style={styles.replyBar}>
            <View style={styles.replyAccent} />
            <View style={{ flex: 1 }}>
              <AppText style={styles.replyLabel}>Đang sửa tin nhắn</AppText>
              <AppText variant="muted" numberOfLines={1}>
                {editing.body}
              </AppText>
            </View>
            <IconButton name="close" size={18} onPress={cancelEdit} />
          </View>
        )}
        {replyTo && (
          <View style={styles.replyBar}>
            <View style={styles.replyAccent} />
            <View style={{ flex: 1 }}>
              <AppText style={styles.replyLabel}>
                Đang trả lời {replyTo.senderId === me.id ? 'chính bạn' : nameOf(replyTo.senderId)}
              </AppText>
              <AppText variant="muted" numberOfLines={1}>
                {replyTo.body}
              </AppText>
            </View>
            <IconButton name="close" size={18} onPress={() => setReplyTo(null)} />
          </View>
        )}
        {isGroup && group?.chatLocked && group.myRole !== 'admin' ? (
          // Turned off by an admin or deputy: what was sent stays, nothing new goes in.
          <View style={styles.lockedBar}>
            <Icon name="lock" size={16} color={Colors.textSecondary} />
            <AppText variant="muted" style={{ flex: 1, fontSize: 13 }}>
              Quản trị viên đã tắt cuộc trò chuyện. Bạn vẫn xem được tin nhắn cũ.
            </AppText>
          </View>
        ) : recordingVoice ? (
          <VoiceRecordBar
            rec={voice}
            onSend={sendVoice}
            onCancel={() => setRecordingVoice(false)}
          />
        ) : (
          <View style={styles.composer}>
            {!editing && (
              <View style={styles.mediaButtons}>
                <Pressable
                  onPress={() => void pickMedia('camera')}
                  hitSlop={6}
                  style={({ pressed }) => [styles.mediaButton, pressed && { opacity: 0.6 }]}
                  accessibilityLabel="Chụp ảnh hoặc quay video để gửi">
                  <Icon name="camera" size={22} color={Colors.accent} />
                </Pressable>
                <Pressable
                  onPress={() => void pickMedia('library')}
                  hitSlop={6}
                  style={({ pressed }) => [styles.mediaButton, pressed && { opacity: 0.6 }]}
                  accessibilityLabel="Gửi ảnh hoặc video từ thư viện">
                  <Icon name="gallery" size={22} color={Colors.accent} />
                </Pressable>
              </View>
            )}
            <TextInput
              ref={input}
              value={text}
              onChangeText={onType}
              onBlur={stopTyping}
              // One line only: a long group name is cut short ("Nhắn vào Hội bạn thân lớ…"),
              // or the multi-line box would grow to fit the placeholder.
              placeholder={isGroup ? `Nhắn vào ${shorten(group?.name ?? 'nhóm', 16)}` : 'Nhắn tin…'}
              placeholderTextColor={Colors.textMuted}
              style={styles.input}
              multiline
              maxLength={1000}
            />
            {/* Nothing typed: the button records a voice message instead. */}
            {text.trim() || editing ? (
              <Pressable
                style={[styles.send, !text.trim() && { opacity: 0.4 }]}
                onPress={send}
                disabled={!text.trim()}
                accessibilityLabel={editing ? 'Lưu tin nhắn đã sửa' : 'Gửi'}>
                <Icon name={editing ? 'check' : 'up'} size={20} color="#fff" />
              </Pressable>
            ) : (
              <Pressable
                style={styles.send}
                onPress={startVoice}
                accessibilityLabel="Ghi tin nhắn thoại">
                <Icon name="mic" size={20} color="#fff" />
              </Pressable>
            )}
          </View>
        )}
      </Animated.View>

      <MessageActions
        message={active}
        meId={me.id}
        nameOf={nameOf}
        onClose={() => setActive(null)}
        onReact={react}
        onReply={answer}
        editable={activeEditable}
        onEdit={startEdit}
        onDelete={confirmDelete}
      />
      <MediaViewer media={viewing} onClose={() => setViewing(null)} />
    </SafeAreaView>
  );
}

/** What a voice message says in the chat list (the server writes the same). */
const VOICE_BODY = '🎤 Tin nhắn thoại';

/**
 * In place of the text box while recording a voice message: throw it away, the time
 * and the live waveform, send. It stops by itself at a minute (then send or throw away).
 */
function VoiceRecordBar({
  rec,
  onSend,
  onCancel,
}: {
  rec: ReturnType<typeof useVoiceRecorder>;
  onSend: (clip: VoiceClip) => void;
  onCancel: () => void;
}) {
  async function send() {
    const clip = rec.phase === 'recording' ? await rec.stop() : rec.clip;
    if (clip) onSend(clip);
  }

  async function cancel() {
    await rec.discard();
    onCancel();
  }

  const bars = rec.phase === 'done' && rec.clip ? rec.clip.waveform : rec.live;
  return (
    <View style={[styles.composer, { alignItems: 'center' }]}>
      <Pressable onPress={cancel} style={styles.voiceCancel} accessibilityLabel="Huỷ ghi âm">
        <Icon name="trash" size={18} color={Colors.danger} />
      </Pressable>
      <View style={styles.voiceBar}>
        <View style={[styles.voiceDot, rec.phase !== 'recording' && { opacity: 0 }]} />
        <AppText style={styles.voiceClock}>{formatClock(rec.elapsedMs)}</AppText>
        <View style={{ flex: 1 }}>
          {rec.error ? (
            <AppText style={{ color: Colors.danger, fontSize: 12 }} numberOfLines={2}>
              {rec.error}
            </AppText>
          ) : (
            <Waveform bars={bars} count={28} height={24} />
          )}
        </View>
      </View>
      <Pressable
        style={[styles.send, rec.phase === 'idle' && { opacity: 0.4 }]}
        onPress={send}
        disabled={rec.phase === 'idle'}
        accessibilityLabel="Gửi tin nhắn thoại">
        <Icon name="up" size={20} color="#fff" />
      </Pressable>
    </View>
  );
}

/** Reactions counted by emoji, in the order they first appeared: "❤️ 2  😂". */
function tally(reactions: MessageReaction[], meId: string) {
  const out: { emoji: string; count: number; mine: boolean }[] = [];
  for (const r of reactions) {
    const entry = out.find((x) => x.emoji === r.emoji);
    if (entry) {
      entry.count++;
      entry.mine ||= r.userId === meId;
    } else out.push({ emoji: r.emoji, count: 1, mine: r.userId === meId });
  }
  return out;
}

/** At most `max` characters, with "…" when cut. */
const shorten = (text: string, max: number) => {
  const chars = [...text.trim()];
  return chars.length > max
    ? `${chars
        .slice(0, max - 1)
        .join('')
        .trimEnd()}…`
    : `${text.trim()}…`;
};

function Bubble({
  message,
  mine,
  meId,
  showSender,
  showAvatar,
  highlighted,
  onOpenMoment,
  onHold,
  onReact,
  onJump,
  nameOf,
  delivery,
  seenBy,
  onRetry,
}: {
  message: Message;
  mine: boolean;
  meId: string;
  showSender: boolean;
  showAvatar: boolean;
  highlighted: boolean;
  /** My newest message: "Đã gửi" or "Đã xem" under it. */
  delivery?: 'sent' | 'seen';
  /** Readers whose newest seen message this is: their avatars under it. */
  seenBy?: User[];
  onRetry?: () => void;
  onOpenMoment: (media: ViewerMedia) => void;
  onHold: () => void;
  onReact: (emoji: string) => void;
  onJump: (id: string) => void;
  nameOf: (id: string) => string;
}) {
  const moment = message.moment;
  const quote = message.replyTo;
  const counts = tally(message.reactions, meId);
  return (
    <View style={[styles.line, mine && styles.lineMine]}>
      {showAvatar && (
        <View style={styles.sideAvatar}>
          {showSender ? <Avatar user={message.sender} size={28} /> : null}
        </View>
      )}
      <View style={{ flexShrink: 1, alignItems: mine ? 'flex-end' : 'flex-start', gap: 4 }}>
        {showSender && (
          <AppText variant="muted" style={styles.senderName}>
            {message.sender.displayName}
          </AppText>
        )}
        {quote && (
          <Pressable
            onPress={() => onJump(quote.id)}
            style={[styles.quote, mine && { alignSelf: 'flex-end' }]}>
            <AppText style={styles.quoteName} numberOfLines={1}>
              <Icon name="reply" size={11} color={Colors.textSecondary} />{' '}
              {quote.senderId === meId ? 'Bạn' : (quote.senderName ?? nameOf(quote.senderId))}
            </AppText>
            <AppText variant="muted" numberOfLines={2} style={{ fontSize: 13 }}>
              {quote.body}
            </AppText>
          </Pressable>
        )}
        {moment && (
          <Pressable
            accessibilityLabel="Xem ảnh"
            onLongPress={onHold}
            onPress={() =>
              // A voice moment has nothing to open full screen.
              moment.mediaType !== 'voice' &&
              onOpenMoment({
                uri: mediaUrl(moment.imageUrl)!,
                mediaType: moment.mediaType === 'video' ? 'video' : 'photo',
                caption: moment.caption,
              })
            }
            style={({ pressed }) => pressed && { opacity: 0.8 }}>
            {moment.mediaType === 'voice' ? (
              <View style={[styles.momentThumb, { overflow: 'hidden' }]}>
                <VoiceThumb iconSize={30} />
              </View>
            ) : moment.mediaType === 'video' ? (
              <View style={[styles.momentThumb, styles.videoThumb]}>
                <Icon name="play" size={32} color="#fff" />
              </View>
            ) : (
              <Image
                source={{ uri: mediaUrl(moment.imageUrl) }}
                style={styles.momentThumb}
                contentFit="cover"
              />
            )}
          </Pressable>
        )}
        {message.mediaUrl && message.mediaType && (
          <View
            style={[
              message.status === 'sending' && { opacity: 0.6 },
              message.status === 'failed' && styles.bubbleFailed,
              { borderRadius: 18 },
            ]}>
            <ChatMedia
              uri={message.mediaUrl}
              kind={message.mediaType}
              aspect={message.mediaAspect}
              durationMs={message.durationMs}
              onHold={onHold}
              onOpen={() =>
                message.status === 'failed'
                  ? onRetry?.()
                  : onOpenMoment({
                      uri: mediaUrl(message.mediaUrl)!,
                      mediaType: message.mediaType!,
                      caption: MEDIA_LABELS.has(message.body) ? null : message.body,
                    })
              }
            />
          </View>
        )}
        {/* A photo or video without a caption has no text bubble. */}
        {!(message.mediaUrl && MEDIA_LABELS.has(message.body)) && (
          <Pressable
            onLongPress={onHold}
            onPress={message.status === 'failed' ? onRetry : undefined}
            delayLongPress={280}
            style={({ pressed }) => [
              styles.bubble,
              mine ? styles.bubbleMine : styles.bubbleTheirs,
              message.status === 'sending' && { opacity: 0.6 },
              message.status === 'failed' && styles.bubbleFailed,
              (pressed || highlighted) && styles.bubblePressed,
            ]}>
            {message.audioUrl ? (
              <VoiceBubble
                uri={message.audioUrl}
                durationMs={message.durationMs ?? 0}
                waveform={message.waveform}
                mine={mine}
              />
            ) : (
              <AppText style={{ color: '#fff' }}>{message.body}</AppText>
            )}
          </Pressable>
        )}
        {counts.length > 0 && (
          <Animated.View entering={FadeIn} style={[styles.reactions, mine && styles.reactionsMine]}>
            {counts.map((c) => (
              <Pressable
                key={c.emoji}
                onPress={() => onReact(c.emoji)}
                accessibilityLabel={c.mine ? `Bỏ ${c.emoji}` : `Thả ${c.emoji}`}
                style={[styles.reactionChip, c.mine && styles.reactionChipMine]}>
                <AppText style={{ fontSize: 14 }}>{c.emoji}</AppText>
                {c.count > 1 && <AppText style={styles.reactionCount}>{c.count}</AppText>}
              </Pressable>
            ))}
          </Animated.View>
        )}
        {message.status === 'failed' ? (
          <AppText style={{ fontSize: 11, color: Colors.danger }}>
            Không gửi được · Chạm để thử lại
          </AppText>
        ) : (
          <AppText variant="muted" style={{ fontSize: 11 }}>
            {message.status === 'sending'
              ? 'Đang gửi…'
              : `${timeAgo(message.createdAt)}${message.editedAt ? ' · đã sửa' : ''}${
                  delivery === 'seen' ? ' · Đã xem' : delivery === 'sent' ? ' · Đã gửi' : ''
                }`}
          </AppText>
        )}
        {seenBy && <SeenBy people={seenBy} mine={mine} />}
      </View>
    </View>
  );
}

/** What holding a message opens: a row of reactions, the message, and "Trả lời". */
function MessageActions({
  message,
  meId,
  nameOf,
  onClose,
  onReact,
  onReply,
  editable,
  onEdit,
  onDelete,
}: {
  message: Message | null;
  meId: string;
  nameOf: (id: string) => string;
  onClose: () => void;
  onReact: (message: Message, emoji: string) => void;
  onReply: (message: Message) => void;
  /** Mine, text, sent under a minute ago. */
  editable: boolean;
  onEdit: (message: Message) => void;
  onDelete: (message: Message) => void;
}) {
  const insets = useSafeAreaInsets();
  const mine = message?.reactions.find((r) => r.userId === meId)?.emoji;
  // Who reacted with what, for the list under the message.
  const who = message?.reactions ?? [];
  return (
    <Modal visible={!!message} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        {message && (
          <Pressable
            onPress={() => {}}
            style={[styles.sheet, { paddingBottom: insets.bottom + Spacing.three }]}>
            <View style={styles.emojiRow}>
              {REACTIONS.map((e) => (
                <Pressable
                  key={e}
                  onPress={() => onReact(message, e)}
                  style={({ pressed }) => [
                    styles.emojiButton,
                    mine === e && styles.emojiButtonMine,
                    pressed && { transform: [{ scale: 1.25 }] },
                  ]}>
                  <AppText style={{ fontSize: 28 }}>{e}</AppText>
                </Pressable>
              ))}
            </View>

            <View style={styles.preview}>
              <AppText variant="muted" style={{ fontSize: 12 }}>
                {message.senderId === meId ? 'Bạn' : nameOf(message.senderId)} ·{' '}
                {timeAgo(message.createdAt)}
              </AppText>
              <AppText numberOfLines={4}>{message.body}</AppText>
              {who.length > 0 && (
                <AppText variant="muted" style={{ fontSize: 12, marginTop: 4 }}>
                  {who.map((r) => `${r.emoji} ${nameOf(r.userId)}`).join('   ')}
                </AppText>
              )}
            </View>

            <Pressable
              onPress={() => onReply(message)}
              style={({ pressed }) => [styles.action, pressed && styles.actionPressed]}>
              <Icon name="reply" size={20} color={Colors.text} />
              <AppText style={{ fontWeight: '600', fontSize: 16 }}>Trả lời</AppText>
            </Pressable>
            {mine && (
              <Pressable
                onPress={() => onReact(message, mine)}
                style={({ pressed }) => [styles.action, pressed && styles.actionPressed]}>
                <AppText style={{ fontSize: 18 }}>{mine}</AppText>
                <AppText style={{ fontWeight: '600', fontSize: 16 }}>Bỏ cảm xúc</AppText>
              </Pressable>
            )}
            {editable && (
              <Pressable
                onPress={() => onEdit(message)}
                style={({ pressed }) => [styles.action, pressed && styles.actionPressed]}>
                <Icon name="edit" size={20} color={Colors.text} />
                <AppText style={{ fontWeight: '600', fontSize: 16 }}>Sửa</AppText>
              </Pressable>
            )}
            {message.senderId === meId && (
              <Pressable
                onPress={() => onDelete(message)}
                style={({ pressed }) => [styles.action, pressed && styles.actionPressed]}>
                <Icon name="trash" size={20} color={Colors.danger} />
                <AppText style={{ fontWeight: '600', fontSize: 16, color: Colors.danger }}>
                  {message.audioUrl ? 'Xoá tin nhắn thoại' : 'Xoá tin nhắn'}
                </AppText>
              </Pressable>
            )}
          </Pressable>
        )}
      </Pressable>
    </Modal>
  );
}

const styles = themedStyles(() => ({
  safe: { ...screenColumn, backgroundColor: Colors.screen },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
  },
  headerTitle: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: Spacing.two + 4 },
  empty: { textAlign: 'center', padding: Spacing.five, transform: [{ scaleY: -1 }] },
  flipped: { transform: [{ scaleY: -1 }], minHeight: 360 },
  line: { flexDirection: 'row', alignItems: 'flex-end', gap: Spacing.two },
  lineMine: { justifyContent: 'flex-end' },
  sideAvatar: { width: 28, marginBottom: 22 },
  senderName: { fontSize: 12, marginLeft: Spacing.two },
  bubbleFailed: { borderWidth: 1, borderColor: Colors.danger },
  bubble: {
    maxWidth: 300,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + 2,
    borderRadius: 20,
  },
  bubbleMine: { backgroundColor: Colors.accent, borderBottomRightRadius: 6 },
  bubbleTheirs: { backgroundColor: Colors.surfaceRaised, borderBottomLeftRadius: 6 },
  bubblePressed: { opacity: 0.75 },
  quote: {
    maxWidth: 260,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    marginBottom: -10,
    paddingBottom: Spacing.two + 10,
    borderRadius: 16,
    backgroundColor: Colors.surface,
    borderLeftWidth: 3,
    borderLeftColor: Colors.textMuted,
  },
  quoteName: { fontSize: 12, fontWeight: '700', color: Colors.textSecondary },
  reactions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
    marginTop: -10,
    marginLeft: Spacing.two,
  },
  reactionsMine: { marginLeft: 0, marginRight: Spacing.two },
  reactionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    height: 24,
    borderRadius: 12,
    backgroundColor: Colors.surfaceRaised,
    borderWidth: 2,
    borderColor: Colors.background,
  },
  reactionChipMine: { backgroundColor: '#4a2433' },
  reactionCount: { fontSize: 12, fontWeight: '700', color: Colors.textSecondary },
  videoThumb: { backgroundColor: '#3a2a4a', alignItems: 'center', justifyContent: 'center' },
  momentThumb: { width: 120, height: 120, borderRadius: Radius.md },
  replyBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    marginHorizontal: Spacing.three,
    marginTop: Spacing.two,
    paddingLeft: Spacing.two,
    paddingVertical: Spacing.one,
    borderRadius: Radius.sm,
    backgroundColor: Colors.surface,
  },
  replyAccent: { width: 3, alignSelf: 'stretch', borderRadius: 2, backgroundColor: Colors.accent },
  replyLabel: { fontSize: 12, fontWeight: '700', color: Colors.accent },
  lockedBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    margin: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
    borderRadius: Radius.lg,
    backgroundColor: Colors.surface,
  },
  typingNote: { fontSize: 12, color: Colors.accent, fontWeight: '600' },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.two,
    padding: Spacing.three,
    paddingTop: Spacing.two,
  },
  mediaButtons: { flexDirection: 'row', height: 44, alignItems: 'center', gap: 2 },
  mediaButton: { width: 36, height: 44, alignItems: 'center', justifyContent: 'center' },
  input: {
    flex: 1,
    minHeight: 44,
    maxHeight: 120,
    borderRadius: 22,
    backgroundColor: Colors.surface,
    color: Colors.text,
    fontSize: 16,
    paddingHorizontal: Spacing.three,
    paddingTop: 12,
    paddingBottom: 12,
  },
  send: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  voiceCancel: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  voiceBar: {
    flex: 1,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderRadius: 22,
    paddingHorizontal: Spacing.three,
    backgroundColor: Colors.accentSoft,
  },
  voiceDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#FF3B30' },
  voiceClock: { color: Colors.text, fontWeight: '700', fontVariant: ['tabular-nums'] },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' },
  sheet: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    gap: Spacing.three,
    padding: Spacing.three,
    borderTopLeftRadius: Radius.lg,
    borderTopRightRadius: Radius.lg,
    backgroundColor: Colors.surface,
  },
  emojiRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: Spacing.one,
    borderRadius: Radius.pill,
    backgroundColor: Colors.surfaceRaised,
  },
  emojiButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emojiButtonMine: { backgroundColor: Colors.accentSoft },
  preview: {
    gap: 2,
    padding: Spacing.three,
    borderRadius: Radius.md,
    backgroundColor: Colors.background,
  },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    height: 50,
    paddingHorizontal: Spacing.three,
    borderRadius: Radius.md,
    backgroundColor: Colors.surfaceRaised,
  },
  actionPressed: { backgroundColor: Colors.border },
}));
