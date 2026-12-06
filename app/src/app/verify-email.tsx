import Head from 'expo-router/head';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { GradientButton } from '@/components/auth/gradient-button';
import { AuthShell } from '@/components/auth-shell';
import { Colors } from '@/constants/theme';
import { useAuth } from '@/lib/auth';

/**
 * The page the sign-up email's "Xác nhận email" button opens (…/verify-email?token=…):
 * the token makes the account, then this browser is signed in. Open whether signed in
 * or not, so the guards don't send the visitor elsewhere first.
 */
export default function VerifyEmailScreen() {
  const { token } = useLocalSearchParams<{ token?: string }>();
  const { verifySignUp } = useAuth();
  const [error, setError] = useState<string | null>(
    token ? null : 'Liên kết không đầy đủ, hãy mở lại từ email',
  );

  useEffect(() => {
    if (!token) return;
    verifySignUp(token)
      .then(() => router.replace('/'))
      .catch((e) => setError((e as Error).message));
    // Once per link: the token is used up by the first try.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <AuthShell
      title={error ? 'Chưa xác nhận được 😕' : 'Đang xác nhận email…'}
      subtitle={error ?? 'Chờ chút, PicCap đang tạo tài khoản cho bạn.'}>
      <Head>
        <title>Xác nhận email · PicCap</title>
      </Head>
      {error ? (
        <GradientButton title="Về trang đăng ký" onPress={() => router.replace('/register')} />
      ) : (
        <View style={{ alignItems: 'center' }}>
          <ActivityIndicator color={Colors.text} />
        </View>
      )}
    </AuthShell>
  );
}
