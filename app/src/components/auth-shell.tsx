import { BlurView } from 'expo-blur';
import { router } from 'expo-router';
import { useEffect, type ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Animated, {
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Aurora } from '@/components/auth/aurora';
import { LogoMark } from '@/components/auth/brand';
import { Icon } from '@/components/icon';
import { Colors, Radius, Spacing } from '@/constants/theme';
import { themedStyles } from '@/lib/themed-styles';

/** Each block of the screen comes in a beat after the one above it. */
const enter = (i: number) =>
  FadeInDown.delay(60 + i * 70)
    .duration(520)
    .springify()
    .damping(18);

/**
 * The frame of the sign-in and sign-up screens: moving aurora behind, a back button,
 * the logo, a title and subtitle, then the form on a frosted card and a footer.
 */
export function AuthShell({
  title,
  subtitle,
  top,
  children,
  footer,
  onBack,
}: {
  title: string;
  subtitle: string;
  /** Above the title, e.g. a step indicator. */
  top?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  /** Defaults to going back (or to the welcome screen). */
  onBack?: () => void;
}) {
  const back = onBack ?? (() => (router.canGoBack() ? router.back() : router.replace('/welcome')));
  return (
    <View style={styles.root}>
      <Aurora dim />
      <SafeAreaView style={{ flex: 1 }}>
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}>
            <Animated.View entering={enter(0)} style={styles.topBar}>
              <Pressable
                onPress={back}
                hitSlop={8}
                accessibilityLabel="Quay lại"
                style={({ pressed }) => [styles.back, pressed && { opacity: 0.6 }]}>
                <Icon name="back" size={18} />
              </Pressable>
              {top}
            </Animated.View>

            <Animated.View entering={enter(1)}>
              <LogoMark size={52} />
            </Animated.View>
            <Animated.View entering={enter(2)} style={{ gap: Spacing.two }}>
              <Text style={styles.title}>{title}</Text>
              <Text style={styles.subtitle}>{subtitle}</Text>
            </Animated.View>

            <Animated.View entering={enter(3)} style={styles.cardWrap}>
              <BlurView intensity={40} tint="dark" style={styles.card}>
                {children}
              </BlurView>
            </Animated.View>

            {footer && (
              <Animated.View entering={enter(4)} style={styles.footer}>
                {footer}
              </Animated.View>
            )}
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

/** A red banner for a failed submit; it shakes each time a new error comes in. */
export function FormError({ message, attempt }: { message: string | null; attempt: number }) {
  const x = useSharedValue(0);
  useEffect(() => {
    if (!message) return;
    x.set(
      withSequence(
        withTiming(-8, { duration: 50 }),
        withTiming(8, { duration: 60 }),
        withTiming(-5, { duration: 60 }),
        withTiming(5, { duration: 60 }),
        withTiming(0, { duration: 50 }),
      ),
    );
  }, [message, attempt, x]);
  const shake = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));
  if (!message) return null;
  return (
    <Animated.View entering={FadeInDown.duration(220)} style={[styles.error, shake]}>
      <Icon name="warning" size={16} color={Colors.danger} />
      <Text style={styles.errorText}>{message}</Text>
    </Animated.View>
  );
}

/** "Chưa có tài khoản? Đăng ký" */
export function FooterLink({
  text,
  action,
  onPress,
}: {
  text: string;
  action: string;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} hitSlop={8} style={({ pressed }) => pressed && { opacity: 0.6 }}>
      <Text style={styles.footerText}>
        {text} <Text style={styles.footerAction}>{action}</Text>
      </Text>
    </Pressable>
  );
}

const styles = themedStyles(() => ({
  root: { flex: 1, backgroundColor: Colors.background },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: Spacing.four,
    paddingBottom: Spacing.four,
    gap: Spacing.four,
    maxWidth: 480,
    width: '100%',
    alignSelf: 'center',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: Spacing.two,
    gap: Spacing.three,
  },
  back: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.14)',
  },
  title: { color: Colors.text, fontSize: 32, fontWeight: '800', letterSpacing: -0.8 },
  subtitle: { color: Colors.textSecondary, fontSize: 16, lineHeight: 23 },
  cardWrap: {
    borderRadius: Radius.lg,
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 30,
    shadowOffset: { width: 0, height: 16 },
  },
  card: {
    borderRadius: Radius.lg,
    overflow: 'hidden',
    padding: Spacing.four - 4,
    gap: Spacing.three,
    backgroundColor: 'rgba(23,23,29,0.55)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  footer: { alignItems: 'center' },
  footerText: { color: Colors.textSecondary, fontSize: 15 },
  footerAction: { color: Colors.accent, fontWeight: '700' },
  error: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    padding: Spacing.three - 4,
    borderRadius: Radius.sm + 2,
    backgroundColor: 'rgba(255,77,79,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,77,79,0.3)',
  },
  errorText: { flex: 1, color: '#FF8A8C', fontSize: 14, fontWeight: '500' },
}));
