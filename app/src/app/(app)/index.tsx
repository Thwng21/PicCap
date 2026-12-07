import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import {
  Alert,
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
  type ViewStyle,
} from 'react-native';
import Animated, {
  Extrapolation,
  FadeIn,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CameraComposer } from '@/components/camera-composer';
import {
  AuthorFilterDropdown,
  filterKey,
  filterQuery,
  type AuthorFilter,
} from '@/components/author-filter-sheet';
import {
  FloatLayer,
  MomentActions,
  MomentActivity,
  MomentHeader,
  MomentPage,
  MomentPhoto,
  ReactionBar,
  ShareMomentButton,
  useFloats,
} from '@/components/moment-page';
import { AppText, Avatar, EmptyState, IconButton } from '@/components/ui';
import { Colors, Spacing, Theme } from '@/constants/theme';
import { ThemeBackdrop } from '@/components/theme-backdrop';
import { api } from '@/lib/api';
import { useMe } from '@/lib/auth';
import { useGroups } from '@/lib/groups';
import { useUnread } from '@/lib/unread';
import { SIDEBAR_WIDTH, useDesktop } from '@/lib/layout';
import { useRealtime } from '@/lib/realtime';
import type { Moment, Reaction, User } from '@/lib/types';
import { themedStyles } from '@/lib/themed-styles';

type Page = { kind: 'camera' } | { kind: 'moment'; moment: Moment } | { kind: 'empty' };

const FEED_HEADER = 52;
/** The author / time row just above the photo. */
const META = 44;
/** The reply field under the photo. */
const REPLY = 52;
/** The fixed reaction bar above the nav. */
const BAR = 48;
/** Between the photo and what's above and below it. */
const GAP = 14;
/** Between one photo and the next as they scroll. */
const PHOTO_GAP = 28;
/** The Locket-style bar under every moment: timeline · shutter · messages. */
const FEED_NAV = 84;

/**
 * react-native-web ignores snapToOffsets, so a swipe in a browser flew past several
 * moments. There the browser snaps instead (CSS scroll snap): `snapList` on the
 * scrolling list, `snapItem` on each page, and `always` stops at every page on the way.
 */
const ON_WEB = Platform.OS === 'web';
const snapList = (ON_WEB ? { scrollSnapType: 'y mandatory' } : null) as ViewStyle | null;
const snapItem = (align: 'start' | 'center', marginTop = 0) =>
  (ON_WEB
    ? { scrollSnapAlign: align, scrollSnapStop: 'always', scrollMarginTop: marginTop }
    : null) as ViewStyle | null;

/**
 * Home: the camera on top; swipe up for everyone's moments, newest first, one per page.
 * New moments from friends slide in live over the realtime socket.
 */
export default function HomeScreen() {
  const me = useMe();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const list = useRef<FlatList<Page>>(null);
  /** On a laptop: camera on the left, the feed scrolling on the right. */
  const desktop = useDesktop();
  const feedList = useRef<FlatList<Moment>>(null);
  /** The feed card most in view on a laptop, which plays its video. */
  const [desktopIndex, setDesktopIndex] = useState(0);
  const [onFeedViewable] = useState(
    () =>
      ({ viewableItems }: { viewableItems: { index?: number | null }[] }) => {
        const index = viewableItems[0]?.index;
        if (index != null) setDesktopIndex(index);
      },
  );

  const [moments, setMoments] = useState<Moment[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [page, setPage] = useState(0);
  const [hasDraft, setHasDraft] = useState(false);
  const [draggingSticker, setDraggingSticker] = useState(false);
  /** Moments that arrived while you were deeper in the feed. */
  const [freshCount, setFreshCount] = useState(0);

  const [friends, setFriends] = useState<User[]>([]);
  const [incoming, setIncoming] = useState(0);
  const { total: unread, refresh: refreshUnread } = useUnread();
  const groups = useGroups();
  const groupsById = new Map(groups.map((g) => [g.id, g]));

  /** Whose moments (or which group's) the feed shows; picked from the title at the top. */
  const [author, setAuthor] = useState<AuthorFilter>(null);
  const authorKey = filterKey(author);
  const authorId = author?.kind === 'user' ? author.user.id : undefined;
  const groupId = author?.kind === 'group' ? author.group.id : undefined;

  async function chooseAuthor(next: AuthorFilter) {
    if (filterKey(next) === authorKey) return;
    setAuthor(next);
    setFreshCount(0);
    try {
      const p = await api.moments({ ...filterQuery(next), limit: 20 });
      setMoments(p.items);
      setCursor(p.nextCursor);
    } catch {}
    // Stay on the feed, back at its newest moment.
    if (desktop) feedList.current?.scrollToOffset({ offset: 0, animated: false });
    else toFeed(false);
  }

  useFocusEffect(
    useCallback(() => {
      api
        .friends()
        .then(setFriends)
        .catch(() => {});
      api
        .friendRequests()
        .then((r) => setIncoming(r.incoming.length))
        .catch(() => {});
      refreshUnread();
      api
        .moments({ authorId, groupId, limit: 20 })
        .then((p) => {
          setMoments(p.items);
          setCursor(p.nextCursor);
        })
        .catch(() => {});
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [authorKey]),
  );

  useRealtime((event) => {
    switch (event.type) {
      case 'moment.created':
        // Only what the feed is showing: everyone, the person or the group picked.
        if (authorId && event.moment.author.id !== authorId) break;
        if (groupId && !(event.moment.groupIds ?? [event.moment.groupId]).includes(groupId)) break;
        setMoments((list) =>
          list.some((m) => m.id === event.moment.id) ? list : [event.moment, ...list],
        );
        if (event.moment.author.id !== me.id && page > 1) setFreshCount((n) => n + 1);
        break;
      case 'moment.updated':
        // The AI's reactions for a photo arrive a few seconds after it does.
        setMoments((list) =>
          list.map((m) => (m.id === event.momentId ? { ...m, ...event.changes } : m)),
        );
        break;
      case 'reaction.created':
        setMoments((list) =>
          list.map((m) =>
            m.id === event.momentId ? { ...m, reactions: [...m.reactions, event.reaction] } : m,
          ),
        );
        break;
    }
  });

  async function loadMore() {
    if (!cursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const p = await api.moments({ authorId, groupId, before: cursor, limit: 20 });
      setMoments((list) => [...list, ...p.items.filter((m) => !list.some((x) => x.id === m.id))]);
      setCursor(p.nextCursor);
    } finally {
      setLoadingMore(false);
    }
  }

  function onReacted(momentId: string, r: Reaction) {
    setMoments((list) =>
      list.map((m) => (m.id === momentId ? { ...m, reactions: [...m.reactions, r] } : m)),
    );
  }

  function confirmDelete(m: Moment) {
    const run = async () => {
      await api.deleteMoment(m.id);
      setMoments((list) => list.filter((x) => x.id !== m.id));
    };
    if (Platform.OS === 'web') {
      if (window.confirm('Xoá khoảnh khắc này?')) void run();
      return;
    }
    Alert.alert('Xoá khoảnh khắc?', 'Bạn bè sẽ không còn thấy nó.', [
      { text: 'Huỷ', style: 'cancel' },
      { text: 'Xoá', style: 'destructive', onPress: run },
    ]);
  }

  /**
   * The phone feed keeps the parts above the photo (filter, author, time) and below it
   * (reply, reactions, nav) still, and only the photos scroll between them. The list
   * holds the camera (a whole screen) then one photo per row, snapping each photo into
   * the window between the two.
   */
  /** Fixed at the top: your avatar and the filter. */
  const headerBottom = insets.top + FEED_HEADER;
  /** Fixed at the bottom: the reaction bar, then the nav. */
  const navTop = height - FEED_NAV - insets.bottom;
  const barTop = navTop - BAR;
  // Between them scrolls one row per moment: who and when, the photo, the reply field.
  const fit = barTop - headerBottom - META - GAP - REPLY - GAP;
  const size = Math.max(160, Math.min(width - Spacing.two * 2, fit, 600));
  // Spare height (a phone tall enough) is split above and below the row.
  const rowTop = headerBottom + Math.max(0, (fit - size) / 2);
  const photoTop = rowTop + META;
  // Each row fills the window, so the next one starts out of sight under the bar.
  const pitch = Math.max(META + size + GAP + REPLY, barTop - rowTop) + PHOTO_GAP;
  /** Scroll offset where the first row sits in its window. */
  const feedStart = height - rowTop;
  const feedCount = Math.max(1, moments.length);
  const snapOffsets = [0, ...Array.from({ length: feedCount }, (_, i) => feedStart + i * pitch)];

  function toFeed(animated = true) {
    list.current?.scrollToOffset({ offset: feedStart, animated });
  }

  const scrollY = useSharedValue(0);
  const pageRef = useRef(0);
  function onPage(p: number) {
    if (p === pageRef.current) return;
    pageRef.current = p;
    setPage(p);
    // Reaching the top of the feed means you've seen what's new.
    if (p <= 1) setFreshCount(0);
  }
  // Scrolling is followed on the UI thread (the fade below never waits for JS); React
  // hears only when the page in view changes.
  const lastPage = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler(
    (e) => {
      const y = e.contentOffset.y;
      scrollY.set(y);
      const p =
        y < feedStart / 2
          ? 0
          : 1 + Math.min(feedCount - 1, Math.max(0, Math.round((y - feedStart) / pitch)));
      if (p !== lastPage.get()) {
        lastPage.set(p);
        scheduleOnRN(onPage, p);
      }
    },
    [feedStart, feedCount, pitch],
  );
  // The fixed parts fade in as the feed comes up from under the camera.
  const chromeStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      scrollY.get(),
      [feedStart * 0.45, feedStart * 0.9],
      [0, 1],
      Extrapolation.CLAMP,
    ),
  }));

  const current = page > 0 ? moments[page - 1] : moments[0];
  const { floats, burst, remove } = useFloats();

  const pages: Page[] = [
    { kind: 'camera' },
    ...(moments.length
      ? moments.map((moment) => ({ kind: 'moment' as const, moment }))
      : [{ kind: 'empty' as const }]),
  ];

  const authorTitle = !author
    ? 'Mọi người'
    : author.kind === 'group'
      ? `Nhóm ${author.group.name}`
      : author.user.id === me.id
        ? 'Bạn'
        : author.user.displayName;
  const emptyFeed = (
    <EmptyState
      title={author ? `${authorTitle} chưa có khoảnh khắc nào` : 'Chưa có khoảnh khắc nào'}
      subtitle={
        author?.kind === 'group'
          ? 'Chụp ảnh và chọn nhóm này ở mục "Gửi tới" để đăng vào nhóm.'
          : author
            ? 'Chọn "Mọi người" ở trên để xem tất cả.'
            : 'Khi bạn bè đăng ảnh hay video, chúng sẽ hiện ở đây ngay lập tức.'
      }
    />
  );
  const authorPill = (
    <AuthorFilterDropdown
      me={me}
      friends={friends}
      groups={groups}
      selected={author}
      onPick={chooseAuthor}
    />
  );

  if (desktop) {
    // The content area beside the sidebar, split into the camera and the feed.
    const contentWidth = width - SIDEBAR_WIDTH;
    const cameraWidth = Math.min(560, Math.max(420, contentWidth * 0.48));
    const feedWidth = contentWidth - cameraWidth;
    const cardSize = Math.min(560, feedWidth - Spacing.five * 2, height - 280);
    const cardHeight = cardSize + 250;
    return (
      <View style={[styles.root, styles.desktopRoot]}>
        <View style={[styles.desktopCamera, { width: cameraWidth }]}>
          <CameraComposer
            width={cameraWidth}
            height={height}
            active
            friends={friends}
            groups={groups}
            defaultGroupId={groupId}
            incoming={incoming}
            unread={unread}
            onDraftChange={setHasDraft}
            onStickerDrag={setDraggingSticker}
            latest={moments[0] ?? null}
            onOpenFeed={() => feedList.current?.scrollToOffset({ offset: 0, animated: true })}
          />
        </View>
        <View style={styles.desktopFeed}>
          <View style={styles.desktopFeedHeader}>{authorPill}</View>
          <FlatList
            ref={feedList}
            data={moments}
            keyExtractor={(m) => m.id}
            style={snapList}
            contentContainerStyle={styles.desktopFeedList}
            showsVerticalScrollIndicator={false}
            onEndReachedThreshold={1.5}
            onEndReached={loadMore}
            onViewableItemsChanged={onFeedViewable}
            viewabilityConfig={{ itemVisiblePercentThreshold: 60 }}
            ListEmptyComponent={<View style={styles.desktopEmpty}>{emptyFeed}</View>}
            renderItem={({ item, index }) => (
              <View style={[styles.desktopCard, snapItem('center')]}>
                <MomentPage
                  moment={item}
                  group={item.groupId ? groupsById.get(item.groupId) : undefined}
                  meId={me.id}
                  size={cardSize}
                  height={cardHeight}
                  active={index === desktopIndex}
                  onDelete={confirmDelete}
                  onReacted={onReacted}
                />
              </View>
            )}
          />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <Animated.FlatList
        ref={list}
        data={pages}
        style={snapList}
        keyExtractor={(p, i) => (p.kind === 'moment' ? p.moment.id : `${p.kind}-${i}`)}
        showsVerticalScrollIndicator={false}
        decelerationRate="fast"
        snapToOffsets={snapOffsets}
        snapToEnd={false}
        disableIntervalMomentum
        // A draft waiting to be sent, or a sticker under a finger, pins the camera page.
        scrollEnabled={!hasDraft && !draggingSticker}
        getItemLayout={(_, index) =>
          index === 0
            ? { length: height, offset: 0, index }
            : { length: pitch, offset: height + (index - 1) * pitch, index }
        }
        onScroll={onScroll}
        scrollEventThrottle={16}
        onEndReachedThreshold={2}
        onEndReached={loadMore}
        windowSize={5}
        // Room under the last photo, so it too can snap into the window.
        ListFooterComponent={<View style={{ height: Math.max(0, feedStart - pitch) }} />}
        renderItem={({ item, index }) => {
          if (item.kind === 'camera') {
            return (
              <View style={snapItem('start')}>
                <CameraComposer
                  height={height}
                  active={page === 0}
                  friends={friends}
                  groups={groups}
                  defaultGroupId={groupId}
                  incoming={incoming}
                  unread={unread}
                  onDraftChange={setHasDraft}
                  onStickerDrag={setDraggingSticker}
                  latest={moments[0] ?? null}
                  onOpenFeed={() => toFeed()}
                />
              </View>
            );
          }
          return (
            // On web a row snaps `rowTop` below the window's top, like snapOffsets on devices.
            <View style={[styles.photoRow, { height: pitch }, snapItem('start', rowTop)]}>
              {item.kind === 'empty' ? (
                <View style={[styles.empty, { height: META + size }]}>{emptyFeed}</View>
              ) : (
                <>
                  <View style={[styles.metaRow, { height: META }]}>
                    <MomentHeader moment={item.moment} meId={me.id} onDelete={confirmDelete} />
                  </View>
                  <MomentPhoto moment={item.moment} size={size} active={page === index} noShare />
                  <View style={{ height: GAP }} />
                  <MomentActions
                    moment={item.moment}
                    meId={me.id}
                    group={item.moment.groupId ? groupsById.get(item.moment.groupId) : undefined}
                    width={size}
                    onReacted={onReacted}
                    onBurst={(e) => burst(e, size)}
                    reactions={false}
                  />
                </>
              )}
            </View>
          );
        }}
      />

      {/* Fixed at the top: your avatar and the filter. */}
      <Animated.View
        pointerEvents={page > 0 ? 'box-none' : 'none'}
        style={[styles.topChrome, { height: rowTop - 2, paddingTop: insets.top }, chromeStyle]}>
        {/* The theme's pattern, lined up with the page's, so the bar doesn't show as a band. */}
        <ChromeBackdrop top={0} width={width} height={height} />
        <View style={styles.feedHeader}>
          <Pressable
            accessibilityLabel="Tài khoản của bạn"
            onPress={() => router.push('/profile')}
            style={({ pressed }) => [styles.meButton, pressed && { opacity: 0.7 }]}>
            <Avatar user={me} size={36} ring />
          </Pressable>
          {authorPill}
          {/* Share the moment in view (out of the photo, beside the filter). */}
          {page > 0 && current && (
            <View style={styles.shareButton}>
              <ShareMomentButton moment={current} />
            </View>
          )}
        </View>
      </Animated.View>

      {/* Fixed at the bottom: the reactions for the photo in view (they change as you
          scroll), then the nav bar. */}
      <Animated.View
        pointerEvents={page > 0 ? 'box-none' : 'none'}
        style={[styles.bottomChrome, { top: barTop, paddingBottom: insets.bottom }, chromeStyle]}>
        <ChromeBackdrop top={-barTop} width={width} height={height} />
        <View style={[styles.barSlot, { height: BAR }]}>
          {current && current.author.id !== me.id ? (
            <View style={{ width: size }}>
              <ReactionBar
                moment={current}
                meId={me.id}
                onReacted={onReacted}
                onBurst={(e) => burst(e, size)}
              />
            </View>
          ) : current?.reactions.length ? (
            // Who reacted to my moment: here, not under the photo, where this bar hid it.
            <Animated.View key={current.id} entering={FadeIn}>
              <MomentActivity moment={current} width={size} compact />
            </Animated.View>
          ) : current ? (
            <Animated.Text key={current.id} entering={FadeIn} style={styles.barNote}>
              Khoảnh khắc của bạn ✨
            </Animated.Text>
          ) : null}
        </View>
        <View style={styles.feedNav}>
          <IconButton
            name="grid"
            size={24}
            style={styles.navSide}
            accessibilityLabel="Lịch sử"
            onPress={() => router.push('/history')}
          />
          <Pressable
            accessibilityLabel="Về trang chụp ảnh"
            onPress={() => list.current?.scrollToOffset({ offset: 0, animated: true })}
            style={({ pressed }) => [
              styles.navShutter,
              pressed && { transform: [{ scale: 0.92 }] },
            ]}>
            <View style={styles.navShutterInner} />
          </Pressable>
          <IconButton
            name="chat"
            size={24}
            badge={unread}
            style={styles.navSide}
            accessibilityLabel="Tin nhắn"
            onPress={() => router.push('/messages')}
          />
        </View>
      </Animated.View>

      {/* Reactions rise over the photo in view. */}
      <View
        pointerEvents="none"
        style={[styles.floatLayer, { top: photoTop, width: size, height: size }]}>
        <FloatLayer floats={floats} onDone={remove} />
      </View>

      {freshCount > 0 && page > 1 && (
        <View style={[styles.freshWrap, { top: photoTop + Spacing.two }]}>
          <IconButton name="up" onPress={() => toFeed()} style={styles.freshButton} />
          <AppText variant="caption" style={styles.freshText}>
            {freshCount} mới
          </AppText>
        </View>
      )}
    </View>
  );
}

const styles = themedStyles(() => ({
  root: { flex: 1, backgroundColor: Colors.screen },
  desktopRoot: { flexDirection: 'row' },
  desktopCamera: {
    borderRightWidth: StyleSheet.hairlineWidth,
    borderRightColor: Colors.border,
  },
  desktopFeed: { flex: 1 },
  desktopFeedHeader: {
    height: 72,
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
  },
  desktopFeedList: { paddingVertical: Spacing.four, gap: Spacing.four, alignItems: 'center' },
  desktopCard: {
    backgroundColor: Colors.surface,
    borderRadius: 36,
    paddingHorizontal: Spacing.four,
  },
  desktopEmpty: { paddingTop: Spacing.six },
  photoRow: { alignItems: 'center' },
  topChrome: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    backgroundColor: Colors.background,
    overflow: 'hidden',
  },
  metaRow: { alignItems: 'center', justifyContent: 'center' },
  barSlot: { alignItems: 'center', justifyContent: 'center' },
  barNote: { color: Colors.textMuted, fontSize: 14, fontWeight: '600' },
  bottomChrome: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: Colors.background,
    overflow: 'hidden',
  },
  meButton: { position: 'absolute', left: Spacing.three },
  shareButton: { position: 'absolute', right: Spacing.three },
  floatLayer: { position: 'absolute', alignSelf: 'center', overflow: 'visible' },
  feedHeader: {
    height: FEED_HEADER,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.three,
  },
  empty: { alignItems: 'center', justifyContent: 'center' },
  feedNav: {
    height: FEED_NAV,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.five,
  },
  navSide: { width: 52, height: 52, borderRadius: 26 },
  navShutter: {
    width: 68,
    height: 68,
    borderRadius: 34,
    borderWidth: 4,
    borderColor: Colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navShutterInner: { width: 52, height: 52, borderRadius: 26, backgroundColor: '#fff' },
  freshWrap: {
    position: 'absolute',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingRight: Spacing.three,
    borderRadius: 999,
    backgroundColor: Colors.accent,
  },
  freshButton: { backgroundColor: 'transparent', width: 36, height: 36 },
  freshText: { color: '#fff' },
}));

/** The fixed bars hide the photos scrolling under them: solid, with the theme's pattern. */
function ChromeBackdrop({ top, width, height }: { top: number; width: number; height: number }) {
  if (Theme.pattern === 'none') return null;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, top, width, height }}>
      <ThemeBackdrop />
    </View>
  );
}
