import * as Haptics from 'expo-haptics';

import { useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  View,
  type TextInputInstance,
} from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AuthField } from '@/components/auth/auth-field';
import { GradientButton } from '@/components/auth/gradient-button';
import { FormError } from '@/components/auth-shell';
import { Icon } from '@/components/icon';
import { SettingsHeader } from '@/components/settings';
import { AppText } from '@/components/ui';
import { Colors, Radius, Spacing, screenColumn } from '@/constants/theme';
import { api } from '@/lib/api';
import { useAuth, useMe } from '@/lib/auth';
import { goBack } from '@/lib/navigation';
import { themedStyles } from '@/lib/themed-styles';

/**
 * Change the password, or set one for an account made with Google / Facebook. Other
 * devices are signed out; this one stays in with a fresh token.
 */
export default function PasswordScreen() {
  const me = useMe();
  const { adoptToken, setUser } = useAuth();
  const hasPassword = me.hasPassword !== false;
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [done, setDone] = useState(false);
  const nextRef = useRef<TextInputInstance>(null);
  const againRef = useRef<TextInputInstance>(null);

  const longEnough = next.length >= 8;
  const same = again.length > 0 && again === next;
  const ready = (!hasPassword || current.length > 0) && longEnough && same;

  async function submit() {
    if (!ready || busy) return;
    setBusy(true);
    setError(null);
    try {
      const { accessToken } = await api.changePassword(next, hasPassword ? current : undefined);
      await adoptToken(accessToken);
      setUser({ ...me, hasPassword: true });
      if (Platform.OS !== 'web')
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setDone(true);
      setTimeout(() => goBack('/profile'), 1400);
    } catch (e) {
      setError((e as Error).message);
      setAttempt((n) => n + 1);
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <SettingsHeader title={hasPassword ? 'Đổi mật khẩu' : 'Đặt mật khẩu'} />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.intro}>
            <View style={styles.introIcon}>
              <Icon name="lock" size={24} color="#43E5A0" />
            </View>
            <AppText variant="muted" style={{ flex: 1, lineHeight: 20 }}>
              {hasPassword
                ? 'Sau khi đổi, mọi thiết bị khác sẽ bị đăng xuất. Thiết bị này vẫn giữ đăng nhập.'
                : 'Tài khoản của bạn tạo bằng Google / Facebook. Đặt mật khẩu để có thể đăng nhập bằng email.'}
            </AppText>
          </View>

          {done ? (
            <Animated.View entering={FadeIn} style={styles.done}>
              <AppText style={{ fontSize: 40 }}>✅</AppText>
              <AppText variant="heading">
                {hasPassword ? 'Đã đổi mật khẩu' : 'Đã đặt mật khẩu'}
              </AppText>
            </Animated.View>
          ) : (
            <View style={{ gap: Spacing.three }}>
              {hasPassword && (
                <AuthField
                  label="Mật khẩu hiện tại"
                  icon="lock"
                  secure
                  value={current}
                  onChangeText={setCurrent}
                  autoComplete="current-password"
                  textContentType="password"
                  returnKeyType="next"
                  submitBehavior="submit"
                  onSubmitEditing={() => nextRef.current?.focus()}
                />
              )}
              <AuthField
                ref={nextRef}
                label="Mật khẩu mới"
                icon="lock"
                secure
                value={next}
                onChangeText={setNext}
                autoComplete="new-password"
                textContentType="newPassword"
                hint="Ít nhất 8 ký tự"
                error={next.length > 0 && !longEnough ? 'Cần ít nhất 8 ký tự' : null}
                returnKeyType="next"
                submitBehavior="submit"
                onSubmitEditing={() => againRef.current?.focus()}
              />
              <AuthField
                ref={againRef}
                label="Nhập lại mật khẩu mới"
                icon="lock"
                secure
                value={again}
                onChangeText={setAgain}
                autoComplete="new-password"
                textContentType="newPassword"
                valid={same}
                error={
                  again.length >= next.length && again.length > 0 && !same
                    ? 'Chưa khớp mật khẩu mới'
                    : null
                }
                returnKeyType="go"
                onSubmitEditing={submit}
              />
              <FormError message={error} attempt={attempt} />
              <GradientButton
                title={hasPassword ? 'Đổi mật khẩu' : 'Đặt mật khẩu'}
                loading={busy}
                disabled={!ready}
                onPress={submit}
              />
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = themedStyles(() => ({
  safe: { ...screenColumn, backgroundColor: Colors.screen },
  content: { padding: Spacing.three, gap: Spacing.four },
  intro: {
    flexDirection: 'row',
    gap: Spacing.three,
    alignItems: 'center',
    padding: Spacing.three,
    borderRadius: Radius.md,
    backgroundColor: Colors.surface,
  },
  introIcon: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: 'rgba(67,229,160,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  done: { alignItems: 'center', gap: Spacing.two, paddingVertical: Spacing.five },
}));
