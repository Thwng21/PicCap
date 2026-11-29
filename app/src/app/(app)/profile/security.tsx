import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import QRCode from 'react-native-qrcode-svg';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AuthField } from '@/components/auth/auth-field';
import { GradientButton } from '@/components/auth/gradient-button';
import { FormError } from '@/components/auth-shell';
import { Icon, type IconName } from '@/components/icon';
import { SettingsHeader } from '@/components/settings';
import { AppText, Button } from '@/components/ui';
import { Colors, Radius, Spacing, screenColumn } from '@/constants/theme';
import { api } from '@/lib/api';
import { useAuth, useMe } from '@/lib/auth';
import { themedStyles } from '@/lib/themed-styles';

type Stage =
  | { kind: 'idle' }
  | { kind: 'setup'; secret: string; otpauthUrl: string }
  | { kind: 'codes'; codes: string[]; renewed?: boolean };

const haptic = () => {
  if (Platform.OS !== 'web')
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
};

/** Two-step verification: turn it on with an authenticator app, recovery codes, turn it off. */
export default function SecurityScreen() {
  const me = useMe();
  const { setUser } = useAuth();
  const [stage, setStage] = useState<Stage>({ kind: 'idle' });
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [copied, setCopied] = useState<string | null>(null);

  async function run(label: string, action: () => Promise<void>) {
    setBusy(label);
    setError(null);
    try {
      await action();
    } catch (e) {
      setError((e as Error).message);
      setAttempt((n) => n + 1);
    } finally {
      setBusy(null);
    }
  }

  const start = () =>
    run('start', async () => {
      const s = await api.startTwoFactor();
      setCode('');
      setStage({ kind: 'setup', ...s });
    });

  const confirm = () =>
    run('confirm', async () => {
      const { recoveryCodes } = await api.confirmTwoFactor(code);
      setUser({ ...me, twoFactor: true });
      setCode('');
      haptic();
      setStage({ kind: 'codes', codes: recoveryCodes });
    });

  const renew = () =>
    run('renew', async () => {
      const { recoveryCodes } = await api.renewRecoveryCodes(code);
      setCode('');
      setStage({ kind: 'codes', codes: recoveryCodes, renewed: true });
    });

  const disable = () =>
    run('disable', async () => {
      await api.disableTwoFactor(code);
      setUser({ ...me, twoFactor: false });
      setCode('');
      haptic();
      setStage({ kind: 'idle' });
    });

  async function copy(text: string, what: string) {
    await Clipboard.setStringAsync(text);
    setCopied(what);
    setTimeout(() => setCopied((c) => (c === what ? null : c)), 1600);
  }

  async function openAuthenticator(url: string) {
    try {
      await Linking.openURL(url);
    } catch {
      setError(
        'Chưa có ứng dụng xác thực trên máy. Hãy cài Google Authenticator hoặc Authy, rồi thêm khoá ở trên.',
      );
    }
  }

  const codeField = (
    <AuthField
      label="Mã 6 số từ ứng dụng xác thực"
      icon="shield"
      value={code}
      onChangeText={(v) => setCode(v.replace(/\s/g, '').slice(0, 12))}
      keyboardType="number-pad"
      textContentType="oneTimeCode"
      autoComplete="one-time-code"
      hint={me.twoFactor ? 'Hoặc một mã dự phòng' : undefined}
    />
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <SettingsHeader title="Xác thực 2 lớp" />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Animated.View entering={FadeInDown.duration(360)} style={styles.status}>
            <View style={[styles.statusIcon, me.twoFactor && styles.statusIconOn]}>
              <Icon
                name="shield"
                size={30}
                color={me.twoFactor ? '#43E5A0' : Colors.textSecondary}
              />
            </View>
            <Text style={styles.statusTitle}>{me.twoFactor ? 'Đang bật' : 'Đang tắt'}</Text>
            <AppText variant="muted" style={styles.statusText}>
              {me.twoFactor
                ? 'Mỗi lần đăng nhập ở thiết bị mới, PicCap sẽ hỏi thêm mã 6 số từ ứng dụng xác thực.'
                : 'Thêm một lớp bảo vệ: ngoài mật khẩu, cần mã 6 số thay đổi mỗi 30 giây từ ứng dụng trên điện thoại của bạn.'}
            </AppText>
          </Animated.View>

          {stage.kind === 'codes' ? (
            <Animated.View entering={FadeIn} style={{ gap: Spacing.three }}>
              <View style={styles.card}>
                <Text style={styles.cardTitle}>
                  {stage.renewed ? 'Mã dự phòng mới' : '🎉 Đã bật! Lưu mã dự phòng'}
                </Text>
                <AppText variant="muted" style={{ lineHeight: 19 }}>
                  Nếu mất điện thoại, dùng một trong các mã này để đăng nhập. Mỗi mã dùng được một
                  lần. Hãy lưu ở nơi an toàn — chúng chỉ hiện một lần.
                </AppText>
                <View style={styles.codes}>
                  {stage.codes.map((c) => (
                    <Text key={c} style={styles.code}>
                      {c}
                    </Text>
                  ))}
                </View>
                <Button
                  title={copied === 'codes' ? 'Đã sao chép ✓' : 'Sao chép tất cả'}
                  icon="copy"
                  variant="secondary"
                  onPress={() => copy(stage.codes.join('\n'), 'codes')}
                />
              </View>
              <GradientButton title="Tôi đã lưu mã" onPress={() => setStage({ kind: 'idle' })} />
            </Animated.View>
          ) : stage.kind === 'setup' ? (
            <Animated.View entering={FadeIn} style={{ gap: Spacing.three }}>
              <Step n={1} title="Thêm PicCap vào ứng dụng xác thực">
                <AppText variant="muted" style={{ lineHeight: 19 }}>
                  Dùng Google Authenticator, Authy hoặc Microsoft Authenticator. Trên điện thoại
                  này, bấm “Mở ứng dụng xác thực”; từ máy khác thì quét mã QR.
                </AppText>
                <View style={styles.qr}>
                  <QRCode
                    value={stage.otpauthUrl}
                    size={168}
                    backgroundColor="#fff"
                    color="#0B0B0F"
                  />
                </View>
                <Button
                  title="Mở ứng dụng xác thực"
                  icon="shield"
                  onPress={() => openAuthenticator(stage.otpauthUrl)}
                />
                <Pressable onPress={() => copy(stage.secret, 'secret')} style={styles.secret}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.secretLabel}>Hoặc nhập khoá thủ công</Text>
                    <Text style={styles.secretText} selectable>
                      {stage.secret.replace(/(.{4})/g, '$1 ').trim()}
                    </Text>
                  </View>
                  <Text style={styles.copy}>{copied === 'secret' ? 'Đã chép ✓' : 'Sao chép'}</Text>
                </Pressable>
              </Step>
              <Step n={2} title="Nhập mã ứng dụng hiện ra">
                {codeField}
                <FormError message={error} attempt={attempt} />
                <GradientButton
                  title="Xác nhận và bật"
                  loading={busy === 'confirm'}
                  disabled={code.length !== 6}
                  onPress={confirm}
                />
              </Step>
            </Animated.View>
          ) : me.twoFactor ? (
            <View style={{ gap: Spacing.three }}>
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Quản lý</Text>
                <AppText variant="muted" style={{ lineHeight: 19 }}>
                  Để tạo mã dự phòng mới hoặc tắt xác thực, nhập mã hiện tại từ ứng dụng.
                </AppText>
                {codeField}
                <FormError message={error} attempt={attempt} />
                <Action
                  icon="sparkles"
                  title="Tạo mã dự phòng mới"
                  busy={busy === 'renew'}
                  disabled={code.length < 6}
                  onPress={renew}
                />
                <Action
                  icon="close"
                  title="Tắt xác thực 2 lớp"
                  danger
                  busy={busy === 'disable'}
                  disabled={code.length < 6}
                  onPress={disable}
                />
              </View>
            </View>
          ) : (
            <View style={{ gap: Spacing.three }}>
              {[
                ['📱', 'Cài ứng dụng xác thực', 'Google Authenticator hoặc Authy (miễn phí).'],
                ['🔗', 'Liên kết với PicCap', 'Một chạm trên điện thoại, hoặc quét mã QR.'],
                ['🔐', 'Đăng nhập an toàn', 'Nhập mã 6 số mỗi khi đăng nhập ở thiết bị mới.'],
              ].map(([icon, title, body], i) => (
                <Animated.View
                  key={title}
                  entering={FadeInDown.delay(80 + i * 60)}
                  style={styles.how}>
                  <Text style={{ fontSize: 24 }}>{icon}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.howTitle}>{title}</Text>
                    <AppText variant="muted" style={{ fontSize: 13 }}>
                      {body}
                    </AppText>
                  </View>
                </Animated.View>
              ))}
              <FormError message={error} attempt={attempt} />
              <GradientButton
                title="Bật xác thực 2 lớp"
                icon="arrowRight"
                loading={busy === 'start'}
                onPress={start}
              />
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <View style={styles.card}>
      <View style={styles.stepHead}>
        <Text style={styles.stepNo}>{n}</Text>
        <Text style={styles.cardTitle}>{title}</Text>
      </View>
      {children}
    </View>
  );
}

function Action({
  icon,
  title,
  danger,
  busy,
  disabled,
  onPress,
}: {
  icon: IconName;
  title: string;
  danger?: boolean;
  busy: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <Button
      title={title}
      icon={icon}
      variant={danger ? 'danger' : 'secondary'}
      loading={busy}
      disabled={disabled}
      onPress={onPress}
    />
  );
}

const styles = themedStyles(() => ({
  safe: { ...screenColumn, backgroundColor: Colors.screen },
  content: { padding: Spacing.three, gap: Spacing.four, paddingBottom: Spacing.six },
  status: { alignItems: 'center', gap: Spacing.two, paddingTop: Spacing.two },
  statusIcon: {
    width: 72,
    height: 72,
    borderRadius: 24,
    backgroundColor: Colors.surfaceRaised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusIconOn: { backgroundColor: 'rgba(67,229,160,0.14)' },
  statusTitle: { color: Colors.text, fontSize: 22, fontWeight: '800' },
  statusText: { textAlign: 'center', lineHeight: 20, paddingHorizontal: Spacing.three },
  card: {
    padding: Spacing.three + 2,
    borderRadius: Radius.lg,
    backgroundColor: Colors.surface,
    gap: Spacing.three,
  },
  cardTitle: { color: Colors.text, fontSize: 17, fontWeight: '800', flexShrink: 1 },
  stepHead: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  stepNo: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: Colors.accent,
    color: '#fff',
    textAlign: 'center',
    lineHeight: 26,
    fontWeight: '900',
    overflow: 'hidden',
  },
  qr: {
    alignSelf: 'center',
    padding: Spacing.three,
    borderRadius: Radius.md,
    backgroundColor: '#fff',
  },
  secret: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    padding: Spacing.three,
    borderRadius: Radius.md,
    backgroundColor: Colors.surfaceRaised,
  },
  secretLabel: { color: Colors.textSecondary, fontSize: 12, fontWeight: '600' },
  secretText: {
    color: Colors.text,
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 1,
    marginTop: 2,
  },
  copy: { color: Colors.accent, fontWeight: '700' },
  codes: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  code: {
    width: '48%',
    textAlign: 'center',
    color: Colors.text,
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 1,
    paddingVertical: Spacing.two,
    borderRadius: Radius.sm,
    backgroundColor: Colors.surfaceRaised,
    overflow: 'hidden',
  },
  how: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.three,
    borderRadius: Radius.md,
    backgroundColor: Colors.surface,
  },
  howTitle: { color: Colors.text, fontSize: 15, fontWeight: '700' },
}));
