import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Colors, Radius, Spacing } from '@/constants/theme';
import type { Group, User } from '@/lib/types';
import { Icon } from './icon';
import { AppText, Avatar, GroupAvatar } from './ui';
import { themedStyles } from '@/lib/themed-styles';

/**
 * "Tất cả", then your groups, then one bubble per friend. Nothing picked means every
 * friend, the same as Locket's default audience. Groups and friends don't mix: picking
 * one kind clears the other, and each picked group gets its own post.
 */
export function RecipientPicker({
  friends,
  groups = [],
  selected,
  selectedGroups = [],
  onChange,
  onChangeGroups,
}: {
  friends: User[];
  groups?: Group[];
  selected: string[];
  selectedGroups?: string[];
  onChange: (ids: string[]) => void;
  onChangeGroups?: (ids: string[]) => void;
}) {
  const everyone = selected.length === 0 && selectedGroups.length === 0;
  const toggle = (id: string) => {
    // Each friend toggles on its own; picking them all stays a hand-picked list.
    // Only the "Tất cả" button means everyone.
    onChangeGroups?.([]);
    onChange(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);
  };
  const toggleGroup = (id: string) => {
    onChange([]);
    onChangeGroups?.(
      selectedGroups.includes(id)
        ? selectedGroups.filter((x) => x !== id)
        : [...selectedGroups, id],
    );
  };

  const names = selectedGroups.length
    ? groups.filter((g) => selectedGroups.includes(g.id)).map((g) => `${g.emoji} ${g.name}`)
    : friends.filter((f) => selected.includes(f.id)).map((f) => f.displayName.split(' ')[0]);
  const summary = everyone
    ? 'Tất cả bạn bè'
    : names.length <= 3
      ? names.join(', ')
      : `${names.slice(0, 2).join(', ')} và ${names.length - 2} ${selectedGroups.length ? 'nhóm' : 'người'} khác`;

  return (
    <View style={{ gap: Spacing.two }}>
      <View style={styles.header}>
        <AppText variant="caption">
          Gửi tới: <AppText style={styles.summary}>{summary}</AppText>
        </AppText>
        {friends.length + groups.length > 1 && (
          <AppText variant="muted" style={{ fontSize: 11 }}>
            Chạm để chọn 1 hoặc nhiều người
          </AppText>
        )}
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}>
        <Pressable
          style={styles.item}
          onPress={() => {
            onChange([]);
            onChangeGroups?.([]);
          }}>
          <View style={[styles.all, everyone && styles.allActive]}>
            <Icon name="group" size={22} color={everyone ? '#fff' : Colors.textSecondary} />
          </View>
          <AppText variant="caption" style={!everyone && styles.dim}>
            Tất cả
          </AppText>
        </Pressable>
        {groups.map((g) => {
          const active = selectedGroups.includes(g.id);
          return (
            <Pressable key={g.id} style={styles.item} onPress={() => toggleGroup(g.id)}>
              <View>
                <GroupAvatar emoji={g.emoji} size={48} ring={active} />
                {active && (
                  <View style={styles.tick}>
                    <Icon name="check" size={11} color="#fff" />
                  </View>
                )}
              </View>
              <AppText
                variant="caption"
                numberOfLines={1}
                style={[styles.name, !active && styles.dim]}>
                {g.name}
              </AppText>
            </Pressable>
          );
        })}
        {groups.length > 0 && friends.length > 0 && <View style={styles.divider} />}
        {friends.map((f) => {
          const active = selected.includes(f.id);
          return (
            <Pressable key={f.id} style={styles.item} onPress={() => toggle(f.id)}>
              <View>
                <Avatar user={f} size={48} ring={active} />
                {active && (
                  <View style={styles.tick}>
                    <Icon name="check" size={11} color="#fff" />
                  </View>
                )}
              </View>
              <AppText
                variant="caption"
                numberOfLines={1}
                style={[styles.name, !active && styles.dim]}>
                {f.displayName.split(' ')[0]}
              </AppText>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = themedStyles(() => ({
  header: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
  },
  summary: { color: Colors.accent, fontWeight: '700', fontSize: 13 },
  tick: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: Colors.accent,
    borderWidth: 2,
    borderColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: { paddingHorizontal: Spacing.three, gap: Spacing.three },
  item: { alignItems: 'center', gap: Spacing.one, width: 56 },
  all: {
    width: 48,
    height: 48,
    borderRadius: Radius.pill,
    backgroundColor: Colors.surfaceRaised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  allActive: { backgroundColor: Colors.accent },
  name: { maxWidth: 56 },
  divider: {
    width: StyleSheet.hairlineWidth,
    height: 40,
    marginTop: 4,
    backgroundColor: Colors.border,
  },
  dim: { color: Colors.textMuted },
}));
