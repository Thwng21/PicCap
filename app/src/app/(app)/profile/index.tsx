import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AuthField } from '@/components/auth/auth-field';
import { Icon } from '@/components/icon';
import { InviteSection } from '@/components/invite';
import { SettingsHeader, SettingsRow, SettingsSection } from '@/components/settings';
import { AppText, Avatar, Button, IconButton } from '@/components/ui';
import { UP_GOLD, UpBadge } from '@/components/up-badge';
import { Colors, Radius, Spacing, Theme, screenColumn } from '@/constants/theme';
import { ACCENTS, BACKGROUNDS, PATTERNS } from '@/constants/themes';
import { api, API_URL } from '@/lib/api';
import { useAuth, useMe } from '@/lib/auth';
import { toSquareJpeg } from '@/lib/image';
import type { ProfileStats } from '@/lib/types';
import { themedStyles } from '@/lib/themed-styles';

const enter = (i: number) => FadeInDown.delay(i * 60).duration(380);

function confirm(title: string, body: string, action: string, run: () => void) {
  if (Platform.OS === 'web') {
    if (window.confirm(`${title}\n\n${body}`)) run();
    return;
  }
  Alert.alert(title, body, [
    { text: 'Huỷ', style: 'cancel' },
    { text: action, style: 'destructive', onPress: run },
  ]);
}

const dateVN = (iso: string) =>
  new Date(iso).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });

/** Your profile: who you are, PicCap Up, and the account's settings. */
export default function ProfileScreen() {
  const me = useMe();
  const { signOut, setUser, adoptToken } = useAuth();
  const [stats, setStats] = useState<ProfileStats | null>(null);
  const [editingName, setEditingName] = useState(false);
  const [name, setName] = useState(me.displayName);
  const [uploading, setUploading] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      api
        .profileStats()
        .then(setStats)
        .catch(() => {});
      // The security switches and Up may have changed on another screen.
      api
        .me()
        .then(setUser)
        .catch(() => {});
    }, [setUser]),
  );

  const upUntil = me.up && me.planExpiresAt ? dateVN(me.planExpiresAt) : null;

  async function changeAvatar() {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.9,
    });
    const asset = result.assets?.[0];
    if (result.canceled || !asset) return;
    setUploading(true);
    try {
      setUser(await api.uploadAvatar(await toSquareJpeg(asset.uri, asset.width, asset.height)));
    } catch (e) {
      setNotice((e as Error).message);
    } finally {
      setUploading(false);
    }
  }

  async function saveName() {
    const next = name.trim();
    setEditingName(false);
    if (!next || next === me.displayName) return setName(me.displayName);
    try {
      setUser(await api.updateMe(next));
    } catch (e) {
      setName(me.displayName);
      setNotice((e as Error).message);
    }
  }

  function signOutOthers() {
    confirm(
      'Đăng xuất khỏi thiết bị khác?',
      'Mọi điện thoại, máy tính khác đang đăng nhập tài khoản này sẽ bị đăng xuất. Thiết bị này vẫn giữ đăng nhập.',
      'Đăng xuất',
      async () => {
        setSigningOut(true);
        try {
          await adoptToken((await api.signOutOtherDevices()).accessToken);
          setNotice('Đã đăng xuất khỏi mọi thiết bị khác');
        } catch (e) {
          setNotice((e as Error).message);
        } finally {
          setSigningOut(false);
        }
      },
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <SettingsHeader title="Hồ sơ" close fallback="/" />
      <ScrollView
        contentContainerStyle={styles.content}
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive">
        {/* Who you are. */}
        <Animated.View entering={enter(0)} style={styles.hero}>
          <LinearGradient
            colors={
              me.up
                ? ['rgba(255,226,122,0.22)', 'rgba(255,179,71,0.05)']
                : ['rgba(255,92,122,0.2)', 'rgba(166,107,255,0.06)']
            }
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
          <Pressable
            onPress={changeAvatar}
            style={styles.avatarWrap}
            accessibilityLabel="Đổi ảnh đại diện">
            <View style={[styles.avatarRing, me.up && { borderColor: UP_GOLD[0] }]}>
              <Avatar user={me} size={92} />
            </View>
            <View style={styles.editBadge}>
              {uploading ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <Icon name="camera" size={14} color="#fff" />
              )}
            </View>
          </Pressable>

          {editingName ? (
            <View style={styles.nameEdit}>
              <TextInput
                value={name}
                onChangeText={setName}
                autoFocus
                maxLength={40}
                onSubmitEditing={saveName}
                onBlur={saveName}
                returnKeyType="done"
                style={styles.nameInput}
              />
            </View>
          ) : (
            <Pressable onPress={() => setEditingName(true)} style={styles.nameRow}>
              <Text style={styles.name} numberOfLines={1}>
                {me.displayName}
              </Text>
              {me.up && <UpBadge />}
              <Icon name="edit" size={14} color={Colors.textMuted} />
            </Pressable>
          )}
          <AppText variant="muted">@{me.username}</AppText>

          <View style={styles.stats}>
            {[
              { label: 'Khoảnh khắc', value: stats?.moments },
              { label: 'Bạn bè', value: stats?.friends, go: '/friends' as const },
              { label: 'Nhóm', value: stats?.groups, go: '/friends' as const },
            ].map((s, i) => (
              <Pressable
                key={s.label}
                disabled={!s.go}
                onPress={() => s.go && router.push(s.go)}
                style={[styles.stat, i > 0 && styles.statDivider]}>
                <Text style={styles.statValue}>{s.value ?? '–'}</Text>
                <Text style={styles.statLabel}>{s.label}</Text>
              </Pressable>
            ))}
          </View>
        </Animated.View>

        {notice && (
          <Pressable onPress={() => setNotice(null)} style={styles.notice}>
            <AppText style={{ flex: 1 }}>{notice}</AppText>
            <Icon name="close" size={14} color={Colors.textSecondary} />
          </Pressable>
        )}

        {/* PicCap Up. */}
        <Animated.View entering={enter(1)}>
          <Pressable
            onPress={() => router.push('/profile/up')}
            style={({ pressed }) => [styles.upCard, pressed && { transform: [{ scale: 0.98 }] }]}>
            <LinearGradient
              colors={me.up ? UP_GOLD : ['#FF5C7A', '#A66BFF']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={StyleSheet.absoluteFill}
            />
            <Text style={[styles.upSpark, me.up && { color: '#3B2600' }]}>✦</Text>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[styles.upTitle, me.up && { color: '#3B2600' }]}>
                {me.up ? 'PicCap Up đang hoạt động' : 'Nâng cấp PicCap Up'}
              </Text>
              <Text style={[styles.upText, me.up && { color: '#5A3D00' }]}>
                {me.up
                  ? `Huy hiệu, viền vàng, nhóm 200 người · đến ${upUntil}`
                  : me.trialAvailable
                    ? 'Dùng thử miễn phí 7 ngày · huy hiệu, viền vàng và nhiều hơn'
                    : 'Huy hiệu Up, viền vàng cho ảnh, nhóm tới 200 người'}
              </Text>
            </View>
            <Icon name="chevronRight" size={16} color={me.up ? '#3B2600' : '#fff'} />
          </Pressable>
        </Animated.View>

        {/* Invite friends: link, QR code, and sharing to other apps. */}
        <Animated.View entering={enter(2)}>
          <InviteSection />
        </Animated.View>

        <Animated.View entering={enter(2)}>
          <SettingsSection title="Tài khoản">
            <SettingsRow
              icon="person"
              title="Tên hiển thị"
              value={me.displayName}
              onPress={() => setEditingName(true)}
            />
            <SettingsRow icon="mail" tint="#6B7BFF" title="Email" detail={me.email} last />
          </SettingsSection>
        </Animated.View>

        <Animated.View entering={enter(3)}>
          <SettingsSection
            title="Bảo mật"
            footer="Bật xác thực 2 lớp để tài khoản an toàn ngay cả khi lộ mật khẩu.">
            <SettingsRow
              icon="lock"
              tint="#43E5A0"
              title={me.hasPassword === false ? 'Đặt mật khẩu' : 'Đổi mật khẩu'}
              detail={
                me.hasPassword === false
                  ? 'Để đăng nhập bằng email ngoài Google / Facebook'
                  : 'Các thiết bị khác sẽ bị đăng xuất'
              }
              onPress={() => router.push('/profile/password')}
            />
            <SettingsRow
              icon="shield"
              tint="#43E5A0"
              title="Xác thực 2 lớp"
              value={
                <Text style={[styles.pill, me.twoFactor ? styles.pillOn : styles.pillOff]}>
                  {me.twoFactor ? 'Đang bật' : 'Đang tắt'}
                </Text>
              }
              onPress={() => router.push('/profile/security')}
            />
            <SettingsRow
              icon="logout"
              tint="#FFB347"
              title="Đăng xuất khỏi thiết bị khác"
              detail="Giữ đăng nhập trên thiết bị này"
              busy={signingOut}
              onPress={signOutOthers}
              last
            />
          </SettingsSection>
        </Animated.View>

        <Animated.View entering={enter(4)}>
          <SettingsSection title="Trải nghiệm">
            <SettingsRow
              icon="sparkles"
              tint={Theme.accent}
              title="Giao diện"
              detail={`${BACKGROUNDS.find((b) => b.id === Theme.background)?.name} · ${PATTERNS.find((p) => p.id === Theme.pattern)?.name} · ${ACCENTS.find((a) => a.id === Theme.accent)?.name}`}
              value={
                <View style={styles.themeDots}>
                  <View style={[styles.themeDot, { backgroundColor: Theme.background }]} />
                  <View
                    style={[styles.themeDot, { backgroundColor: Theme.accent, marginLeft: -6 }]}
                  />
                </View>
              }
              onPress={() => router.push('/profile/appearance')}
              last
            />
          </SettingsSection>
        </Animated.View>

        <Animated.View entering={enter(5)}>
          <SettingsSection title="Ứng dụng">
            <SettingsRow icon="grid" tint="#A66BFF" title="Phiên bản" value="1.0.0" />
            <SettingsRow icon="history" tint="#A66BFF" title="Máy chủ" detail={API_URL} last />
          </SettingsSection>
        </Animated.View>

        <Animated.View entering={enter(6)} style={{ gap: Spacing.three }}>
          <Button title="Đăng xuất" icon="logout" variant="secondary" onPress={signOut} />
          <SettingsSection>
            <SettingsRow
              icon="trash"
              title="Xoá tài khoản"
              detail="Xoá vĩnh viễn ảnh, tin nhắn và bạn bè của bạn"
              danger
              onPress={() => setDeleting(true)}
              last
            />
          </SettingsSection>
        </Animated.View>
      </ScrollView>

      <DeleteAccountSheet visible={deleting} onClose={() => setDeleting(false)} />
    </SafeAreaView>
  );
}

/** Asks for the password (and the 2-step code) before deleting everything. */
function DeleteAccountSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const me = useMe();
  const { signOut } = useAuth();
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ready =
    (me.hasPassword === false || password.length > 0) && (!me.twoFactor || code.length >= 6);

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      await api.deleteAccount({
        password: me.hasPassword === false ? undefined : password,
        code: me.twoFactor ? code : undefined,
      });
      await signOut();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      {/* The sheet rises with the keyboard, so what you type stays in sight. */}
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <SafeAreaView edges={['bottom']} style={styles.sheet}>
          <View style={styles.sheetHeader}>
            <AppText variant="heading">Xoá tài khoản?</AppText>
            <IconButton name="close" size={18} onPress={onClose} />
          </View>
          <AppText variant="muted" style={{ lineHeight: 20 }}>
            Toàn bộ khoảnh khắc, tin nhắn, bạn bè và nhóm bạn tạo sẽ bị xoá vĩnh viễn, không khôi
            phục được.
          </AppText>
          {me.hasPassword !== false && (
            <AuthField
              label="Mật khẩu"
              icon="lock"
              secure
              value={password}
              onChangeText={setPassword}
            />
          )}
          {me.twoFactor && (
            <AuthField
              label="Mã xác thực 2 lớp"
              icon="shield"
              value={code}
              onChangeText={(v) => setCode(v.trim())}
              keyboardType="number-pad"
            />
          )}
          {error && <AppText style={{ color: Colors.danger }}>{error}</AppText>}
          <Button
            title="Xoá vĩnh viễn"
            variant="danger"
            icon="trash"
            loading={busy}
            disabled={!ready}
            onPress={remove}
          />
        </SafeAreaView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = themedStyles(() => ({
  safe: { ...screenColumn, backgroundColor: Colors.screen },
  content: { padding: Spacing.three, gap: Spacing.four, paddingBottom: Spacing.six },
  hero: {
    alignItems: 'center',
    gap: Spacing.one,
    paddingTop: Spacing.four,
    borderRadius: Radius.lg,
    overflow: 'hidden',
    backgroundColor: Colors.surface,
  },
  avatarWrap: { marginBottom: Spacing.two },
  avatarRing: { padding: 3, borderRadius: 60, borderWidth: 2, borderColor: Colors.accent },
  editBadge: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: Colors.accent,
    borderWidth: 3,
    borderColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, maxWidth: '86%' },
  name: { color: Colors.text, fontSize: 22, fontWeight: '800', flexShrink: 1 },
  nameEdit: {
    width: '70%',
    borderBottomWidth: 2,
    borderBottomColor: Colors.accent,
  },
  nameInput: {
    color: Colors.text,
    fontSize: 22,
    fontWeight: '800',
    textAlign: 'center',
    paddingVertical: 2,
  },
  stats: {
    flexDirection: 'row',
    alignSelf: 'stretch',
    marginTop: Spacing.three,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.1)',
  },
  stat: { flex: 1, alignItems: 'center', paddingVertical: Spacing.three, gap: 2 },
  statDivider: {
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderLeftColor: 'rgba(255,255,255,0.1)',
  },
  statValue: { color: Colors.text, fontSize: 20, fontWeight: '800' },
  statLabel: { color: Colors.textSecondary, fontSize: 12, fontWeight: '600' },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    padding: Spacing.three,
    borderRadius: Radius.md,
    backgroundColor: Colors.surfaceRaised,
  },
  upCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.three + 2,
    borderRadius: Radius.lg,
    overflow: 'hidden',
  },
  upSpark: { color: '#fff', fontSize: 28 },
  upTitle: { color: '#fff', fontSize: 17, fontWeight: '800' },
  upText: { color: 'rgba(255,255,255,0.88)', fontSize: 13, lineHeight: 18 },
  themeDots: { flexDirection: 'row' },
  themeDot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: Colors.surface,
  },
  pill: {
    fontSize: 12,
    fontWeight: '700',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    overflow: 'hidden',
  },
  pillOn: { color: '#43E5A0', backgroundColor: 'rgba(67,229,160,0.14)' },
  pillOff: { color: Colors.textSecondary, backgroundColor: Colors.surfaceRaised },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)' },
  sheet: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: Radius.lg,
    borderTopRightRadius: Radius.lg,
    padding: Spacing.four,
    gap: Spacing.three,
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
  },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
}));
