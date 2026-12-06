import Head from 'expo-router/head';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Text, View, type TextInputInstance } from 'react-native';
import Animated, { useAnimatedStyle, withTiming } from 'react-native-reanimated';

import { AuthField } from '@/components/auth/auth-field';
import { GradientButton } from '@/components/auth/gradient-button';
import { OrDivider, SocialButtons } from '@/components/auth/social-buttons';
import { AuthShell, FooterLink, FormError } from '@/components/auth-shell';
import { Colors, Spacing } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { themedStyles } from '@/lib/themed-styles';

const USERNAME = /^[a-z0-9_.]{3,20}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** 0–4: length, then a mix of cases, digits and symbols. */
function strength(pw: string) {
  if (pw.length < 8) return pw.length ? 1 : 0;
  let score = 1;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score++;
  if (/\d/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw) || pw.length >= 14) score++;
  return Math.min(score, 4);
}
const STRENGTH = [
  { label: '', color: 'rgba(255,255,255,0.1)' },
  { label: 'Yếu', color: '#FF4D4F' },
  { label: 'Tạm được', color: '#FF8A5C' },
  { label: 'Khá mạnh', color: '#FFD25C' },
  { label: 'Rất mạnh', color: '#43E5A0' },
];

type Key = 'displayName' | 'username' | 'email' | 'password';

/** One page: Google / Facebook, or name, username, email and password. */
export default function RegisterScreen() {
  const { signUp, verifySignUp } = useAuth();
  /** Set once the code is mailed: the page asks for it instead of the form. */
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState('');
  /** Seconds before another code can be asked for. */
  const [resendIn, setResendIn] = useState(0);

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);
  const [form, setForm] = useState<Record<Key, string>>({
    displayName: '',
    username: '',
    email: '',
    password: '',
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  /** Fields left once: their errors show from then on, not while you're still typing. */
  const [touched, setTouched] = useState<Partial<Record<Key, boolean>>>({});
  const usernameRef = useRef<TextInputInstance>(null);
  const emailRef = useRef<TextInputInstance>(null);
  const passwordRef = useRef<TextInputInstance>(null);

  const set = (key: Key) => (value: string) => setForm((f) => ({ ...f, [key]: value }));
  const touch = (key: Key) => () => setTouched((t) => ({ ...t, [key]: true }));

  const nameOk = form.displayName.trim().length > 0;
  const usernameOk = USERNAME.test(form.username);
  const emailOk = EMAIL.test(form.email.trim());
  const passwordOk = form.password.length >= 8;
  const valid = nameOk && usernameOk && emailOk && passwordOk;

  async function submit() {
    if (loading) return;
    if (!valid) {
      // Show what's missing instead of doing nothing.
      setTouched({ displayName: true, username: true, email: true, password: true });
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const email = form.email.trim().toLowerCase();
      await signUp({ ...form, displayName: form.displayName.trim(), email });
      setSentTo(email);
      setCode('');
      setResendIn(60);
    } catch (e) {
      setError((e as Error).message);
      setAttempt((n) => n + 1);
    } finally {
      setLoading(false);
    }
  }

  async function verify() {
    if (!sentTo || loading || code.length !== 6) return;
    setError(null);
    setLoading(true);
    try {
      // Signed in: the app's screens take over.
      await verifySignUp(sentTo, code);
    } catch (e) {
      setError((e as Error).message);
      setAttempt((n) => n + 1);
      setLoading(false);
    }
  }

  if (sentTo)
    return (
      <AuthShell
        title="Xác nhận email 📬"
        subtitle={`Nhập mã 6 số PicCap vừa gửi tới ${sentTo}. Không thấy thư? Hãy xem cả mục Spam.`}
        footer={
          <FooterLink
            text="Sai email?"
            action="Sửa thông tin"
            onPress={() => {
              setSentTo(null);
              setError(null);
            }}
          />
        }>
        <Head>
          <title>Xác nhận email · PicCap</title>
        </Head>
        <AuthField
          label="Mã xác nhận"
          icon="mail"
          value={code}
          onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 6))}
          keyboardType="number-pad"
          autoComplete="one-time-code"
          textContentType="oneTimeCode"
          maxLength={6}
          valid={code.length === 6}
          autoFocus
          returnKeyType="go"
          onSubmitEditing={verify}
        />
        <FormError message={error} attempt={attempt} />
        <GradientButton
          title="Xác nhận và tạo tài khoản"
          icon="arrowRight"
          loading={loading}
          disabled={code.length !== 6}
          onPress={verify}
        />
        <GradientButton
          title={resendIn > 0 ? `Gửi lại mã sau ${resendIn}s` : 'Gửi lại mã'}
          variant="outline"
          disabled={resendIn > 0 || loading}
          onPress={submit}
        />
      </AuthShell>
    );

  return (
    <AuthShell
      title="Tạo tài khoản ✨"
      subtitle="Tham gia PicCap để chia sẻ khoảnh khắc với bạn bè thân."
      footer={
        <FooterLink
          text="Đã có tài khoản?"
          action="Đăng nhập"
          onPress={() => router.replace('/login')}
        />
      }>
      {/* Web: the tab's title and the description search engines show. */}
      <Head>
        <title>Tạo tài khoản · PicCap</title>
        <meta
          name="description"
          content="Tạo tài khoản PicCap miễn phí để chia sẻ ảnh, video và khoảnh khắc với bạn thân."
        />
      </Head>
      <SocialButtons onError={setError} disabled={loading} />
      <OrDivider label="hoặc đăng ký bằng email" />

      <AuthField
        label="Tên hiển thị"
        icon="person"
        value={form.displayName}
        onChangeText={set('displayName')}
        onBlur={touch('displayName')}
        autoCapitalize="words"
        autoComplete="name"
        textContentType="name"
        maxLength={40}
        valid={nameOk}
        error={touched.displayName && !nameOk ? 'Hãy nhập tên của bạn' : null}
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => usernameRef.current?.focus()}
      />
      <AuthField
        ref={usernameRef}
        label="Username"
        icon="at"
        prefix="@"
        value={form.username}
        onChangeText={(v) => set('username')(v.toLowerCase().replace(/[^a-z0-9_.]/g, ''))}
        onBlur={touch('username')}
        autoComplete="username-new"
        textContentType="username"
        maxLength={20}
        valid={usernameOk}
        error={touched.username && !usernameOk ? '3–20 ký tự: chữ thường, số, “_” hoặc “.”' : null}
        hint="Bạn bè sẽ tìm bạn bằng username này"
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => emailRef.current?.focus()}
      />
      <AuthField
        ref={emailRef}
        label="Email"
        icon="mail"
        value={form.email}
        onChangeText={set('email')}
        onBlur={touch('email')}
        keyboardType="email-address"
        autoComplete="email"
        textContentType="emailAddress"
        valid={emailOk}
        error={touched.email && !emailOk ? 'Email chưa đúng định dạng' : null}
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => passwordRef.current?.focus()}
      />
      <View style={{ gap: Spacing.two }}>
        <AuthField
          ref={passwordRef}
          label="Mật khẩu"
          icon="lock"
          secure
          value={form.password}
          onChangeText={set('password')}
          onBlur={touch('password')}
          autoComplete="new-password"
          textContentType="newPassword"
          error={touched.password && !passwordOk ? 'Mật khẩu cần ít nhất 8 ký tự' : null}
          returnKeyType="go"
          onSubmitEditing={submit}
        />
        <StrengthMeter score={strength(form.password)} />
      </View>

      <FormError message={error} attempt={attempt} />
      <GradientButton title="Tạo tài khoản" icon="arrowRight" loading={loading} onPress={submit} />
    </AuthShell>
  );
}

function StrengthMeter({ score }: { score: number }) {
  const info = STRENGTH[score];
  return (
    <View style={styles.meter}>
      <View style={styles.bars}>
        {[1, 2, 3, 4].map((i) => (
          <Bar key={i} on={i <= score} color={info.color} />
        ))}
      </View>
      <Text style={[styles.meterLabel, { color: score ? info.color : Colors.textMuted }]}>
        {score ? info.label : 'Ít nhất 8 ký tự'}
      </Text>
    </View>
  );
}

function Bar({ on, color }: { on: boolean; color: string }) {
  const style = useAnimatedStyle(() => ({
    backgroundColor: withTiming(on ? color : 'rgba(255,255,255,0.1)', { duration: 220 }),
  }));
  return <Animated.View style={[styles.bar, style]} />;
}

const styles = themedStyles(() => ({
  meter: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, paddingHorizontal: 4 },
  bars: { flex: 1, flexDirection: 'row', gap: 6 },
  bar: { flex: 1, height: 4, borderRadius: 2 },
  meterLabel: { fontSize: 12, fontWeight: '700', minWidth: 70, textAlign: 'right' },
}));
