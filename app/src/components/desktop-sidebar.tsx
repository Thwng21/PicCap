import { router, usePathname, type Href } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Colors, Radius, Spacing } from '@/constants/theme';
import { useMe } from '@/lib/auth';
import { useUnread } from '@/lib/unread';
import { SIDEBAR_WIDTH } from '@/lib/layout';
import { Icon, type IconName } from './icon';
import { AppText, Avatar } from './ui';
import { themedStyles } from '@/lib/themed-styles';

const ITEMS: { href: Href; label: string; icon: IconName; match: (path: string) => boolean }[] = [
  { href: '/', label: 'Trang chủ', icon: 'camera', match: (p) => p === '/' },
  { href: '/history', label: 'Lịch sử', icon: 'grid', match: (p) => p.startsWith('/history') },
  { href: '/messages', label: 'Tin nhắn', icon: 'chat', match: (p) => p.startsWith('/messages') },
  { href: '/meet', label: 'Gặp gỡ', icon: 'meet', match: (p) => p.startsWith('/meet') },
  { href: '/friends', label: 'Bạn bè', icon: 'group', match: (p) => p.startsWith('/friends') },
];

/** The laptop layout's left column: the app's sections, and you at the bottom. */
export function DesktopSidebar() {
  const me = useMe();
  const path = usePathname();
  const unread = useUnread().total;

  return (
    <View style={styles.sidebar}>
      <View style={styles.brand}>
        <View style={styles.logo}>
          <View style={styles.logoInner} />
        </View>
        <AppText variant="title" style={{ fontSize: 24 }}>
          PicCap
        </AppText>
      </View>

      <View style={{ gap: Spacing.one }}>
        {ITEMS.map((item) => {
          const active = item.match(path);
          return (
            <Pressable
              key={item.label}
              onPress={() => router.navigate(item.href)}
              style={({ hovered, pressed }) => [
                styles.item,
                (hovered || pressed) && styles.itemHover,
                active && styles.itemActive,
              ]}>
              <Icon name={item.icon} size={20} color={active ? Colors.accent : Colors.text} />
              <AppText style={[styles.itemText, active && { color: Colors.accent }]}>
                {item.label}
              </AppText>
              {item.label === 'Tin nhắn' && unread > 0 && (
                <View style={styles.badge}>
                  <AppText style={styles.badgeText}>{unread > 9 ? '9+' : unread}</AppText>
                </View>
              )}
            </Pressable>
          );
        })}
      </View>

      <Pressable
        onPress={() => router.navigate('/profile')}
        style={({ hovered }) => [styles.me, hovered && styles.itemHover]}>
        <Avatar user={me} size={40} />
        <View style={{ flex: 1 }}>
          <AppText style={{ fontWeight: '700' }} numberOfLines={1}>
            {me.displayName}
          </AppText>
          <AppText variant="muted" numberOfLines={1} style={{ fontSize: 13 }}>
            @{me.username}
          </AppText>
        </View>
      </Pressable>
    </View>
  );
}

const styles = themedStyles(() => ({
  sidebar: {
    width: SIDEBAR_WIDTH,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.four,
    gap: Spacing.five,
    borderRightWidth: StyleSheet.hairlineWidth,
    borderRightColor: Colors.border,
    backgroundColor: Colors.screen,
  },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.two,
  },
  logo: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: Colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoInner: { width: 14, height: 14, borderRadius: 4, borderWidth: 3, borderColor: '#fff' },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    height: 48,
    paddingHorizontal: Spacing.three,
    borderRadius: Radius.md,
  },
  itemHover: { backgroundColor: Colors.surface },
  itemActive: { backgroundColor: Colors.accentSoft },
  itemText: { fontSize: 16, fontWeight: '600' },
  badge: {
    marginLeft: 'auto',
    minWidth: 20,
    height: 20,
    paddingHorizontal: 6,
    borderRadius: 10,
    backgroundColor: Colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: '#fff', fontSize: 11, fontWeight: '800' },
  me: {
    marginTop: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    padding: Spacing.two,
    borderRadius: Radius.md,
  },
}));
