import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, FlatList, Platform, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MomentPage } from '@/components/moment-page';
import { AppText, EmptyState, IconButton } from '@/components/ui';
import { Colors, Spacing, screenColumn } from '@/constants/theme';
import { api } from '@/lib/api';
import { useMe } from '@/lib/auth';
import { useGroups } from '@/lib/groups';
import { dayRange, longDay } from '@/lib/dates';
import type { Moment, Reaction } from '@/lib/types';
import { goBack } from '@/lib/navigation';
import { themedStyles } from '@/lib/themed-styles';
import { PicLoader } from '@/components/pic-loader';

const HEADER = 64;

/** Every moment of one calendar day, one per page. */
export default function DayScreen() {
  const { day, authorId, groupId } = useLocalSearchParams<{
    day: string;
    authorId?: string;
    groupId?: string;
  }>();
  const groups = useGroups();
  const me = useMe();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const pageHeight = height - insets.top - insets.bottom - HEADER;
  const size = Math.min(width - Spacing.two * 2, pageHeight - 180, 600);

  const [items, setItems] = useState<Moment[] | null>(null);
  const [index, setIndex] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api
      .moments({ ...dayRange(day), authorId, groupId, limit: 50 })
      .then((page) => !cancelled && setItems(page.items))
      .catch((e) => {
        if (cancelled) return;
        setError((e as Error).message);
        setItems([]);
      });
    return () => {
      cancelled = true;
    };
  }, [day, authorId, groupId]);

  function onReacted(momentId: string, r: Reaction) {
    setItems(
      (list) =>
        list?.map((m) => (m.id === momentId ? { ...m, reactions: [...m.reactions, r] } : m)) ??
        null,
    );
  }

  function confirmDelete(m: Moment) {
    const run = async () => {
      await api.deleteMoment(m.id);
      setItems((list) => list?.filter((x) => x.id !== m.id) ?? null);
    };
    if (Platform.OS === 'web') {
      if (window.confirm('Xoá khoảnh khắc này?')) void run();
      return;
    }
    Alert.alert('Xoá khoảnh khắc?', 'Bạn bè sẽ không còn thấy ảnh này.', [
      { text: 'Huỷ', style: 'cancel' },
      { text: 'Xoá', style: 'destructive', onPress: run },
    ]);
  }

  return (
    <View style={[styles.safe, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <View style={styles.header}>
        <IconButton name="back" onPress={() => goBack('/history')} />
        <View style={{ alignItems: 'center' }}>
          <AppText variant="heading" style={{ textTransform: 'capitalize' }}>
            {longDay(day)}
          </AppText>
          {!!items?.length && (
            <AppText variant="muted" style={{ fontSize: 12 }}>
              {index + 1} / {items.length}
            </AppText>
          )}
        </View>
        <View style={{ width: 44 }} />
      </View>

      {items === null ? (
        <PicLoader label="Đang tải khoảnh khắc" />
      ) : items.length === 0 ? (
        <View style={styles.empty}>
          <EmptyState title={error ?? 'Không có ảnh nào trong ngày này'} />
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(m) => m.id}
          pagingEnabled
          showsVerticalScrollIndicator={false}
          snapToInterval={pageHeight}
          decelerationRate="fast"
          getItemLayout={(_, i) => ({ length: pageHeight, offset: pageHeight * i, index: i })}
          onMomentumScrollEnd={(e) =>
            setIndex(Math.round(e.nativeEvent.contentOffset.y / pageHeight))
          }
          renderItem={({ item, index: i }) => (
            <MomentPage
              moment={item}
              group={groups.find((g) => g.id === item.groupId)}
              meId={me.id}
              size={size}
              height={pageHeight}
              active={i === index}
              onDelete={confirmDelete}
              onReacted={onReacted}
            />
          )}
        />
      )}
    </View>
  );
}

const styles = themedStyles(() => ({
  safe: { ...screenColumn, backgroundColor: Colors.screen },
  header: {
    height: HEADER,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
  },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center' },
}));
