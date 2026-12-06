import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, View } from 'react-native';

import { AppText, Button } from '@/components/ui';
import { Colors, Spacing } from '@/constants/theme';
import { useAuth } from '@/lib/auth';

/**
 * Where Google / Facebook sign-in returns to.
 *
 * In the app, the browser sheet that started it reads the result; if the link still
 * opens the app (some Android browsers), go back. On the web the whole page went to
 * the provider and comes back here with `code` (or `error`): finish signing in. Once
 * signed in, the signed-in screens take over by themselves.
 */
export default function OAuthReturn() {
  if (Platform.OS !== 'web') return <Redirect href="/login" />;
  return <WebReturn />;
}

function WebReturn() {
  const { code, error } = useLocalSearchParams<{ code?: string; error?: string }>();
  const { completeWebSignIn } = useAuth();
  const [failed, setFailed] = useState<string | null>(
    error && error !== 'cancelled' ? error : null,
  );

  useEffect(() => {
    if (error === 'cancelled') return void router.replace('/login');
    if (error || !code) return;
    completeWebSignIn(code)
      .then((result) => {
        if (typeof result === 'string')
          router.replace({ pathname: '/two-factor', params: { token: result } });
      })
      .catch((e) => setFailed((e as Error).message));
    // Once per return from the provider.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!code && !error) return <Redirect href="/login" />;

  return (
    <View
      style={{
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        gap: Spacing.three,
        padding: Spacing.four,
      }}>
      {failed ? (
        <>
          <AppText variant="heading" style={{ textAlign: 'center' }}>
            Đăng nhập không thành công
          </AppText>
          <AppText variant="muted" style={{ textAlign: 'center' }}>
            {failed}
          </AppText>
          <Button title="Thử lại" onPress={() => router.replace('/login')} />
        </>
      ) : (
        <>
          <ActivityIndicator color={Colors.text} />
          <AppText variant="muted">Đang đăng nhập…</AppText>
        </>
      )}
    </View>
  );
}
