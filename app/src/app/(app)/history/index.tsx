import { Image } from 'expo-image';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { memo, useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { VoiceThumb } from '@/components/voice-player';
import { Icon } from '@/components/icon';
import { AppText, Avatar, Button, GroupAvatar, IconButton } from '@/components/ui';
import { Colors, Radius, Spacing, screenColumn } from '@/constants/theme';
import { api, mediaUrl } from '@/lib/api';
import { useMe } from '@/lib/auth';
import { useGroups } from '@/lib/groups';
import { WEEKDAYS, dayKey, monthGrid, monthTitle, monthsBack } from '@/lib/dates';
import type { CalendarDay, User } from '@/lib/types';
import { goBack } from '@/lib/navigation';
import { themedStyles } from '@/lib/themed-styles';
import { PicLoader } from '@/components/pic-loader';
import { MONTH_CONNECTOR_HEIGHT, MonthConnector } from '@/components/month-connector';

/** Months fetched per request. */
const CHUNK = 6;
const GAP = 4;

type Month = { year: number; month: number };

export default function CalendarScreen() {
  const me = useMe();
  const { width } = useWindowDimensions();
  const contentWidth = Math.min(width, 640) - Spacing.three * 2;
  const cell = Math.floor((contentWidth - GAP * 6) / 7);

  /** `?groupId=` opens straight on one group's history (from the group's page). */
  const params = useLocalSearchParams<{ groupId?: string }>();
  const [friends, setFriends] = useState<User[]>([]);
  const groups = useGroups();
  /** Whose days are shown: everyone, one person, or one group. */
  const [filter, setFilter] = useState<{ authorId?: string; groupId?: string }>(() =>
    params.groupId ? { groupId: params.groupId } : {},
  );
  const { authorId, groupId } = filter;
  const [months, setMonths] = useState<Month[]>([]);
  const [days, setDays] = useState<Map<string, CalendarDay>>(new Map());
  const [loading, setLoading] = useState(true);
  const [hasMore, setHasMore] = useState(true);
  const [error, setError] = useState<string | null>(null);
  /** Bumped on each focus, so photos posted meanwhile show up. */
  const [version, setVersion] = useState(0);
  const loadedChunks = useRef(0);

  /** Fetches `CHUNK` more months, older than what's loaded. */
  const fetchChunk = useCallback(
    async (chunk: number) => {
      const range = monthsBack(chunk * CHUNK, CHUNK);
      const newest = range[0];
      const oldest = range[range.length - 1];
      const result = await api.calendar({
        since: new Date(oldest.year, oldest.month, 1).toISOString(),
        before: new Date(newest.year, newest.month + 1, 1).toISOString(),
        authorId,
        groupId,
      });
      return { range, result };
    },
    [authorId, groupId],
  );

  useEffect(() => {
    let cancelled = false;
    fetchChunk(0)
      .then(({ range, result }) => {
        if (cancelled) return;
        loadedChunks.current = 1;
        setDays(new Map(result.map((d) => [d.date, d])));
        setMonths(range);
        setHasMore(true);
        setError(null);
      })
      .catch((e) => !cancelled && setError((e as Error).message))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [fetchChunk, version]);

  useFocusEffect(
    useCallback(() => {
      api
        .friends()
        .then(setFriends)
        .catch(() => {});
      setVersion((v) => v + 1);
    }, []),
  );

  async function loadOlder() {
    if (loading || !hasMore) return;
    setLoading(true);
    try {
      const { range, result } = await fetchChunk(loadedChunks.current);
      loadedChunks.current += 1;
      if (result.length === 0) {
        // Nothing older: stop here, keeping the empty months already shown.
        setHasMore(false);
        return;
      }
      setDays((prev) => {
        const next = new Map(prev);
        for (const d of result) next.set(d.date, d);
        return next;
      });
      setMonths((prev) => [...prev, ...range]);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  function select(next: { authorId?: string; groupId?: string }) {
    if (next.authorId === authorId && next.groupId === groupId) return;
    setLoading(true);
    setDays(new Map());
    setFilter(next);
  }

  let total = 0;
  for (const d of days.values()) total += d.count;
  const today = dayKey(new Date());

  const filters: {
    key: string;
    value: { authorId?: string; groupId?: string };
    label: string;
    user?: User;
    emoji?: string;
  }[] = [
    { key: 'all', value: {}, label: 'Mọi người' },
    ...groups.map((g) => ({
      key: `g-${g.id}`,
      value: { groupId: g.id },
      label: g.name,
      emoji: g.emoji,
    })),
    { key: `u-${me.id}`, value: { authorId: me.id }, label: 'Bạn', user: me },
    ...friends.map((f) => ({
      key: `u-${f.id}`,
      value: { authorId: f.id },
      label: f.displayName.split(' ')[0],
      user: f,
    })),
  ];
  const activeKey = groupId ? `g-${groupId}` : authorId ? `u-${authorId}` : 'all';

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <IconButton name="down" onPress={() => goBack('/')} />
        <View style={{ alignItems: 'center' }}>
          <AppText variant="heading">Lịch sử</AppText>
          <AppText variant="muted" style={{ fontSize: 12 }}>
            {total} khoảnh khắc
          </AppText>
        </View>
        <IconButton name="chat" onPress={() => router.push('/messages')} />
      </View>

      <View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filters}>
          {filters.map((f) => (
            <Pressable
              key={f.key}
              onPress={() => select(f.value)}
              style={[styles.chip, f.key === activeKey && styles.chipActive]}>
              {f.user && <Avatar user={f.user} size={20} />}
              {f.emoji && <GroupAvatar emoji={f.emoji} size={20} />}
              <AppText variant="caption">{f.label}</AppText>
            </Pressable>
          ))}
        </ScrollView>
      </View>

      {error && months.length === 0 ? (
        <View style={styles.center}>
          <AppText style={{ color: Colors.danger, textAlign: 'center' }}>{error}</AppText>
          <Button title="Thử lại" variant="secondary" onPress={() => setVersion((v) => v + 1)} />
        </View>
      ) : months.length === 0 ? (
        <PicLoader label="Đang tải lịch sử" />
      ) : (
        <FlatList
          data={months}
          keyExtractor={(m) => `${m.year}-${m.month}`}
          contentContainerStyle={[styles.list, { width: contentWidth + Spacing.three * 2 }]}
          onEndReachedThreshold={0.6}
          onEndReached={loadOlder}
          ListFooterComponent={
            loading ? (
              <ActivityIndicator color={Colors.text} style={{ margin: Spacing.four }} />
            ) : !hasMore ? (
              <AppText variant="muted" style={{ textAlign: 'center', margin: Spacing.four }}>
                Hết rồi ✨
              </AppText>
            ) : undefined
          }
          renderItem={({ item, index }) => (
            <>
              <MonthView
                above={index > 0 ? months[index - 1] : undefined}
                width={contentWidth}
                year={item.year}
                month={item.month}
                days={days}
                cell={cell}
                today={today}
                onOpen={(date) =>
                  router.push({
                    pathname: '/history/[day]',
                    params: { day: date, ...filter },
                  })
                }
              />
            </>
          )}
        />
      )}
    </SafeAreaView>
  );
}

const MonthView = memo(function MonthView({
  above,
  width,
  year,
  month,
  days,
  cell,
  today,
  onOpen,
}: {
  /** The newer month just above: a paper-plane trail flies from this title up to it. */
  above?: Month;
  width: number;
  year: number;
  month: number;
  days: Map<string, CalendarDay>;
  cell: number;
  today: string;
  onOpen: (date: string) => void;
}) {
  const weeks = monthGrid(year, month);
  let count = 0;
  for (const week of weeks) for (const d of week) if (d) count += days.get(dayKey(d))?.count ?? 0;
  /** The title's size: the trail starts just after "…, 2026". */
  const [title, setTitle] = useState<{ width: number; height: number } | null>(null);

  return (
    <View style={[styles.month, above && { marginTop: GAP }]}>
      {above && (
        <MonthConnector
          above={above}
          width={width}
          cell={cell}
          gap={GAP}
          from={
            title
              ? { x: title.width + 6, y: MONTH_CONNECTOR_HEIGHT + GAP + title.height / 2 }
              : null
          }
        />
      )}
      <View style={styles.monthHeader}>
        <AppText
          variant="heading"
          onLayout={(e) =>
            setTitle({
              width: e.nativeEvent.layout.width,
              height: e.nativeEvent.layout.height,
            })
          }>
          {monthTitle(year, month)}
        </AppText>
        {count > 0 && <AppText variant="muted">{count} ảnh</AppText>}
      </View>
      <View style={styles.week}>
        {WEEKDAYS.map((w) => (
          <AppText key={w} variant="muted" style={[styles.weekday, { width: cell }]}>
            {w}
          </AppText>
        ))}
      </View>
      {weeks.map((week, i) => (
        <View key={i} style={styles.week}>
          {week.map((d, j) => {
            if (!d) return <View key={j} style={{ width: cell, height: cell }} />;
            const key = dayKey(d);
            const info = days.get(key);
            const future = key > today;
            return (
              <Pressable
                key={j}
                disabled={!info}
                onPress={() => onOpen(key)}
                style={({ pressed }) => [
                  styles.day,
                  { width: cell, height: cell },
                  key === today && styles.today,
                  pressed && { opacity: 0.7 },
                ]}>
                {info ? (
                  <>
                    {info.coverType === 'voice' ? (
                      <VoiceThumb iconSize={cell * 0.3} />
                    ) : info.coverType === 'video' ? (
                      <View style={[StyleSheet.absoluteFill, styles.videoCover]}>
                        <Icon name="play" size={cell * 0.32} color="#fff" />
                      </View>
                    ) : (
                      <Image
                        source={{ uri: mediaUrl(info.coverUrl) }}
                        style={StyleSheet.absoluteFill}
                        contentFit="cover"
                        recyclingKey={key}
                      />
                    )}
                    <AppText style={styles.dayNumberOnPhoto}>{d.getDate()}</AppText>
                    {info.count > 1 && (
                      <View style={styles.countBadge}>
                        <AppText style={styles.countText}>{info.count}</AppText>
                      </View>
                    )}
                  </>
                ) : (
                  <AppText style={[styles.dayNumber, future && { color: Colors.border }]}>
                    {d.getDate()}
                  </AppText>
                )}
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
});

const styles = themedStyles(() => ({
  safe: { ...screenColumn, backgroundColor: Colors.screen },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  filters: { paddingHorizontal: Spacing.three, gap: Spacing.two, paddingBottom: Spacing.two },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    height: 34,
    paddingHorizontal: Spacing.three,
    borderRadius: Radius.pill,
    backgroundColor: Colors.surface,
  },
  chipActive: { backgroundColor: Colors.accentSoft, borderWidth: 1, borderColor: Colors.accent },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
    padding: Spacing.four,
  },
  list: { alignSelf: 'center', paddingHorizontal: Spacing.three, paddingBottom: Spacing.five },
  month: { marginTop: Spacing.four, gap: GAP },
  monthHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginBottom: Spacing.two,
  },
  week: { flexDirection: 'row', gap: GAP },
  weekday: { textAlign: 'center', fontSize: 12, marginBottom: Spacing.one },
  day: {
    borderRadius: Radius.sm,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  today: { borderWidth: 2, borderColor: Colors.accent },
  videoCover: { backgroundColor: '#3a2a4a', alignItems: 'center', justifyContent: 'center' },
  dayNumber: { color: Colors.textSecondary, fontSize: 13, fontWeight: '600' },
  dayNumberOnPhoto: {
    position: 'absolute',
    left: 5,
    top: 3,
    color: '#fff',
    fontSize: 12,
    fontWeight: '800',
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowRadius: 3,
  },
  countBadge: {
    position: 'absolute',
    right: 3,
    bottom: 3,
    minWidth: 16,
    height: 16,
    paddingHorizontal: 3,
    borderRadius: 8,
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  countText: { color: '#fff', fontSize: 10, fontWeight: '800' },
}));
