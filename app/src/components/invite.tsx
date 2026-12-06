import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Clipboard from 'expo-clipboard';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Colors, Radius, Spacing } from '@/constants/theme';
import { api } from '@/lib/api';
import { useMe } from '@/lib/auth';
import { themedStyles } from '@/lib/themed-styles';
import { Icon, type IconName } from './icon';
import { AppText, Avatar, Button, IconButton } from './ui';

const LOGO = require('@/../assets/images/splash-icon.png');

/**
 * The username in an invite link: the web app's (`…/add/<name>`), the older API page
 * (`…/u/<name>`) or the app's own link (`piccap://add/<name>`).
 */
export function usernameFromInvite(data: string): string | null {
  const m =
    data.match(/^https?:\/\/[^/]+\/(?:add|u)\/([^/?#\s]+)/i) ??
    data.match(/^piccap:\/\/add\/([^/?#\s]+)/i);
  return m ? decodeURIComponent(m[1]) : null;
}

/** Opens the first of these addresses that works; `false` when none did. */
async function openFirst(urls: string[]) {
  for (const url of urls) {
    try {
      await Linking.openURL(url);
      return true;
    } catch {}
  }
  return false;
}

type Target = {
  name: string;
  /** A brand colour, or two for a gradient. */
  colors: readonly [string, string, ...string[]];
  icon?: IconName;
  glyph?: string;
  /** Returns a message to show, or nothing. */
  open: (url: string, text: string) => Promise<string | void>;
};

const enc = encodeURIComponent;

/**
 * Where an invite can go. Apps that take a link in their address open on a ready post;
 * Instagram and Zalo don't, so the link is copied first and the app opened to paste it.
 */
const TARGETS: Target[] = [
  {
    name: 'Facebook',
    colors: ['#1877F2', '#1877F2'],
    glyph: 'f',
    open: async (url) => {
      await openFirst([`https://www.facebook.com/sharer/sharer.php?u=${enc(url)}`]);
    },
  },
  {
    name: 'Messenger',
    colors: ['#00B2FF', '#A033FF'],
    icon: 'chat',
    open: async (url, text) => {
      if (!(await openFirst([`fb-messenger://share/?link=${enc(url)}`])))
        await Share.share({ message: `${text} ${url}` });
    },
  },
  {
    name: 'Instagram',
    colors: ['#FEDA75', '#FA7E1E', '#D62976', '#962FBF'],
    icon: 'camera',
    open: async (url) => {
      await Clipboard.setStringAsync(url);
      await openFirst(['instagram://direct-inbox', 'instagram://app', 'https://instagram.com']);
      return 'Đã sao chép liên kết, dán vào tin nhắn hoặc bio Instagram';
    },
  },
  {
    name: 'Zalo',
    colors: ['#0068FF', '#0068FF'],
    glyph: 'Zalo',
    open: async (url) => {
      await Clipboard.setStringAsync(url);
      await openFirst(['zalo://', 'https://zalo.me']);
      return 'Đã sao chép liên kết, dán vào cuộc trò chuyện Zalo';
    },
  },
  {
    name: 'Telegram',
    colors: ['#29A9EB', '#29A9EB'],
    icon: 'send',
    open: async (url, text) => {
      await openFirst([`https://t.me/share/url?url=${enc(url)}&text=${enc(text)}`]);
    },
  },
  {
    name: 'WhatsApp',
    colors: ['#25D366', '#25D366'],
    icon: 'chat',
    open: async (url, text) => {
      await openFirst([`https://wa.me/?text=${enc(`${text} ${url}`)}`]);
    },
  },
  {
    name: 'X',
    colors: ['#000000', '#000000'],
    glyph: '𝕏',
    open: async (url, text) => {
      await openFirst([`https://x.com/intent/post?text=${enc(text)}&url=${enc(url)}`]);
    },
  },
  {
    name: 'Tin nhắn',
    colors: ['#34C759', '#34C759'],
    icon: 'chat',
    open: async (url, text) => {
      const sep = Platform.OS === 'ios' ? '&' : '?';
      await openFirst([`sms:${sep}body=${enc(`${text} ${url}`)}`]);
    },
  },
];

/**
 * On the profile: invite friends. Send the link, show a QR code (and scan a friend's),
 * copy it, or share it straight to Facebook, Messenger, Instagram, Zalo and others.
 */
export function InviteSection() {
  const me = useMe();
  const [url, setUrl] = useState<string | null>(null);
  const [qrOpen, setQrOpen] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const text = `Kết bạn với mình (@${me.username}) trên PicCap để cùng chia sẻ khoảnh khắc nhé!`;

  useEffect(() => {
    api
      .myInvite()
      .then((r) => setUrl(r.url))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 3000);
    return () => clearTimeout(t);
  }, [notice]);

  const run = async (go: (url: string) => Promise<string | void>) => {
    if (!url) return setNotice('Đang tạo liên kết, thử lại sau giây lát');
    try {
      const said = await go(url);
      if (said) setNotice(said);
    } catch (e) {
      setNotice((e as Error).message);
    }
  };

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <AppText variant="heading">Mời bạn bè</AppText>
        <AppText variant="muted" style={{ fontSize: 13 }}>
          Gửi liên kết hoặc mã QR, bạn bè mở ra là kết bạn ngay
        </AppText>
      </View>

      <View style={styles.actions}>
        <Action
          icon="link"
          label="Gửi liên kết"
          primary
          onPress={() =>
            run((u) => Share.share({ message: `${text} ${u}`, url: u }).then(() => {}))
          }
        />
        <Action icon="qr" label="Mã QR" onPress={() => setQrOpen(true)} />
        <Action icon="scan" label="Quét mã" onPress={() => setScanning(true)} />
        <Action
          icon="copy"
          label="Sao chép"
          onPress={() =>
            run(async (u) => {
              await Clipboard.setStringAsync(u);
              return 'Đã sao chép liên kết mời';
            })
          }
        />
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.apps}>
        {TARGETS.map((t) => (
          <Pressable
            key={t.name}
            style={({ pressed }) => [styles.app, pressed && { opacity: 0.7 }]}
            onPress={() => run((u) => t.open(u, text))}
            accessibilityLabel={`Chia sẻ qua ${t.name}`}>
            <LinearGradient
              colors={t.colors}
              start={{ x: 0, y: 1 }}
              end={{ x: 1, y: 0 }}
              style={styles.appIcon}>
              {t.icon ? (
                <Icon name={t.icon} size={22} color="#fff" />
              ) : (
                <Text style={[styles.glyph, t.glyph!.length > 2 && { fontSize: 13 }]}>
                  {t.glyph}
                </Text>
              )}
            </LinearGradient>
            <AppText variant="caption" numberOfLines={1} style={styles.appName}>
              {t.name}
            </AppText>
          </Pressable>
        ))}
        <Pressable
          style={({ pressed }) => [styles.app, pressed && { opacity: 0.7 }]}
          onPress={() =>
            run((u) => Share.share({ message: `${text} ${u}`, url: u }).then(() => {}))
          }
          accessibilityLabel="Chia sẻ qua ứng dụng khác">
          <View style={[styles.appIcon, { backgroundColor: Colors.surfaceRaised }]}>
            <Icon name="more" size={22} color={Colors.text} />
          </View>
          <AppText variant="caption" style={styles.appName}>
            Khác
          </AppText>
        </Pressable>
      </ScrollView>

      {notice && (
        <AppText variant="muted" style={styles.notice}>
          {notice}
        </AppText>
      )}

      <QrSheet
        visible={qrOpen}
        url={url}
        onClose={() => setQrOpen(false)}
        onShare={() => run((u) => Share.share({ message: `${text} ${u}`, url: u }).then(() => {}))}
        onScan={() => {
          setQrOpen(false);
          setScanning(true);
        }}
      />
      <ScanSheet visible={scanning} onClose={() => setScanning(false)} />
    </View>
  );
}

function Action({
  icon,
  label,
  primary,
  onPress,
}: {
  icon: IconName;
  label: string;
  primary?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.action,
        primary && styles.actionPrimary,
        pressed && { opacity: 0.75 },
      ]}>
      <Icon name={icon} size={20} color={primary ? Colors.onAccent : Colors.text} />
      <Text style={[styles.actionLabel, primary && { color: Colors.onAccent }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

/** My QR code: a friend scans it (with PicCap or the phone's camera) to add me. */
function QrSheet({
  visible,
  url,
  onClose,
  onShare,
  onScan,
}: {
  visible: boolean;
  url: string | null;
  onClose: () => void;
  onShare: () => void;
  onScan: () => void;
}) {
  const me = useMe();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.qrCard} onPress={() => {}}>
          <IconButton name="close" size={18} onPress={onClose} style={styles.qrClose} />
          <Avatar user={me} size={64} ring />
          <AppText variant="heading" style={{ marginTop: Spacing.two }}>
            {me.displayName}
          </AppText>
          <AppText variant="muted">@{me.username}</AppText>
          <View style={styles.qr}>
            {url ? (
              <QRCode
                value={url}
                size={208}
                color="#0B0B0F"
                backgroundColor="#FFFFFF"
                logo={LOGO}
                logoSize={46}
                logoBorderRadius={11}
                logoBackgroundColor="#FFFFFF"
                ecl="H"
              />
            ) : (
              <View style={{ width: 208, height: 208, justifyContent: 'center' }}>
                <ActivityIndicator color="#0B0B0F" />
              </View>
            )}
          </View>
          <AppText variant="muted" style={{ textAlign: 'center', fontSize: 13 }}>
            Bạn bè quét mã này bằng PicCap hoặc camera điện thoại để kết bạn với bạn
          </AppText>
          <View style={styles.qrButtons}>
            <Button title="Chia sẻ" icon="share" onPress={onShare} style={{ flex: 1 }} />
            <Button
              title="Quét mã"
              icon="scan"
              variant="secondary"
              onPress={onScan}
              style={{ flex: 1 }}
            />
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

/** Scan a friend's PicCap QR code: opens "add friend" for them. */
function ScanSheet({ visible, onClose: close }: { visible: boolean; onClose: () => void }) {
  const [permission, requestPermission] = useCameraPermissions();
  const [error, setError] = useState<string | null>(null);
  const handled = useRef(false);
  const onClose = () => {
    setError(null);
    close();
  };

  useEffect(() => {
    if (!visible) return;
    handled.current = false;
    if (permission && !permission.granted && permission.canAskAgain) void requestPermission();
  }, [visible, permission, requestPermission]);

  const onScanned = ({ data }: { data: string }) => {
    if (handled.current) return;
    const username = usernameFromInvite(data);
    if (!username) return setError('Đây không phải mã QR kết bạn PicCap');
    handled.current = true;
    onClose();
    router.push({ pathname: '/add/[username]', params: { username } });
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.scanRoot}>
        {permission?.granted ? (
          <CameraView
            style={StyleSheet.absoluteFill}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
            onBarcodeScanned={visible ? onScanned : undefined}
          />
        ) : (
          <View style={styles.scanAsk}>
            <AppText style={{ textAlign: 'center' }}>PicCap cần camera để quét mã QR.</AppText>
            <Button
              title={permission?.canAskAgain === false ? 'Mở Cài đặt' : 'Cho phép camera'}
              onPress={() =>
                permission?.canAskAgain === false ? Linking.openSettings() : requestPermission()
              }
            />
          </View>
        )}
        {permission?.granted && (
          <ScanMask hint={error ?? 'Đưa mã QR PicCap của bạn bè vào khung'} />
        )}
        {/* Close sits low, within the thumb's reach. */}
        <SafeAreaView edges={['bottom']} style={styles.scanBottom} pointerEvents="box-none">
          <Pressable
            onPress={onClose}
            style={({ pressed }) => [styles.scanClose, pressed && { opacity: 0.7 }]}
            accessibilityLabel="Tắt quét mã">
            <Icon name="close" size={26} color="#fff" />
          </Pressable>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const HOLE = 250;
const HOLE_R = 28;
const CORNER = 34;

/**
 * The scanner's look: the camera dimmed all around, a clear rounded window in the middle
 * with bright corners, and a line sweeping down it while it looks for a code.
 */
function ScanMask({ hint }: { hint: string }) {
  const { width, height } = useWindowDimensions();
  const x = (width - HOLE) / 2;
  const y = (height - HOLE) / 2 - 30;
  const r = HOLE_R;
  // The whole screen, minus a rounded square (even-odd: the inner shape is a hole).
  const mask =
    `M0 0H${width}V${height}H0Z ` +
    `M${x + r} ${y}H${x + HOLE - r}A${r} ${r} 0 0 1 ${x + HOLE} ${y + r}` +
    `V${y + HOLE - r}A${r} ${r} 0 0 1 ${x + HOLE - r} ${y + HOLE}` +
    `H${x + r}A${r} ${r} 0 0 1 ${x} ${y + HOLE - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`;
  // Four bright corners hugging the window's rounded edges.
  const c = CORNER;
  const corners = [
    `M${x} ${y + c}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}H${x + c}`,
    `M${x + HOLE - c} ${y}H${x + HOLE - r}A${r} ${r} 0 0 1 ${x + HOLE} ${y + r}V${y + c}`,
    `M${x + HOLE} ${y + HOLE - c}V${y + HOLE - r}A${r} ${r} 0 0 1 ${x + HOLE - r} ${y + HOLE}H${x + HOLE - c}`,
    `M${x + c} ${y + HOLE}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + HOLE - r}V${y + HOLE - c}`,
  ].join(' ');

  const sweep = useSharedValue(0);
  useEffect(() => {
    sweep.set(
      withRepeat(withTiming(1, { duration: 1800, easing: Easing.inOut(Easing.quad) }), -1, true),
    );
  }, [sweep]);
  const line = useAnimatedStyle(() => ({
    transform: [{ translateY: 16 + sweep.get() * (HOLE - 32) }],
  }));

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
        <Path d={mask} fill="rgba(0,0,0,0.62)" fillRule="evenodd" />
        <Path d={corners} stroke="#FFFFFF" strokeWidth={5} strokeLinecap="round" fill="none" />
      </Svg>
      <View
        style={{
          position: 'absolute',
          left: x,
          top: y,
          width: HOLE,
          height: HOLE,
          overflow: 'hidden',
          borderRadius: r,
        }}>
        <Animated.View style={[styles.scanLine, line]}>
          <LinearGradient
            colors={['transparent', Colors.accent, 'transparent']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>
      </View>
      {/* The title just above the window, where the eye already is. */}
      <AppText
        variant="heading"
        style={[styles.scanTitle, { position: 'absolute', top: y - 56, alignSelf: 'center' }]}>
        Quét mã kết bạn
      </AppText>
      <AppText
        style={[
          styles.scanHint,
          { position: 'absolute', top: y + HOLE + 28, alignSelf: 'center' },
        ]}>
        {hint}
      </AppText>
    </View>
  );
}

const styles = themedStyles(() => ({
  card: {
    padding: Spacing.three,
    gap: Spacing.three,
    borderRadius: Radius.lg,
    backgroundColor: Colors.surface,
  },
  head: { gap: 2 },
  actions: { flexDirection: 'row', gap: Spacing.two },
  action: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
    paddingVertical: Spacing.three,
    borderRadius: Radius.md,
    backgroundColor: Colors.surfaceRaised,
  },
  actionPrimary: { backgroundColor: Colors.accent },
  actionLabel: { color: Colors.text, fontSize: 12, fontWeight: '700' },
  apps: { gap: Spacing.three, paddingRight: Spacing.two },
  app: { alignItems: 'center', gap: 6, width: 60 },
  appIcon: {
    width: 50,
    height: 50,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  glyph: { color: '#fff', fontSize: 24, fontWeight: '800' },
  appName: { fontSize: 11, maxWidth: 60 },
  notice: { fontSize: 13, textAlign: 'center' },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.four,
  },
  qrCard: {
    width: '100%',
    maxWidth: 360,
    alignItems: 'center',
    gap: Spacing.one,
    padding: Spacing.four,
    borderRadius: Radius.lg,
    backgroundColor: Colors.surface,
  },
  qrClose: { position: 'absolute', top: Spacing.two, right: Spacing.two },
  qr: {
    padding: 14,
    borderRadius: Radius.md,
    backgroundColor: '#FFFFFF',
    marginVertical: Spacing.three,
  },
  qrButtons: {
    flexDirection: 'row',
    gap: Spacing.two,
    alignSelf: 'stretch',
    marginTop: Spacing.three,
  },
  scanRoot: { flex: 1, backgroundColor: '#000' },
  scanAsk: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
    padding: Spacing.four,
  },
  scanTitle: { color: '#fff', fontSize: 22 },
  scanBottom: { position: 'absolute', right: 0, bottom: 0, left: 0, alignItems: 'center' },
  scanClose: {
    width: 64,
    height: 64,
    borderRadius: 32,
    marginBottom: Spacing.five,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.35)',
  },
  scanLine: {
    height: 3,
    marginHorizontal: 18,
    borderRadius: 2,
    shadowColor: Colors.accent,
    shadowOpacity: 0.9,
    shadowRadius: 8,
  },
  scanHint: {
    color: '#fff',
    textAlign: 'center',
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.two,
    borderRadius: 999,
    backgroundColor: 'rgba(0,0,0,0.55)',
    overflow: 'hidden',
  },
}));
