import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { Colors, Radius, Spacing } from '@/constants/theme';
import { api } from '@/lib/api';
import { useSongPlayback } from '@/lib/music';
import type { Group, LyricLine, Song, User } from '@/lib/types';
import { CaptionBadge } from './caption-badge';
import { Icon } from './icon';
import { LyricsView } from './lyrics-view';
import { MusicPicker } from './music-picker';
import { RecipientPicker } from './recipient-picker';
import { AppText, IconButton } from './ui';
import { themedStyles } from '@/lib/themed-styles';

/**
 * Post a song with no photo: its lyrics run in the frame, karaoke style, and its name
 * is the caption. The preview is only 30 seconds from somewhere in the song, so you tap
 * the line being sung once to line the lyrics up with it.
 */
export function LyricsComposer({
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
  const size = Math.min(width - Spacing.three * 2, height * 0.5, 560);
  const [song, setSong] = useState<Song | null>(null);
  /** The same, readable at once (the picker calls onPick then onClose in one go). */
  const songRef = useRef<Song | null>(null);
  const [picking, setPicking] = useState(false);
  const [lyrics, setLyrics] = useState<{ id: number; lines: LyricLine[] } | null>(null);
  const [loadingLyrics, setLoadingLyrics] = useState(false);
  const [offsetMs, setOffsetMs] = useState<number | undefined>();
  /** Lining the lyrics up by itself: the server listens to the preview. */
  const [sync, setSync] = useState<'idle' | 'listening' | 'done' | 'failed'>('idle');
  const [listenStarted, setListenStarted] = useState(0);
  const giveUp = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** The poster lined it up by hand: a late automatic answer doesn't overrule them. */
  const tapped = useRef(false);
  const [recipients, setRecipients] = useState<string[]>([]);
  const [groupTargets, setGroupTargets] = useState<string[]>(
    defaultGroupId ? [defaultGroupId] : [],
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Straight to the music list when opened; closing it with nothing picked closes all.
  const [wasVisible, setWasVisible] = useState(visible);
  if (wasVisible !== visible) {
    setWasVisible(visible);
    if (visible) {
      setPicking(true);
      setGroupTargets(defaultGroupId ? [defaultGroupId] : []);
    }
  }

  const playing = useSongPlayback(song, visible && !picking);

  useEffect(() => {
    if (!song) return;
    let cancelled = false;
    (async () => {
      let found: Awaited<ReturnType<typeof api.lyrics>> = null;
      try {
        found = await api.lyrics(song);
      } catch {}
      if (cancelled) return;
      setLyrics(found);
      setLoadingLyrics(false);
      if (!found) return;
      // Then find where the 30-second preview sits in the song, by itself. After
      // SYNC_WAIT_MS without an answer, tapping the line being sung takes over; an answer
      // arriving later is still used if nothing was tapped meanwhile.
      setSync('listening');
      setListenStarted(Date.now());
      giveUp.current = setTimeout(() => {
        if (!cancelled) setSync((s) => (s === 'listening' ? 'failed' : s));
      }, SYNC_WAIT_MS);
      try {
        const { offsetMs: heard } = await api.syncLyrics(song.previewUrl, found.id);
        if (cancelled) return;
        if (heard === null) setSync((s) => (s === 'listening' ? 'failed' : s));
        else if (!tapped.current) {
          setOffsetMs(heard);
          setSync('done');
        }
      } catch {
        if (!cancelled) setSync((s) => (s === 'listening' ? 'failed' : s));
      } finally {
        if (giveUp.current) clearTimeout(giveUp.current);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [song]);

  function pick(next: Song | null) {
    if (!next) return;
    songRef.current = next;
    setSong(next);
    setLyrics(null);
    setLoadingLyrics(true);
    setOffsetMs(undefined);
    setSync('idle');
    tapped.current = false;
    setError(null);
  }

  function reset() {
    songRef.current = null;
    setSong(null);
    setLyrics(null);
    setOffsetMs(undefined);
    setSync('idle');
    tapped.current = false;
    if (giveUp.current) clearTimeout(giveUp.current);
    setRecipients([]);
    setError(null);
    setBusy(false);
  }

  function close() {
    reset();
    onClose();
  }

  /**
   * Only if it couldn't line up by itself: the tapped line is being sung right now,
   * which fixes where the preview sits.
   */
  function align(line: LyricLine, previewMs: number) {
    if (Platform.OS !== 'web') void Haptics.selectionAsync();
    tapped.current = true;
    setOffsetMs(Math.round(line.timeMs - previewMs));
    setSync('done');
  }

  async function send() {
    if (!song || busy) return;
    setBusy(true);
    setError(null);
    try {
      const base = {
        music: song,
        // Still listening: the server finishes the same job and uses its answer.
        lyricsId: lyrics?.id,
        lyricsOffsetMs: lyrics ? offsetMs : undefined,
      };
      if (groupTargets.length)
        for (const groupId of groupTargets)
          await api.createLyricsMoment({ ...base, recipientIds: [], groupId });
      else await api.createLyricsMoment({ ...base, recipientIds: recipients });
      if (Platform.OS !== 'web')
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      reset();
      onSent();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={close}>
      {/* A Modal is its own window on iOS: it needs its own safe-area measurements, or
          the top bar sits under the status bar and the notch. */}
      <SafeAreaProvider>
        <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
          <View style={styles.header}>
            <IconButton name="close" onPress={close} />
            <AppText variant="heading">Đăng nhạc</AppText>
            <View style={{ width: 44 }} />
          </View>

          <View style={styles.body}>
            {song ? (
              <Animated.View
                entering={FadeIn}
                style={[styles.frame, { width: size, height: size }]}>
                <LyricsView
                  song={song}
                  lines={lyrics?.lines}
                  offsetMs={offsetMs}
                  size={size}
                  live={playing}
                  onLinePress={
                    lyrics && sync === 'failed' && offsetMs === undefined ? align : undefined
                  }
                />
                {sync === 'listening' && (
                  <View style={styles.listening} pointerEvents="none">
                    <ActivityIndicator size="small" color="#fff" />
                    <AppText style={styles.listeningText}>Đang nghe để khớp lời…</AppText>
                  </View>
                )}
                {loadingLyrics && (
                  <View style={styles.loading}>
                    <ActivityIndicator color="#fff" />
                    <AppText style={{ color: '#fff' }}>Đang tìm lời bài hát…</AppText>
                  </View>
                )}
                <View style={styles.caption} pointerEvents="none">
                  <CaptionBadge text={song.title} style={{ kind: 'text', icon: '🎵' }} />
                </View>
              </Animated.View>
            ) : (
              <View style={[styles.frame, styles.empty, { width: size, height: size }]}>
                <Icon name="music" size={48} color={Colors.textMuted} />
                <AppText variant="muted">Chọn một bài hát để bắt đầu</AppText>
              </View>
            )}

            {song && (
              <View style={styles.status}>
                {loadingLyrics ? null : !lyrics ? (
                  <AppText variant="muted" style={styles.statusText}>
                    Bài này chưa có lời đồng bộ — bạn bè sẽ thấy đĩa nhạc quay.
                  </AppText>
                ) : sync === 'listening' ? (
                  <ListeningStatus since={listenStarted} />
                ) : sync === 'failed' && offsetMs === undefined ? (
                  <AppText style={[styles.statusText, { color: Colors.accent }]}>
                    Chưa tự nhận ra được — hãy chạm vào câu đang được hát để khớp lời
                  </AppText>
                ) : (
                  <AppText style={[styles.statusText, { color: '#43E5A0' }]}>
                    ✓ Lời đã tự khớp với nhạc
                  </AppText>
                )}
              </View>
            )}

            <View style={styles.actions}>
              <Pressable
                onPress={() => setPicking(true)}
                style={({ pressed }) => [styles.change, pressed && { opacity: 0.7 }]}>
                {song ? (
                  <Image source={{ uri: song.artworkUrl }} style={styles.changeCover} />
                ) : (
                  <Icon name="music" size={18} color={Colors.text} />
                )}
                <AppText variant="caption">{song ? 'Đổi bài' : 'Chọn bài'}</AppText>
              </Pressable>
              <Pressable
                style={[styles.send, (!song || busy) && { opacity: 0.45 }]}
                disabled={!song || busy}
                onPress={send}>
                {busy ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Icon name="send" size={30} color="#fff" />
                )}
              </Pressable>
              <View style={{ width: 88 }} />
            </View>
            {error && <AppText style={styles.error}>{error}</AppText>}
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

          <MusicPicker
            embedded
            visible={picking}
            selected={song}
            onPick={pick}
            onClose={() => {
              setPicking(false);
              // Closed without picking anything (and nothing picked before): leave.
              if (!songRef.current) close();
            }}
          />
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}

/** How long to wait for the server to line the lyrics up before asking for a tap. */
const SYNC_WAIT_MS = 30_000;

/** "Listening…" with the seconds left before tapping takes over. */
function ListeningStatus({ since }: { since: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1_000);
    return () => clearInterval(t);
  }, []);
  const left = Math.max(0, Math.ceil((since + SYNC_WAIT_MS - now) / 1_000));
  return (
    <AppText variant="muted" style={styles.statusText}>
      🎧 PicCap đang nghe đoạn nhạc để lời chạy đúng câu đang hát… ({left}s)
    </AppText>
  );
}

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
  frame: {
    borderRadius: Radius.photo,
    overflow: 'hidden',
    backgroundColor: Colors.surface,
  },
  empty: { alignItems: 'center', justifyContent: 'center', gap: Spacing.two },
  loading: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  caption: {
    position: 'absolute',
    bottom: Spacing.three,
    left: 40,
    right: 40,
    alignItems: 'center',
  },
  status: { minHeight: 36, justifyContent: 'center', paddingHorizontal: Spacing.four },
  listening: {
    position: 'absolute',
    top: Spacing.three,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: 6,
    borderRadius: Radius.pill,
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  listeningText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  statusText: { textAlign: 'center', fontSize: 13, fontWeight: '600' },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    paddingHorizontal: Spacing.four,
  },
  change: { width: 88, alignItems: 'center', gap: 4 },
  changeCover: { width: 44, height: 44, borderRadius: 12 },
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
