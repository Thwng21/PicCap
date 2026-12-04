import { useCameraPermissions, useMicrophonePermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import * as Location from 'expo-location';
import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  Switch,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
} from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components/icon';
import { keywordKey, MAX_PICKED, MeetKeywords } from '@/components/meet-keywords';
import { framePageUrl, PageFrame } from '@/components/page-frame';
import { AppText, Button, IconButton } from '@/components/ui';
import { Colors, Radius, Spacing } from '@/constants/theme';
import { api, getAuthToken, type MeetConfig } from '@/lib/api';
import { goBack } from '@/lib/navigation';
import { themedStyles } from '@/lib/themed-styles';

type Mode = 'strangers' | 'friends';

/** How far to look for strangers (null: anywhere). */
const RANGES: { km: number | null; label: string; hint: string }[] = [
  { km: 5, label: 'Rất gần', hint: '5 km' },
  { km: 25, label: 'Quanh đây', hint: '25 km' },
  { km: 100, label: 'Trong vùng', hint: '100 km' },
  { km: null, label: 'Khắp nơi', hint: 'Mọi nơi' },
];

/** Where the phone is, rounded to ~100 m (never more precise than that leaves the phone). */
async function roughPosition(ask: boolean) {
  const perm = ask
    ? await Location.requestForegroundPermissionsAsync()
    : await Location.getForegroundPermissionsAsync();
  if (!perm.granted) return null;
  const pos =
    (await Location.getLastKnownPositionAsync({ maxAge: 5 * 60_000, requiredAccuracy: 1000 })) ??
    (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
  const round = (n: number) => Math.round(n * 1000) / 1000;
  return { lat: round(pos.coords.latitude), lng: round(pos.coords.longitude) };
}

/**
 * "Gặp gỡ": random video chats, swiping from one person to the next. Two modes:
 * strangers (anywhere, or within a chosen distance) and friends. If two strangers like
 * each other, they become PicCap friends. The chat runs in a page from the PicCap server
 * (WebRTC, which Expo Go has no native module for); this screen picks the mode first.
 */
export default function MeetScreen() {
  const [mode, setMode] = useState<Mode>('strangers');
  const [range, setRange] = useState<number | null>(25);
  const [config, setConfig] = useState<MeetConfig | null>(null);
  /** Keywords in use: key -> as written. */
  const [picked, setPicked] = useState<Map<string, string>>(() => new Map());
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [session, setSession] = useState<string | null>(null);
  const scroll = useRef<ScrollViewInstance>(null);
  /** The start button is in sight: the jump-down arrow goes away. */
  const [atEnd, setAtEnd] = useState(false);
  const viewH = useRef(0);
  const contentH = useRef(0);
  function onScroll(e: NativeSyntheticEvent<NativeScrollEvent>) {
    const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
    const end = contentOffset.y + layoutMeasurement.height >= contentSize.height - 80;
    if (end !== atEnd) setAtEnd(end);
  }
  const [camera, askCamera] = useCameraPermissions();
  const [mic, askMic] = useMicrophonePermissions();

  useEffect(() => {
    if (session) return;
    api
      .meetConfig()
      .then((c) => setConfig({ ...c, pageUrl: framePageUrl(c.pageUrl) }))
      .catch((e) => setError((e as Error).message));
  }, [session]);

  async function start() {
    setError(null);
    if (!config) return;
    // No camera or microphone needed to start: until they are turned on (in the page),
    // the other person sees this one's avatar and profile.
    setStarting(true);
    try {
      const params = new URLSearchParams({ token: getAuthToken() ?? '', mode });
      if (mode === 'strangers') {
        // A circle needs the location; "Khắp nơi" uses it only if already allowed.
        const spot = await roughPosition(range !== null).catch(() => null);
        if (range !== null && !spot) {
          setError('Cần quyền vị trí để gặp người xung quanh. Hoặc chọn "Khắp nơi".');
          return;
        }
        if (range !== null) params.set('radius', String(range));
        for (const label of picked.values()) params.append('kw', label);
        if (spot) {
          params.set('lat', String(spot.lat));
          params.set('lng', String(spot.lng));
        }
      }
      setSession(`${config.pageUrl}#${params.toString()}`);
    } finally {
      setStarting(false);
    }
  }

  function toggle(label: string) {
    setError(null);
    setPicked((old) => {
      const next = new Map(old);
      const key = keywordKey(label);
      if (next.has(key)) next.delete(key);
      else if (next.size >= MAX_PICKED) {
        setError(`Chọn tối đa ${MAX_PICKED} từ khóa`);
        return old;
      } else next.set(key, label);
      return next;
    });
  }

  async function saveMine(list: string[]) {
    const { mine } = await api.setMeetKeywords(list);
    setConfig((c) => (c ? { ...c, mine } : c));
    return mine;
  }

  async function createKeyword(label: string) {
    if (!config) return;
    const mine = await saveMine([...config.mine, label]);
    // Use it right away.
    const made = mine.find((k) => keywordKey(k) === keywordKey(label));
    if (made && !picked.has(keywordKey(made))) toggle(made);
  }

  function setShowPhotos(showPhotos: boolean) {
    setConfig((c) => (c ? { ...c, showPhotos } : c));
    api.setMeetSettings({ showPhotos }).catch((e) => {
      setConfig((c) => (c ? { ...c, showPhotos: !showPhotos } : c));
      setError((e as Error).message);
    });
  }

  function removeKeyword(label: string) {
    if (!config) return;
    const key = keywordKey(label);
    saveMine(config.mine.filter((k) => keywordKey(k) !== key)).catch((e) =>
      setError((e as Error).message),
    );
    setPicked((old) => {
      const next = new Map(old);
      next.delete(key);
      return next;
    });
  }

  /** The page couldn't turn the camera or microphone on: ask here, or point to Settings. */
  async function askForMedia(kind: 'video' | 'audio') {
    if (Platform.OS === 'web') return;
    const [state, ask] = kind === 'video' ? [camera, askCamera] : [mic, askMic];
    if (state?.granted) return;
    if (!state || state.canAskAgain) {
      const r = await ask();
      if (r.granted) Alert.alert('Đã cấp quyền', 'Bấm lại nút để bật nhé.');
      return;
    }
    Alert.alert(
      kind === 'video' ? 'Cần quyền camera' : 'Cần quyền micro',
      'Bật quyền cho PicCap trong Cài đặt để trò chuyện.',
      [
        { text: 'Để sau', style: 'cancel' },
        { text: 'Mở Cài đặt', onPress: () => Linking.openSettings() },
      ],
    );
  }

  function onMessage(data: string) {
    try {
      const msg = JSON.parse(data) as { type: string; reason?: string; kind?: string };
      if (msg.type === 'ended') {
        setSession(null);
        if (msg.reason) setError(msg.reason);
      } else if (msg.type === 'mediaDenied') {
        void askForMedia(msg.kind === 'audio' ? 'audio' : 'video');
      } else if (msg.type === 'haptic' && Platform.OS !== 'web') {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      }
    } catch {}
  }

  if (session) {
    return (
      <View style={styles.live}>
        <PageFrame
          uri={session}
          onMessage={onMessage}
          onError={(message) => {
            setSession(null);
            setError(message);
          }}
        />
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <IconButton name="back" onPress={() => goBack('/')} />
        <AppText variant="heading">Gặp gỡ</AppText>
        <View style={{ width: 38 }} />
      </View>

      <ScrollView
        ref={scroll}
        onScroll={onScroll}
        scrollEventThrottle={100}
        onContentSizeChange={(_, h) => {
          contentH.current = h;
          // Everything fits on screen: nothing to jump to.
          if (h > 0 && viewH.current > 0 && h <= viewH.current + 80) setAtEnd(true);
        }}
        onLayout={(e) => {
          viewH.current = e.nativeEvent.layout.height;
          if (contentH.current > 0 && contentH.current <= viewH.current + 80) setAtEnd(true);
        }}
        contentContainerStyle={styles.body}
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive">
        <LinearGradient colors={['#FF4D7A', '#FF9A5C']} style={styles.hero}>
          <Icon name="meet" size={44} color="#fff" />
          <AppText style={styles.heroTitle}>Lướt và gặp người mới</AppText>
          <AppText style={styles.heroText}>
            Lướt gặp người mới, không cần bật camera. Muốn nói chuyện thì bật camera hoặc micro. Cả
            hai cùng bấm kết bạn là thành bạn PicCap.
          </AppText>
          {!!config && config.online > 0 && (
            <View style={styles.online}>
              <View style={styles.dot} />
              <AppText style={styles.onlineText}>{config.online} người đang lướt</AppText>
            </View>
          )}
        </LinearGradient>

        <AppText variant="caption" style={styles.label}>
          Chế độ
        </AppText>
        <View style={styles.modes}>
          <ModeCard
            icon="meet"
            title="Người lạ"
            text="Theo vị trí, từ khóa"
            active={mode === 'strangers'}
            onPress={() => setMode('strangers')}
          />
          <ModeCard
            icon="group"
            title="Bạn bè"
            text="Lướt bạn đang online"
            active={mode === 'friends'}
            onPress={() => setMode('friends')}
          />
        </View>

        {mode === 'strangers' && (
          <>
            <AppText variant="caption" style={styles.label}>
              Phạm vi
            </AppText>
            <View style={styles.ranges}>
              {RANGES.map((r) => {
                const active = range === r.km;
                return (
                  <Pressable
                    key={r.label}
                    onPress={() => setRange(r.km)}
                    style={[styles.range, active && styles.rangeActive]}>
                    <Icon
                      name={r.km === null ? 'globe' : 'nearby'}
                      size={16}
                      color={active ? Colors.accent : Colors.textSecondary}
                    />
                    <AppText style={[styles.rangeTitle, active && { color: Colors.accent }]}>
                      {r.label}
                    </AppText>
                    <AppText variant="muted" style={styles.rangeHint}>
                      {r.hint}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
            <AppText variant="muted" style={styles.note}>
              Người khác chỉ thấy khoảng cách ước chừng, không bao giờ thấy vị trí của bạn.
            </AppText>

            {!!config && (
              <>
                <AppText variant="caption" style={styles.label}>
                  Từ khóa
                </AppText>
                <MeetKeywords
                  presets={config.presets}
                  mine={config.mine}
                  maxOwn={config.maxOwn}
                  trending={config.trending}
                  picked={new Set(picked.keys())}
                  onToggle={toggle}
                  onCreate={createKeyword}
                  onRemove={removeKeyword}
                />
              </>
            )}
          </>
        )}

        {!!config && (
          <View style={styles.toggle}>
            <View style={{ flex: 1, gap: 2 }}>
              <AppText style={{ fontWeight: '700' }}>Cho người gặp xem 3 ảnh mới nhất</AppText>
              <AppText variant="muted" style={{ fontSize: 12 }}>
                Người lạ bấm vào thông tin của bạn sẽ thấy 3 ảnh gần nhất bạn gửi cho tất cả bạn bè.
                Bạn bè thì luôn xem được.
              </AppText>
            </View>
            <Switch
              value={config.showPhotos}
              onValueChange={setShowPhotos}
              trackColor={{ true: Colors.accent }}
              accessibilityLabel="Cho người gặp xem 3 ảnh mới nhất"
            />
          </View>
        )}

        {!!error && (
          <AppText style={styles.error} accessibilityRole="alert">
            {error}
          </AppText>
        )}
        <Button
          title={
            mode === 'friends'
              ? 'Bắt đầu lướt bạn bè'
              : picked.size
                ? `Gặp người cùng #${[...picked.values()][0]}${picked.size > 1 ? ` +${picked.size - 1}` : ''}`
                : 'Bắt đầu gặp gỡ'
          }
          icon="videoCall"
          loading={starting || (!config && !error)}
          onPress={start}
        />
      </ScrollView>
      {!atEnd && !!config && (
        <JumpDown
          onPress={() => {
            scroll.current?.scrollToEnd({ animated: true });
            setAtEnd(true);
          }}
        />
      )}
    </SafeAreaView>
  );
}

/** A bouncing arrow at the bottom: one tap goes down to the start button. */
function JumpDown({ onPress }: { onPress: () => void }) {
  const y = useSharedValue(0);
  useEffect(() => {
    y.set(
      withRepeat(
        withSequence(
          withTiming(6, { duration: 450, easing: Easing.out(Easing.quad) }),
          withTiming(0, { duration: 450, easing: Easing.in(Easing.quad) }),
        ),
        -1,
      ),
    );
  }, [y]);
  const bounce = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }] }));
  return (
    <Animated.View
      entering={FadeIn.duration(250)}
      exiting={FadeOut.duration(200)}
      style={styles.jumpWrap}
      pointerEvents="box-none">
      <Animated.View style={bounce}>
        <Pressable
          onPress={onPress}
          accessibilityLabel="Xuống nút bắt đầu"
          hitSlop={10}
          style={({ pressed }) => [styles.jump, pressed && { transform: [{ scale: 0.92 }] }]}>
          <Icon name="down" size={26} color={Colors.onAccent} />
        </Pressable>
      </Animated.View>
    </Animated.View>
  );
}

function ModeCard({
  icon,
  title,
  text,
  active,
  onPress,
}: {
  icon: IconName;
  title: string;
  text: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected: active }}
      style={[styles.mode, active && styles.modeActive]}>
      <Icon name={icon} size={26} color={active ? Colors.accent : Colors.text} />
      <AppText style={styles.modeTitle}>{title}</AppText>
      <AppText variant="muted" style={{ fontSize: 13 }}>
        {text}
      </AppText>
    </Pressable>
  );
}

const styles = themedStyles(() => ({
  live: { flex: 1, backgroundColor: '#0B0B0F' },
  jumpWrap: { position: 'absolute', left: 0, right: 0, bottom: Spacing.five, alignItems: 'center' },
  jump: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.accent,
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  safe: { flex: 1, backgroundColor: Colors.screen },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  body: { padding: Spacing.three, gap: Spacing.three, paddingBottom: Spacing.six },
  hero: { borderRadius: Radius.lg, padding: Spacing.four, gap: Spacing.two },
  heroTitle: { color: '#fff', fontSize: 24, fontWeight: '800' },
  heroText: { color: 'rgba(255,255,255,0.9)', fontSize: 15, lineHeight: 21 },
  online: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: Spacing.one },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#34C759' },
  onlineText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  label: { marginTop: Spacing.two, color: Colors.textSecondary, fontWeight: '700' },
  modes: { flexDirection: 'row', gap: Spacing.two },
  mode: {
    flex: 1,
    padding: Spacing.three,
    gap: 4,
    borderRadius: Radius.md,
    backgroundColor: Colors.surface,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  modeActive: { borderColor: Colors.accent, backgroundColor: Colors.accentSoft },
  modeTitle: { fontSize: 17, fontWeight: '800', marginTop: 4 },
  ranges: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  range: {
    width: '48%',
    flexGrow: 1,
    padding: Spacing.three,
    gap: 2,
    borderRadius: Radius.md,
    backgroundColor: Colors.surface,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  rangeActive: { borderColor: Colors.accent, backgroundColor: Colors.accentSoft },
  rangeTitle: { fontWeight: '700' },
  rangeHint: { fontSize: 12 },
  note: { fontSize: 12 },
  error: { color: Colors.danger, textAlign: 'center' },
  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.three,
    borderRadius: Radius.md,
    backgroundColor: Colors.surface,
  },
}));
