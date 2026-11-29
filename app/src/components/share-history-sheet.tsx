import { Modal, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Colors, Radius, Spacing } from '@/constants/theme';
import type { ShareHistory } from '@/lib/types';
import { Icon } from './icon';
import { AppText } from './ui';
import { themedStyles } from '@/lib/themed-styles';

export const SHARE_OPTIONS: { value: ShareHistory; label: string; hint: string }[] = [
  { value: 'none', label: 'Không chia sẻ', hint: 'Chỉ thấy ảnh bạn đăng từ giờ trở đi' },
  { value: 'week', label: '1 tuần qua', hint: 'Ảnh 7 ngày gần nhất' },
  { value: 'month', label: '1 tháng qua', hint: 'Ảnh 30 ngày gần nhất' },
  { value: 'three_months', label: '3 tháng qua', hint: 'Ảnh 90 ngày gần nhất' },
  { value: 'all', label: 'Toàn bộ', hint: 'Mọi ảnh bạn đã gửi cho tất cả bạn bè' },
];

/** "1 tuần qua" for a stored date, by matching it back to the nearest option. */
export function describeSharing(from: string | null, since: string | null): string {
  if (!from) return 'Không chia sẻ quá khứ';
  const t = new Date(from).getTime();
  if (t === 0) return 'Chia sẻ toàn bộ quá khứ';
  const base = since ? new Date(since).getTime() : Date.now();
  const days = Math.round((base - t) / 86_400_000);
  if (days <= 8) return 'Chia sẻ 1 tuần trước khi kết bạn';
  if (days <= 31) return 'Chia sẻ 1 tháng trước khi kết bạn';
  if (days <= 91) return 'Chia sẻ 3 tháng trước khi kết bạn';
  return `Chia sẻ từ ${new Date(from).toLocaleDateString('vi-VN')}`;
}

/**
 * Asked whenever a friendship starts (or later from the friends list): how much of
 * your past this person may see. Only moments you sent to everyone are shared.
 */
export function ShareHistorySheet({
  name,
  visible,
  onPick,
  onClose,
}: {
  /** The other person's display name, or null when closed. */
  name: string | null;
  visible: boolean;
  onPick: (choice: ShareHistory) => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + Spacing.three }]}>
        <View style={styles.handle} />
        <AppText variant="heading">Cho {name ?? 'bạn ấy'} xem ảnh cũ của bạn?</AppText>
        <AppText variant="muted" style={{ marginBottom: Spacing.two }}>
          Chọn khoảng thời gian {name ?? 'bạn ấy'} được xem lại. Bạn có thể đổi bất cứ lúc nào trong
          danh sách bạn bè.
        </AppText>
        {SHARE_OPTIONS.map((o) => (
          <Pressable
            key={o.value}
            onPress={() => onPick(o.value)}
            style={({ pressed }) => [
              styles.option,
              pressed && { backgroundColor: Colors.surfaceRaised },
            ]}>
            <View style={{ flex: 1 }}>
              <AppText style={{ fontWeight: '700' }}>{o.label}</AppText>
              <AppText variant="muted" style={{ fontSize: 13 }}>
                {o.hint}
              </AppText>
            </View>
            <Icon name="chevronRight" size={16} color={Colors.textMuted} />
          </Pressable>
        ))}
        <Pressable onPress={onClose} style={styles.cancel}>
          <AppText variant="muted">Huỷ</AppText>
        </Pressable>
      </View>
    </Modal>
  );
}

const styles = themedStyles(() => ({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' },
  sheet: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: Radius.lg,
    borderTopRightRadius: Radius.lg,
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.two,
    gap: Spacing.one,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 5,
    borderRadius: 3,
    backgroundColor: Colors.border,
    marginBottom: Spacing.two,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    padding: Spacing.three,
    borderRadius: Radius.md,
    backgroundColor: Colors.background,
  },
  cancel: { alignItems: 'center', padding: Spacing.three },
}));
