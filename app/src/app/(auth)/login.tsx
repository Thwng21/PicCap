import Head from 'expo-router/head';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import type { TextInputInstance } from 'react-native';

import { AuthField } from '@/components/auth/auth-field';
import { GradientButton } from '@/components/auth/gradient-button';
import { OrDivider, SocialButtons } from '@/components/auth/social-buttons';
import { AuthShell, FooterLink, FormError } from '@/components/auth-shell';
import { useAuth } from '@/lib/auth';

export default function LoginScreen() {
  const { signIn } = useAuth();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Counts failed tries, so the same error shakes again. */
  const [attempt, setAttempt] = useState(0);
  const passwordRef = useRef<TextInputInstance>(null);

  const ready = identifier.trim().length > 0 && password.length > 0;

  async function submit() {
    if (!ready || loading) return;
    setError(null);
    setLoading(true);
    try {
      const mfaToken = await signIn(identifier.trim(), password);
      // Two-step on: the code is asked for on the next screen.
      if (mfaToken) {
        setLoading(false);
        router.push({ pathname: '/two-factor', params: { token: mfaToken } });
      }
    } catch (e) {
      setError((e as Error).message);
      setAttempt((n) => n + 1);
      setLoading(false);
    }
  }

  return (
    <AuthShell
      title="Chào mừng trở lại 👋"
      subtitle="Đăng nhập để xem những khoảnh khắc mới nhất từ bạn bè."
      footer={
        <FooterLink
          text="Chưa có tài khoản?"
          action="Đăng ký ngay"
          onPress={() => router.replace('/register')}
        />
      }>
      {/* Web: the tab's title and the description search engines show. */}
      <Head>
        <title>Đăng nhập · PicCap</title>
        <meta
          name="description"
          content="Đăng nhập PicCap để xem khoảnh khắc mới nhất từ bạn bè, nhắn tin và gọi video."
        />
      </Head>
      <SocialButtons onError={setError} disabled={loading} />
      <OrDivider label="hoặc đăng nhập bằng email" />
      <AuthField
        label="Email hoặc username"
        icon="person"
        value={identifier}
        onChangeText={setIdentifier}
        autoComplete="username"
        textContentType="username"
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => passwordRef.current?.focus()}
      />
      <AuthField
        ref={passwordRef}
        label="Mật khẩu"
        icon="lock"
        secure
        value={password}
        onChangeText={setPassword}
        autoComplete="current-password"
        textContentType="password"
        returnKeyType="go"
        onSubmitEditing={submit}
      />
      <FormError message={error} attempt={attempt} />
      <GradientButton
        title="Đăng nhập"
        icon="arrowRight"
        onPress={submit}
        loading={loading}
        disabled={!ready}
      />
    </AuthShell>
  );
}
