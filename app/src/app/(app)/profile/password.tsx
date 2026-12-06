import * as Haptics from 'expo-haptics';

import { useEffect, useState } from 'react';
import { Platform, ScrollView, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { GradientButton } from '@/components/auth/gradient-button';
import { FormError } from '@/components/auth-shell';
import { Icon } from '@/components/icon';
import { SettingsHeader } from '@/components/settings';
import { AppText } from '@/components/ui';
import { Colors, Radius, Spacing, screenColumn } from '@/constants/theme';
import { api } from '@/lib/api';
import { useMe } from '@/lib/auth';
import { themedStyles } from '@/lib/themed-styles';

/**
 * Change the password, or set one for an account made with Google / Facebook. It goes
 * through the inbox: PicCap mails a link, and its page sets the new password (and
 * signs every device out).
 */
export default function PasswordScreen() {
  const me = useMe();
  const hasPassword = me.hasPassword !== false;
  /** Where the link went (partly hidden), once sent. */
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [resendIn, setResendIn] = useState(0);

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((n) => n - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  async function send() {
    if (busy || resendIn > 0) return;
    setBusy(true);
    setError(null);
    try {
      const r = await api.sendPasswordLink();
      setSentTo(r.email);
      setResendIn(60);
      if (Platform.OS !== 'web')
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (e) {
      setError((e as Error).message);
      setAttempt((n) => n + 1);
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <SettingsHeader title={hasPassword ? 'Đổi mật khẩu' : 'Đặt mật khẩu'} />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.intro}>
          <View style={styles.introIcon}>
            <Icon name="mail" size={24} color="#43E5A0" />
          </View>
          <AppText variant="muted" style={{ flex: 1, lineHeight: 20 }}>
            {hasPassword
              ? 'PicCap sẽ gửi email kèm nút "Đổi mật khẩu". Bấm nút đó để mở trang đặt mật khẩu mới. Sau khi đổi, mọi thiết bị sẽ được đăng xuất.'
              : 'Tài khoản của bạn tạo bằng Google / Facebook. PicCap sẽ gửi email kèm liên kết để đặt mật khẩu, khi đó bạn có thể đăng nhập bằng email.'}
          </AppText>
        </View>

        {sentTo && (
          <Animated.View entering={FadeIn} style={styles.done}>
            <AppText style={{ fontSize: 40 }}>📬</AppText>
            <AppText variant="heading" style={{ textAlign: 'center' }}>
              Đã gửi email tới {sentTo}
            </AppText>
            <AppText variant="muted" style={{ textAlign: 'center' }}>
              Liên kết có hiệu lực trong 30 phút. Không thấy thư? Hãy xem cả mục Spam.
            </AppText>
          </Animated.View>
        )}

        <FormError message={error} attempt={attempt} />
        <GradientButton
          title={
            resendIn > 0
              ? `Gửi lại email sau ${resendIn}s`
              : sentTo
                ? 'Gửi lại email'
                : 'Gửi email đổi mật khẩu'
          }
          icon="mail"
          loading={busy}
          disabled={resendIn > 0}
          onPress={send}
        />
      </ScrollView>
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
  done: { alignItems: 'center', gap: Spacing.two, paddingVertical: Spacing.four },
}));
