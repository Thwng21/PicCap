import type { Href } from 'expo-router';
import { goBack } from '@/lib/navigation';
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { Colors, Radius, Spacing } from '@/constants/theme';
import { Icon, type IconName } from './icon';
import { AppText, IconButton } from './ui';
import { themedStyles } from '@/lib/themed-styles';

/** A settings screen's top bar: back (or close), title, and an optional action. */
export function SettingsHeader({
  title,
  close,
  right,
  fallback = '/profile',
}: {
  title: string;
  /** Where "back" goes when there's no previous screen (opened directly on the web). */
  fallback?: Href;
  /** A modal's ✕ instead of a back arrow. */
  close?: boolean;
  right?: ReactNode;
}) {
  return (
    <View style={styles.header}>
      <IconButton name={close ? 'close' : 'back'} onPress={() => goBack(fallback)} />
      <AppText variant="heading">{title}</AppText>
      <View style={{ width: 44, alignItems: 'flex-end' }}>{right}</View>
    </View>
  );
}

/** A titled group of rows on one card. */
export function SettingsSection({
  title,
  footer,
  children,
}: {
  title?: string;
  footer?: string;
  children: ReactNode;
}) {
  return (
    <View style={{ gap: Spacing.two }}>
      {title && <Text style={styles.sectionTitle}>{title}</Text>}
      <View style={styles.card}>{children}</View>
      {footer && <Text style={styles.footer}>{footer}</Text>}
    </View>
  );
}

/** One setting: a coloured icon, a title, a line under it, and what's on the right. */
export function SettingsRow({
  icon,
  tint = Colors.accent,
  title,
  detail,
  value,
  onPress,
  danger,
  busy,
  last,
}: {
  icon: IconName;
  tint?: string;
  title: string;
  detail?: string;
  /** Short text on the right (e.g. "Đang bật"). */
  value?: ReactNode;
  onPress?: () => void;
  danger?: boolean;
  busy?: boolean;
  /** No divider under it. */
  last?: boolean;
}) {
  const color = danger ? Colors.danger : tint;
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress || busy}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: Colors.surfaceRaised }]}>
      <View style={[styles.icon, { backgroundColor: `${color}26` }]}>
        <Icon name={icon} size={17} color={color} />
      </View>
      <View style={[styles.rowBody, !last && styles.divider]}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[styles.rowTitle, danger && { color: Colors.danger }]}>{title}</Text>
          {detail && <Text style={styles.rowDetail}>{detail}</Text>}
        </View>
        {busy ? (
          <ActivityIndicator color={Colors.textSecondary} />
        ) : (
          <>
            {typeof value === 'string' ? <Text style={styles.value}>{value}</Text> : value}
            {onPress && <Icon name="chevronRight" size={14} color={Colors.textMuted} />}
          </>
        )}
      </View>
    </Pressable>
  );
}

const styles = themedStyles(() => ({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  sectionTitle: {
    color: Colors.textSecondary,
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginLeft: Spacing.two,
  },
  footer: { color: Colors.textMuted, fontSize: 12, lineHeight: 17, marginHorizontal: Spacing.two },
  card: { backgroundColor: Colors.surface, borderRadius: Radius.md + 2, overflow: 'hidden' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: Spacing.three,
    gap: Spacing.three,
  },
  icon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowBody: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.three - 2,
    paddingRight: Spacing.three,
  },
  divider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.border },
  rowTitle: { color: Colors.text, fontSize: 16, fontWeight: '600' },
  rowDetail: { color: Colors.textSecondary, fontSize: 13, lineHeight: 18 },
  value: { color: Colors.textSecondary, fontSize: 14, fontWeight: '600' },
}));
