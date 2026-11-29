import { router } from 'expo-router';
import { useRef, useState, type ComponentRef } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';

import { Colors, Radius, Spacing } from '@/constants/theme';
import type { Group, User } from '@/lib/types';
import { Icon, type IconName } from './icon';
import { AppText, Avatar, GroupAvatar } from './ui';
import { themedStyles } from '@/lib/themed-styles';

/** What the feed shows: everyone (null), one person's moments, or one group's. */
export type AuthorFilter = { kind: 'user'; user: User } | { kind: 'group'; group: Group } | null;

export const filterKey = (f: AuthorFilter) =>
  !f ? 'all' : f.kind === 'user' ? `u-${f.user.id}` : `g-${f.group.id}`;

/** The feed / calendar query for a filter. */
export const filterQuery = (f: AuthorFilter) =>
  !f ? {} : f.kind === 'user' ? { authorId: f.user.id } : { groupId: f.group.id };

const MENU_WIDTH = 260;

/**
 * The "Mọi người ⌄" button at the top of the feed, and the small list that drops down
 * under it: everyone, one of your groups, yourself, or one friend. Tapping outside closes it.
 */
export function AuthorFilterDropdown({
  me,
  friends,
  groups = [],
  selected,
  onPick,
}: {
  me: User;
  friends: User[];
  groups?: Group[];
  selected: AuthorFilter;
  onPick: (author: AuthorFilter) => void;
}) {
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const button = useRef<ComponentRef<typeof View>>(null);
  /** Where the menu drops from: under the button, centred on it. */
  const [anchor, setAnchor] = useState<{ x: number; y: number; w: number } | null>(null);

  const title = !selected
    ? 'Mọi người'
    : selected.kind === 'group'
      ? selected.group.name
      : selected.user.id === me.id
        ? 'Bạn'
        : selected.user.displayName;
  const options: { label: string; filter: AuthorFilter; heading?: string }[] = [
    { label: 'Mọi người', filter: null },
    ...groups.map((g, i) => ({
      label: g.name,
      filter: { kind: 'group' as const, group: g },
      heading: i === 0 ? 'Nhóm' : undefined,
    })),
    { label: 'Bạn', filter: { kind: 'user', user: me }, heading: 'Bạn bè' },
    ...friends.map((f) => ({ label: f.displayName, filter: { kind: 'user' as const, user: f } })),
  ];

  function open() {
    button.current?.measureInWindow((x, y, w, h) => setAnchor({ x, y: y + h + 6, w }));
  }

  function pick(filter: AuthorFilter) {
    setAnchor(null);
    onPick(filter);
  }

  // Centred under the button, kept on screen.
  const left = anchor
    ? Math.min(Math.max(8, anchor.x + anchor.w / 2 - MENU_WIDTH / 2), screenWidth - MENU_WIDTH - 8)
    : 0;
  const maxHeight = anchor ? Math.min(460, screenHeight - anchor.y - 24) : 0;

  return (
    <>
      <View ref={button} collapsable={false}>
        <Pressable
          onPress={open}
          accessibilityLabel="Chọn xem khoảnh khắc của ai"
          style={({ pressed }) => [styles.pill, (pressed || anchor) && styles.pillOpen]}>
          {selected?.kind === 'user' && <Avatar user={selected.user} size={24} />}
          {selected?.kind === 'group' && <GroupAvatar emoji={selected.group.emoji} size={24} />}
          <AppText variant="heading" style={{ fontSize: 16 }} numberOfLines={1}>
            {title}
          </AppText>
          <Icon name={anchor ? 'up' : 'down'} size={14} color={Colors.textSecondary} />
        </Pressable>
      </View>

      <Modal
        visible={!!anchor}
        transparent
        animationType="fade"
        onRequestClose={() => setAnchor(null)}>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => setAnchor(null)} />
        {anchor && (
          <View style={[styles.menu, { top: anchor.y, left, maxHeight }]}>
            <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ padding: Spacing.one }}>
              {options.map((o) => {
                const key = filterKey(o.filter);
                const active = filterKey(selected) === key;
                return (
                  <View key={key}>
                    {o.heading && <AppText style={styles.heading}>{o.heading}</AppText>}
                    <Pressable
                      onPress={() => pick(o.filter)}
                      style={({ pressed, hovered }) => [
                        styles.option,
                        (pressed || hovered) && styles.optionHover,
                        active && styles.optionActive,
                      ]}>
                      {o.filter?.kind === 'user' ? (
                        <Avatar user={o.filter.user} size={28} />
                      ) : o.filter?.kind === 'group' ? (
                        <GroupAvatar emoji={o.filter.group.emoji} size={28} />
                      ) : (
                        <View style={styles.allIcon}>
                          <Icon name="group" size={15} color="#fff" />
                        </View>
                      )}
                      <AppText style={styles.optionText} numberOfLines={1}>
                        {o.label}
                      </AppText>
                      {active && <Icon name="check" size={16} color={Colors.accent} />}
                    </Pressable>
                  </View>
                );
              })}
            </ScrollView>
            {/* Always in view under the list, however long it gets. */}
            <View style={styles.footer}>
              <MenuAction
                icon="addFriend"
                label="Thêm bạn mới"
                onPress={() => {
                  setAnchor(null);
                  router.push('/friends');
                }}
              />
              <MenuAction
                icon="addGroup"
                label="Tạo nhóm mới"
                onPress={() => {
                  setAnchor(null);
                  router.push('/groups/new');
                }}
              />
            </View>
          </View>
        )}
      </Modal>
    </>
  );
}

function MenuAction({
  icon,
  label,
  onPress,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed, hovered }) => [styles.option, (pressed || hovered) && styles.optionHover]}>
      <View style={styles.actionIcon}>
        <Icon name={icon} size={15} color={Colors.accent} />
      </View>
      <AppText style={[styles.optionText, { color: Colors.accent }]} numberOfLines={1}>
        {label}
      </AppText>
      <Icon name="plus" size={14} color={Colors.accent} />
    </Pressable>
  );
}

const styles = themedStyles(() => ({
  footer: {
    padding: Spacing.one,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.border,
  },
  actionIcon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: Colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    maxWidth: 280,
    height: 40,
    paddingHorizontal: Spacing.three,
    borderRadius: Radius.pill,
    backgroundColor: Colors.surfaceRaised,
  },
  pillOpen: { backgroundColor: Colors.border },
  menu: {
    position: 'absolute',
    width: MENU_WIDTH,
    borderRadius: Radius.md,
    backgroundColor: Colors.surfaceRaised,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 12,
    overflow: 'hidden',
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    height: 44,
    paddingHorizontal: Spacing.two,
    borderRadius: Radius.sm,
  },
  optionHover: { backgroundColor: Colors.surface },
  optionActive: { backgroundColor: Colors.accentSoft },
  heading: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textMuted,
    textTransform: 'uppercase',
    paddingHorizontal: Spacing.two,
    paddingTop: Spacing.two,
    paddingBottom: Spacing.one,
  },
  optionText: { flex: 1, fontWeight: '600', fontSize: 15 },
  allIcon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: Colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
