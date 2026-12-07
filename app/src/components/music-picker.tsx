import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import Animated, { FadeIn, FadeOut, SlideInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Colors, Radius, Spacing } from '@/constants/theme';
import { api } from '@/lib/api';
import { useSongPlayback } from '@/lib/music';
import { useTouchScroll } from '@/lib/touch-scroll';
import type { Song } from '@/lib/types';
import { Icon } from './icon';
import { AppText, Button, IconButton } from './ui';
import { themedStyles } from '@/lib/themed-styles';
import { PicLoader } from '@/components/pic-loader';

/**
 * Pick a song for a moment: what's most played in Vietnam, or search by song or artist.
 * Tap a song to hear its preview; "Chọn" attaches it.
 */
export function MusicPicker({
  visible,
  selected,
  onPick,
  onClose,
  embedded = false,
}: {
  visible: boolean;
  selected: Song | null;
  onPick: (song: Song | null) => void;
  onClose: () => void;
  /**
   * Drawn inside the screen that holds it, not as a Modal of its own: for use inside
   * another Modal (on iOS, a Modal inside a Modal can leave the screen stuck black).
   */
  embedded?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [query, setQuery] = useState('');
  const [top, setTop] = useState<Song[] | null>(null);
  const [results, setResults] = useState<Song[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** The song being listened to in the sheet. */
  const [trying, setTrying] = useState<Song | null>(null);
  useSongPlayback(trying, visible);

  /** Bumped by "Thử lại". */
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!visible || top) return;
    api
      .topMusic()
      .then(setTop)
      .catch((e) => setError((e as Error).message));
  }, [visible, top, attempt]);

  // Search as you type, after a short pause.
  useEffect(() => {
    const q = query.trim();
    if (!q) return;
    const t = setTimeout(() => {
      setLoading(true);
      setError(null);
      api
        .searchMusic(q)
        .then(setResults)
        .catch((e) => setError((e as Error).message))
        .finally(() => setLoading(false));
    }, 350);
    return () => clearTimeout(t);
  }, [query, attempt]);

  function close() {
    setTrying(null);
    onClose();
  }

  const searching = query.trim().length > 0;
  const list = searching ? results : top;
  const [listView, setListView] = useState<FlatList<Song> | null>(null);
  // iPhone Safari wouldn't scroll the list by swiping: it follows the finger itself.
  useTouchScroll(listView, visible && !!list?.length);

  const sheet = (
    <>
      <Pressable style={styles.backdrop} onPress={close} />
      <Animated.View
        entering={embedded ? SlideInDown.duration(280) : undefined}
        style={[
          styles.sheet,
          { height: Math.min(height * 0.78, 680), paddingBottom: insets.bottom + Spacing.two },
        ]}>
        <View style={styles.handle} />
        <View style={styles.header}>
          <AppText variant="heading">Thêm nhạc</AppText>
          <IconButton name="close" size={18} onPress={close} />
        </View>

        <View style={styles.search}>
          <Icon name="search" size={16} color={Colors.textMuted} />
          <TextInput
            value={query}
            onChangeText={(v) => {
              setQuery(v);
              if (!v.trim()) setResults(null);
            }}
            placeholder="Tìm bài hát hoặc ca sĩ…"
            placeholderTextColor={Colors.textMuted}
            autoCorrect={false}
            returnKeyType="search"
            style={styles.searchInput}
          />
          {loading && <ActivityIndicator size="small" color={Colors.textSecondary} />}
        </View>

        {selected && (
          <Pressable
            onPress={() => {
              onPick(null);
              close();
            }}
            style={({ pressed }) => [styles.remove, pressed && { opacity: 0.7 }]}>
            <Icon name="close" size={14} color={Colors.danger} />
            <AppText style={{ color: Colors.danger, fontWeight: '600' }}>
              Bỏ nhạc “{selected.title}”
            </AppText>
          </Pressable>
        )}

        <AppText variant="caption" style={styles.section}>
          {searching ? 'Kết quả' : '🔥 Đang thịnh hành tại Việt Nam'}
        </AppText>

        {error && !list?.length ? (
          <View style={{ alignItems: 'center', gap: Spacing.three, padding: Spacing.four }}>
            <AppText style={[styles.note, { padding: 0 }]}>{error}</AppText>
            <Button
              title="Thử lại"
              variant="secondary"
              onPress={() => {
                setError(null);
                setAttempt((n) => n + 1);
              }}
            />
          </View>
        ) : !list ? (
          <PicLoader label="Đang tải nhạc" compact />
        ) : (
          // The box takes the rest of the sheet and the list fills it exactly, so the list
          // always has a fixed height to scroll in. Sized by flex alone, it could grow past
          // the sheet's bottom, and only the first ~6 of the 50 songs could be reached.
          <View style={styles.listBox}>
            <FlatList
              ref={setListView}
              data={list}
              keyExtractor={(s) => s.id}
              style={StyleSheet.absoluteFill}
              nestedScrollEnabled
              initialNumToRender={20}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{
                paddingHorizontal: Spacing.two,
                paddingBottom: Spacing.five,
              }}
              ListEmptyComponent={
                <AppText style={styles.note}>Không tìm thấy bài nào. Thử tên khác nhé.</AppText>
              }
              renderItem={({ item, index }) => {
                const on = trying?.id === item.id;
                return (
                  <Pressable
                    onPress={() => setTrying(on ? null : item)}
                    style={({ pressed }) => [
                      styles.row,
                      (on || pressed) && { backgroundColor: Colors.surfaceRaised },
                    ]}>
                    {!searching && <AppText style={styles.rank}>{index + 1}</AppText>}
                    <View>
                      <Image source={{ uri: item.artworkUrl }} style={styles.cover} />
                      <View style={styles.playBadge}>
                        <Icon name={on ? 'pause' : 'play'} size={12} color="#fff" />
                      </View>
                    </View>
                    <View style={{ flex: 1 }}>
                      <AppText style={{ fontWeight: '700' }} numberOfLines={1}>
                        {item.title}
                      </AppText>
                      <AppText variant="muted" numberOfLines={1} style={{ fontSize: 13 }}>
                        {item.artist}
                      </AppText>
                    </View>
                    {on ? (
                      <Button
                        title="Chọn"
                        style={styles.pick}
                        onPress={() => {
                          onPick(item);
                          close();
                        }}
                      />
                    ) : selected?.id === item.id ? (
                      <Icon name="checkCircle" size={20} color={Colors.accent} />
                    ) : null}
                  </Pressable>
                );
              }}
            />
          </View>
        )}
        <AppText variant="muted" style={styles.credit}>
          Nghe thử 30 giây · Nguồn: Apple Music
        </AppText>
      </Animated.View>
    </>
  );

  if (embedded)
    return visible ? (
      <Animated.View
        entering={FadeIn.duration(200)}
        exiting={FadeOut.duration(180)}
        style={[StyleSheet.absoluteFill, styles.embedded]}>
        {sheet}
      </Animated.View>
    ) : null;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close}>
      {sheet}
    </Modal>
  );
}

const styles = themedStyles(() => ({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)' },
  embedded: { zIndex: 50, justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: Radius.lg,
    borderTopRightRadius: Radius.lg,
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    overflow: 'hidden',
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 5,
    borderRadius: 3,
    backgroundColor: Colors.border,
    marginTop: Spacing.two,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    marginHorizontal: Spacing.three,
    height: 44,
    paddingHorizontal: Spacing.three,
    borderRadius: Radius.pill,
    backgroundColor: Colors.surfaceRaised,
  },
  searchInput: { flex: 1, color: Colors.text, fontSize: 15, height: '100%' },
  remove: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    marginHorizontal: Spacing.three,
    marginTop: Spacing.two,
    padding: Spacing.two,
  },
  section: {
    color: Colors.textSecondary,
    paddingHorizontal: Spacing.three,
    marginTop: Spacing.three,
    marginBottom: Spacing.one,
  },
  listBox: { flex: 1, minHeight: 0, overflow: 'hidden' },
  note: { color: Colors.textSecondary, textAlign: 'center', padding: Spacing.four },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.two,
    borderRadius: Radius.sm,
  },
  rank: { width: 20, textAlign: 'center', color: Colors.textMuted, fontWeight: '800' },
  cover: { width: 48, height: 48, borderRadius: 10, backgroundColor: Colors.surfaceRaised },
  playBadge: {
    position: 'absolute',
    right: -4,
    bottom: -4,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: Colors.accent,
    borderWidth: 2,
    borderColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pick: { height: 36, paddingHorizontal: Spacing.three },
  credit: { textAlign: 'center', fontSize: 11, paddingTop: Spacing.two },
}));
