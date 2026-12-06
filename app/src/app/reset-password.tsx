import Head from 'expo-router/head';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { Text, type TextInputInstance } from 'react-native';

import { AuthField } from '@/components/auth/auth-field';
import { GradientButton } from '@/components/auth/gradient-button';
import { AuthShell, FormError } from '@/components/auth-shell';
import { Colors } from '@/constants/theme';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';

/**
 * The page the "Đổi mật khẩu" email's button opens (…/reset-password?token=…): set a
 * new password. Every device is signed out, this browser too; then sign in again.
 * Open whether signed in or not.
 */
export default function ResetPasswordScreen() {
  const { token } = useLocalSearchParams<{ token?: string }>();
  const { user, signOut } = useAuth();
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(
    token ? null : 'Liên kết không đầy đủ, hãy mở lại từ email',
  );
  const [attempt, setAttempt] = useState(0);
  const [done, setDone] = useState(false);
  const againRef = useRef<TextInputInstance>(null);

  const longEnough = next.length >= 8;
  const same = again.length > 0 && again === next;
  const ready = !!token && longEnough && same;

  async function submit() {
    if (!ready || busy) return;
    setBusy(true);
    setError(null);
    try {
      await api.resetPassword(token!, next);
      // The old sign-in no longer works anywhere: drop it here too.
      if (user) await signOut();
      setDone(true);
    } catch (e) {
      setError((e as Error).message);
      setAttempt((n) => n + 1);
    } finally {
      setBusy(false);
    }
  }

  if (done)
    return (
      <AuthShell
        title="Đã đổi mật khẩu ✅"
        subtitle="Mọi thiết bị đã được đăng xuất. Hãy đăng nhập lại bằng mật khẩu mới.">
        <Head>
          <title>Đã đổi mật khẩu · PicCap</title>
        </Head>
        <GradientButton
          title="Đăng nhập"
          icon="arrowRight"
          onPress={() => router.replace('/login')}
        />
      </AuthShell>
    );

  return (
    <AuthShell
      title="Đặt mật khẩu mới 🔒"
      subtitle="Mật khẩu mới cần ít nhất 8 ký tự. Sau khi đổi, mọi thiết bị sẽ được đăng xuất.">
      <Head>
        <title>Đổi mật khẩu · PicCap</title>
      </Head>
      <AuthField
        label="Mật khẩu mới"
        icon="lock"
        secure
        value={next}
        onChangeText={setNext}
        autoComplete="new-password"
        textContentType="newPassword"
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
          again.length >= next.length && again.length > 0 && !same ? 'Chưa khớp mật khẩu mới' : null
        }
        returnKeyType="go"
        onSubmitEditing={submit}
      />
      <FormError message={error} attempt={attempt} />
      <GradientButton title="Đổi mật khẩu" loading={busy} disabled={!ready} onPress={submit} />
      <Text style={{ color: Colors.textMuted, fontSize: 13, textAlign: 'center' }}>
        Liên kết chỉ dùng được một lần, trong 30 phút.
      </Text>
    </AuthShell>
  );
}
