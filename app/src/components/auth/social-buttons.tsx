import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { Colors, Radius, Spacing } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import type { OAuthProvider } from '@/lib/types';
import { themedStyles } from '@/lib/themed-styles';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

function GoogleLogo({ size = 20 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48">
      <Path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <Path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <Path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <Path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </Svg>
  );
}

function FacebookLogo({ size = 20 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        fill="#fff"
        d="M24 12.073C24 5.405 18.627 0 12 0S0 5.405 0 12.073C0 18.1 4.388 23.094 10.125 24v-8.437H7.078v-3.49h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.49h-2.796V24C19.612 23.094 24 18.1 24 12.073z"
      />
    </Svg>
  );
}

const LOOK = {
  google: { bg: '#fff', fg: '#1F1F1F', label: 'Google', Logo: GoogleLogo },
  facebook: { bg: '#1877F2', fg: '#fff', label: 'Facebook', Logo: FacebookLogo },
} as const;

function SocialButton({
  provider,
  busy,
  disabled,
  onPress,
}: {
  provider: OAuthProvider;
  busy: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  const { bg, fg, label, Logo } = LOOK[provider];
  const pressed = useSharedValue(0);
  const scale = useAnimatedStyle(() => ({
    transform: [{ scale: withSpring(pressed.get() ? 0.97 : 1, { damping: 15, stiffness: 400 }) }],
  }));
  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={`Tiếp tục với ${label}`}
      disabled={disabled}
      onPressIn={() => pressed.set(1)}
      onPressOut={() => pressed.set(0)}
      onPress={onPress}
      style={[
        styles.button,
        { backgroundColor: bg },
        disabled && !busy && { opacity: 0.5 },
        scale,
      ]}>
      {busy ? (
        <ActivityIndicator color={fg} />
      ) : (
        <>
          <View style={styles.logo}>
            <Logo />
          </View>
          <Text style={[styles.text, { color: fg }]}>Tiếp tục với {label}</Text>
        </>
      )}
    </AnimatedPressable>
  );
}

/**
 * "Tiếp tục với Google / Facebook". Errors go to `onError`, for the screen's own banner;
 * closing the browser sheet is not an error.
 */
export function SocialButtons({
  onError,
  disabled,
}: {
  onError: (message: string | null) => void;
  disabled?: boolean;
}) {
  const { signInWith } = useAuth();
  const [busy, setBusy] = useState<OAuthProvider | null>(null);

  async function go(provider: OAuthProvider) {
    if (Platform.OS !== 'web') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onError(null);
    setBusy(provider);
    try {
      const result = await signInWith(provider);
      if (typeof result === 'string')
        router.push({ pathname: '/two-factor', params: { token: result } });
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <View style={{ gap: Spacing.two + 4 }}>
      {(['google', 'facebook'] as const).map((p) => (
        <SocialButton
          key={p}
          provider={p}
          busy={busy === p}
          disabled={!!busy || !!disabled}
          onPress={() => go(p)}
        />
      ))}
    </View>
  );
}

/** ——— hoặc ——— */
export function OrDivider({ label = 'hoặc' }: { label?: string }) {
  return (
    <View style={styles.divider}>
      <View style={styles.line} />
      <Text style={styles.dividerText}>{label}</Text>
      <View style={styles.line} />
    </View>
  );
}

const styles = themedStyles(() => ({
  button: {
    height: 54,
    borderRadius: Radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three - 4,
    paddingHorizontal: Spacing.four,
  },
  logo: { width: 22, alignItems: 'center' },
  text: { fontSize: 16, fontWeight: '700' },
  divider: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  line: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.18)' },
  dividerText: { color: Colors.textMuted, fontSize: 13, fontWeight: '600' },
}));
