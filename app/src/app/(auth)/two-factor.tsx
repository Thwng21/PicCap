import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { AuthField } from '@/components/auth/auth-field';
import { GradientButton } from '@/components/auth/gradient-button';
import { AuthShell, FooterLink, FormError } from '@/components/auth-shell';
import { useAuth } from '@/lib/auth';

/**
 * The second step of signing in with two-step verification on: the 6-digit code from
 * the authenticator app, or one of the recovery codes.
 */
export default function TwoFactorScreen() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const { completeSecondStep } = useAuth();
  const [code, setCode] = useState('');
  const [recovery, setRecovery] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  const ready = recovery ? code.replace(/[^a-z0-9]/gi, '').length >= 8 : code.length === 6;

  async function submit(value = code) {
    if (loading || !token) return;
    setError(null);
    setLoading(true);
    try {
      await completeSecondStep(token, value);
    } catch (e) {
      setError((e as Error).message);
      setAttempt((n) => n + 1);
      setCode('');
      setLoading(false);
    }
  }

  return (
    <AuthShell
      title="Xác thực 2 lớp 🔐"
      subtitle={
        recovery
          ? 'Nhập một mã dự phòng bạn đã lưu khi bật xác thực 2 lớp. Mỗi mã chỉ dùng được một lần.'
          : 'Mở ứng dụng xác thực (Google Authenticator, Authy…) và nhập mã 6 số cho PicCap.'
      }
      footer={
        <FooterLink
          text={recovery ? 'Có điện thoại bên cạnh?' : 'Mất điện thoại?'}
          action={recovery ? 'Dùng mã 6 số' : 'Dùng mã dự phòng'}
          onPress={() => {
            setRecovery((r) => !r);
            setCode('');
            setError(null);
          }}
        />
      }>
      <AuthField
        key={recovery ? 'recovery' : 'totp'}
        label={recovery ? 'Mã dự phòng (vd: abcd-efgh)' : 'Mã 6 số'}
        icon={recovery ? 'shield' : 'lock'}
        value={code}
        onChangeText={(v) => {
          const next = recovery ? v.trim().slice(0, 12) : v.replace(/\D/g, '').slice(0, 6);
          setCode(next);
          // Six digits typed: go, no button needed.
          if (!recovery && next.length === 6) void submit(next);
        }}
        keyboardType={recovery ? 'default' : 'number-pad'}
        textContentType="oneTimeCode"
        autoComplete="one-time-code"
        autoFocus
        returnKeyType="go"
        onSubmitEditing={() => ready && submit()}
      />
      <FormError message={error} attempt={attempt} />
      <GradientButton
        title="Xác nhận"
        icon="arrowRight"
        loading={loading}
        disabled={!ready}
        onPress={() => submit()}
      />
      <FooterLink
        text="Không phải bạn?"
        action="Đăng nhập lại"
        onPress={() => router.replace('/login')}
      />
    </AuthShell>
  );
}
