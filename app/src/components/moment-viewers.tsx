import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Modal, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Colors, Radius, Spacing } from '@/constants/theme';
import { api } from '@/lib/api';
import { useAuth, useMe } from '@/lib/auth';
import { useRealtime } from '@/lib/realtime';
import { themedStyles } from '@/lib/themed-styles';
import { timeAgo } from '@/lib/time';
import type { Moment, MomentViewer } from '@/lib/types';
import { Icon } from './icon';
import { AppText, Avatar } from './ui';
import { UP_GOLD } from './up-badge';

/** Seconds on screen before a moment counts as seen. */
const VIEW_AFTER_MS = 1000;
/**
 * Already told the server in this session, as `<userId>:<momentId>`: not again. Keyed by
 * the signed-in user too, so another account on the same phone still counts its views.
 */
const reported = new Set<string>();

/**
 * Counts me as having seen a friend's moment once it has been on screen for a second
 * (once per moment; the server keeps only the first time).
 */
export function useRecordView(moment: Moment, active: boolean) {
  const meId = useAuth().user?.id;
  const mine = moment.author.id === meId;
  useEffect(() => {
    const key = `${meId}:${moment.id}`;
    if (!active || mine || !meId || reported.has(key)) return;
    const t = setTimeout(() => {
      reported.add(key);
      api.recordView(moment.id).catch(() => reported.delete(key));
    }, VIEW_AFTER_MS);
    return () => clearTimeout(t);
  }, [active, mine, meId, moment.id]);
}

/**
 * Under my own moment: who has seen it. With PicCap Up, their faces and how many (live),
 * and a tap for the whole list; without, a nudge to Up.
 */
export function ViewersRow({ moment }: { moment: Moment }) {
  const me = useMe();
  const [viewers, setViewers] = useState<MomentViewer[] | null>(null);
  const [open, setOpen] = useState(false);
  const load = useCallback(() => {
    let cancelled = false;
    api
      .momentViewers(moment.id)
      .then((list) => !cancelled && setViewers(list))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [moment.id]);

  useEffect(() => {
    if (!me.up) return;
    const cancel = load();
    // Views that came in while the app was in the background (no socket then).
    const sub = AppState.addEventListener('change', (state) => state === 'active' && load());
    return () => {
      cancel();
      sub.remove();
    };
  }, [me.up, load]);

  // Someone looks while I'm here: they join the front of the list at once. Before the
  // list has loaded, they start it; the fetch then brings in the rest.
  useRealtime((event) => {
    if (event.type !== 'moment.viewed' || event.momentId !== moment.id) return;
    setViewers((l) =>
      (l ?? []).some((v) => v.user.id === event.viewer.user.id)
        ? l
        : [{ ...event.viewer, emojis: [] }, ...(l ?? [])],
    );
  });

  if (!me.up) {
    return (
      <Pressable
        onPress={() => router.push('/profile/up')}
        style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}
        accessibilityLabel="Xem ai đã xem — tính năng PicCap Up">
        <Icon name="eye" size={16} color={Colors.textSecondary} />
        <AppText variant="muted" style={{ fontSize: 13 }}>
          Ai đã xem?
        </AppText>
        <View style={styles.upTag}>
          <AppText style={styles.upTagText}>✦ Up</AppText>
        </View>
      </Pressable>
    );
  }

  const list = viewers ?? [];
  // What the moment's reactions add to the list as it changes, on top of the server's.
  const withReactions = list.map((v) => ({
    ...v,
    emojis: v.emojis.length
      ? v.emojis
      : moment.reactions.filter((r) => r.user.id === v.user.id).map((r) => r.emoji),
  }));

  return (
    <>
      <Pressable
        onPress={() => list.length && setOpen(true)}
        disabled={!list.length}
        style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}
        accessibilityLabel={`${list.length} người đã xem`}>
        <Icon name="eye" size={16} color={UP_GOLD[0]} />
        {list.length > 0 && (
          <View style={styles.faces}>
            {list.slice(0, 4).map((v, i) => (
              <View key={v.user.id} style={[styles.face, { marginLeft: i ? -8 : 0 }]}>
                <Avatar user={v.user} size={20} />
              </View>
            ))}
          </View>
        )}
        <AppText style={styles.count}>
          {viewers === null
            ? 'Đang tải…'
            : list.length
              ? `${list.length} người đã xem`
              : 'Chưa ai xem'}
        </AppText>
        {list.length > 0 && <Icon name="down" size={14} color={Colors.textSecondary} />}
      </Pressable>
      <ViewersSheet viewers={open ? withReactions : null} onClose={() => setOpen(false)} />
    </>
  );
}

function ViewersSheet({
  viewers,
  onClose,
}: {
  viewers: MomentViewer[] | null;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={!!viewers} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable
          onPress={() => {}}
          style={[styles.sheet, { paddingBottom: insets.bottom + Spacing.three }]}>
          <View style={styles.sheetHeader}>
            <Icon name="eye" size={18} color={UP_GOLD[0]} />
            <AppText variant="heading" style={{ fontSize: 18 }}>
              {viewers?.length ?? 0} người đã xem
            </AppText>
          </View>
          <ScrollView style={{ maxHeight: 420 }} contentContainerStyle={{ gap: Spacing.one }}>
            {viewers?.map((v) => (
              <View key={v.user.id} style={styles.viewer}>
                <Avatar user={v.user} size={40} />
                <View style={{ flex: 1 }}>
                  <AppText style={{ fontWeight: '700' }} numberOfLines={1}>
                    {v.user.displayName}
                  </AppText>
                  <AppText variant="muted" style={{ fontSize: 12 }}>
                    Đã xem {timeAgo(v.viewedAt)}
                  </AppText>
                </View>
                {v.emojis.length > 0 && (
                  <AppText style={{ fontSize: 20 }}>{v.emojis.slice(-4).join('')}</AppText>
                )}
              </View>
            ))}
          </ScrollView>
          <AppText variant="muted" style={{ fontSize: 12, textAlign: 'center' }}>
            ✦ Chỉ bạn thấy danh sách này — nhờ PicCap Up
          </AppText>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = themedStyles(() => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: 6,
    borderRadius: Radius.pill,
    backgroundColor: Colors.surface,
  },
  faces: { flexDirection: 'row' },
  face: { borderRadius: 12, borderWidth: 2, borderColor: Colors.surface },
  count: { color: Colors.text, fontSize: 13, fontWeight: '700' },
  upTag: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: UP_GOLD[0],
  },
  upTagText: { color: '#3B2600', fontSize: 11, fontWeight: '900' },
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
  sheetHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  viewer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.two,
    borderRadius: Radius.md,
    backgroundColor: Colors.surfaceRaised,
  },
}));
