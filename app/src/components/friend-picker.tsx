import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { Colors, Radius, Spacing } from '@/constants/theme';
import type { User } from '@/lib/types';
import { Icon } from './icon';
import { AppText, Avatar } from './ui';
import { themedStyles } from '@/lib/themed-styles';

/**
 * A list of friends with a tick each, and a filter field once there are many.
 * Used to pick who goes into a group.
 */
export function FriendPicker({
  friends,
  selected,
  onChange,
  disabledIds = [],
}: {
  friends: User[];
  selected: string[];
  onChange: (ids: string[]) => void;
  /** Already in: shown ticked and greyed out. */
  disabledIds?: string[];
}) {
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const shown = q
    ? friends.filter(
        (f) => f.displayName.toLowerCase().includes(q) || f.username.toLowerCase().includes(q),
      )
    : friends;

  const toggle = (id: string) =>
    onChange(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);

  if (friends.length === 0)
    return (
      <AppText variant="muted" style={{ padding: Spacing.two }}>
        Bạn chưa có bạn bè nào để thêm. Kết bạn trước đã nhé!
      </AppText>
    );

  return (
    <View style={{ gap: Spacing.two }}>
      {friends.length > 6 && (
        <View style={styles.search}>
          <Icon name="search" size={16} color={Colors.textMuted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Tìm bạn bè…"
            placeholderTextColor={Colors.textMuted}
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.searchInput}
          />
        </View>
      )}
      <View style={styles.card}>
        {shown.map((f) => {
          const locked = disabledIds.includes(f.id);
          const on = locked || selected.includes(f.id);
          return (
            <Pressable
              key={f.id}
              disabled={locked}
              onPress={() => toggle(f.id)}
              style={({ pressed }) => [
                styles.row,
                pressed && { backgroundColor: Colors.surfaceRaised },
                locked && { opacity: 0.5 },
              ]}>
              <Avatar user={f} size={40} ring={on && !locked} />
              <View style={{ flex: 1 }}>
                <AppText style={{ fontWeight: '700' }} numberOfLines={1}>
                  {f.displayName}
                </AppText>
                <AppText variant="muted" numberOfLines={1}>
                  {locked ? 'Đã ở trong nhóm' : `@${f.username}`}
                </AppText>
              </View>
              <View style={[styles.tick, on && styles.tickOn]}>
                {on && <Icon name="check" size={14} color="#fff" />}
              </View>
            </Pressable>
          );
        })}
        {shown.length === 0 && (
          <AppText variant="muted" style={{ padding: Spacing.two }}>
            Không tìm thấy ai
          </AppText>
        )}
      </View>
    </View>
  );
}

const styles = themedStyles(() => ({
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    height: 44,
    paddingHorizontal: Spacing.three,
    borderRadius: Radius.pill,
    backgroundColor: Colors.surface,
  },
  searchInput: { flex: 1, color: Colors.text, fontSize: 15, height: '100%' },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.md,
    padding: Spacing.one,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.two,
    borderRadius: Radius.sm,
  },
  tick: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tickOn: { backgroundColor: Colors.accent, borderColor: Colors.accent },
}));
