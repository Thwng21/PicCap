import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type PressableProps,
  type StyleProp,
  type TextInputProps,
  type TextProps,
  type ViewStyle,
} from 'react-native';

import { Colors, Radius, Spacing } from '@/constants/theme';
import { mediaUrl } from '@/lib/api';
import type { User } from '@/lib/types';
import { Icon, type IconName } from './icon';
import { themedStyles } from '@/lib/themed-styles';

export function AppText({
  variant = 'body',
  style,
  ...rest
}: TextProps & { variant?: 'title' | 'heading' | 'body' | 'caption' | 'muted' }) {
  return <Text style={[styles.text, textVariants[variant], style]} {...rest} />;
}

export function Button({
  title,
  onPress,
  loading,
  disabled,
  variant = 'primary',
  icon,
  style,
}: {
  title: string;
  onPress?: () => void;
  loading?: boolean;
  disabled?: boolean;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  icon?: IconName;
  style?: StyleProp<ViewStyle>;
}) {
  const v = buttonVariant(variant);
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: v.bg, opacity: disabled ? 0.45 : pressed ? 0.8 : 1 },
        style,
      ]}>
      {loading ? (
        <ActivityIndicator color={v.fg} />
      ) : (
        <>
          {icon && <Icon name={icon} size={18} color={v.fg} />}
          <Text style={[styles.buttonText, { color: v.fg }]}>{title}</Text>
        </>
      )}
    </Pressable>
  );
}

export function IconButton({
  name,
  onPress,
  size = 22,
  badge,
  style,
  color = Colors.text,
  ...rest
}: Omit<PressableProps, 'style'> & {
  name: IconName;
  size?: number;
  badge?: number;
  color?: string;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [styles.iconButton, { opacity: pressed ? 0.7 : 1 }, style]}
      {...rest}>
      <Icon name={name} size={size} color={color} />
      {!!badge && (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{badge > 9 ? '9+' : badge}</Text>
        </View>
      )}
    </Pressable>
  );
}

export function Field({ label, ...props }: TextInputProps & { label?: string }) {
  return (
    <View style={{ gap: Spacing.one }}>
      {label && <AppText variant="muted">{label}</AppText>}
      <TextInput
        placeholderTextColor={Colors.textMuted}
        autoCapitalize="none"
        {...props}
        style={[styles.field, props.style]}
      />
    </View>
  );
}

export function Avatar({
  user,
  size = 40,
  ring,
}: {
  user: Pick<User, 'displayName' | 'avatarUrl'> | null | undefined;
  size?: number;
  /** Draws an accent ring, used for "selected". */
  ring?: boolean;
}) {
  const uri = mediaUrl(user?.avatarUrl);
  const initials = (user?.displayName ?? '?')
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
  return (
    <View
      style={[
        styles.avatar,
        { width: size, height: size, borderRadius: size / 2 },
        ring && { borderWidth: 2, borderColor: Colors.accent },
      ]}>
      {uri ? (
        <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" />
      ) : (
        <Text style={[styles.initials, { fontSize: size * 0.38 }]}>{initials}</Text>
      )}
    </View>
  );
}

/** A group's picture: its emoji on a soft accent circle. */
export function GroupAvatar({
  emoji,
  size = 40,
  ring,
}: {
  emoji: string;
  size?: number;
  ring?: boolean;
}) {
  return (
    <View
      style={[
        styles.avatar,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: Colors.accentSoft,
          alignItems: 'center',
          justifyContent: 'center',
        },
        ring && { borderWidth: 2, borderColor: Colors.accent },
      ]}>
      <Text style={{ fontSize: size * 0.5 }}>{emoji}</Text>
    </View>
  );
}

export function Row({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.row, style]}>{children}</View>;
}

export function EmptyState({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <View style={styles.empty}>
      <AppText variant="heading" style={{ textAlign: 'center' }}>
        {title}
      </AppText>
      {subtitle && (
        <AppText variant="muted" style={{ textAlign: 'center' }}>
          {subtitle}
        </AppText>
      )}
    </View>
  );
}

const textVariants = themedStyles(() => ({
  title: { fontSize: 30, fontWeight: '800', letterSpacing: -0.5 },
  heading: { fontSize: 18, fontWeight: '700' },
  body: { fontSize: 16 },
  caption: { fontSize: 13, fontWeight: '600' },
  muted: { fontSize: 14, color: Colors.textSecondary },
}));

/** Read when drawn, so the accent follows the theme. */
const buttonVariant = (variant: 'primary' | 'secondary' | 'ghost' | 'danger') =>
  ({
    primary: { bg: Colors.accent, fg: '#fff' },
    secondary: { bg: Colors.surfaceRaised, fg: Colors.text },
    ghost: { bg: 'transparent', fg: Colors.textSecondary },
    danger: { bg: 'rgba(255,77,79,0.14)', fg: Colors.danger },
  })[variant];

const styles = themedStyles(() => ({
  text: { color: Colors.text },
  button: {
    height: 52,
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.four,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
  },
  buttonText: { fontSize: 16, fontWeight: '700' },
  iconButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.surfaceRaised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: -2,
    right: -2,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: 9,
    backgroundColor: Colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: '#fff', fontSize: 11, fontWeight: '800' },
  field: {
    height: 52,
    borderRadius: Radius.md,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: Spacing.three,
    color: Colors.text,
    fontSize: 16,
  },
  avatar: {
    backgroundColor: Colors.surfaceRaised,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  initials: { color: Colors.text, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  empty: { alignItems: 'center', gap: Spacing.two, padding: Spacing.five },
}));
