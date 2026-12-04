import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, {
  Easing,
  FadeInDown,
  ZoomIn,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { GradientButton } from '@/components/auth/gradient-button';
import { SettingsHeader } from '@/components/settings';
import { AppText } from '@/components/ui';
import { UP_GOLD, UpBadge } from '@/components/up-badge';
import { UpFrame } from '@/components/up-frame';
import {
  CUSTOM_COLORS,
  CUSTOM_EMOJIS,
  CUSTOM_FRAME,
  DEFAULT_CUSTOM,
  NO_FRAME,
  UP_FRAMES,
  frameById,
} from '@/constants/frames';
import { Colors, Radius, Spacing, screenColumn } from '@/constants/theme';
import { api } from '@/lib/api';
import { useAuth, useMe } from '@/lib/auth';
import { themedStyles } from '@/lib/themed-styles';
import type { FrameCustom } from '@/lib/types';

/** What PicCap Up gives today (real), and what's coming. */
const PERKS = [
  { icon: '✦', title: 'Huy hiệu Up', body: 'Huy hiệu vàng cạnh tên bạn ở mọi khoảnh khắc.' },
  {
    icon: '🖼️',
    title: 'Viền chạy cho ảnh',
    body: '31 kiểu viền chạy quanh ảnh, video, bài nhạc bạn đăng — có cả rồng, tàu lửa, kỳ lân… — hoặc tự thiết kế viền với tên, lời nhắn, màu của riêng bạn. Không thích thì tắt.',
  },
  {
    icon: '👁️',
    title: 'Biết ai đã xem',
    body: 'Xem ai đã xem từng khoảnh khắc của bạn, lúc nào, và họ thả cảm xúc gì.',
  },
  { icon: '👨‍👩‍👧‍👦', title: 'Nhóm tới 200 người', body: 'Nhóm thường tối đa 50 người — với Up là 200.' },
];
const SOON = [
  { icon: '🎬', title: 'Video dài 3 phút' },
  { icon: '🎨', title: 'Bộ sticker & bộ lọc độc quyền' },
  { icon: '📌', title: 'Ghim khoảnh khắc lên hồ sơ' },
];
const PLANS = [
  { id: 'month', title: 'Hàng tháng', price: '39.000đ', per: '/tháng' },
  { id: 'year', title: 'Hàng năm', price: '349.000đ', per: '/năm', tag: 'Tiết kiệm 25%' },
];

const FRAME_PREVIEW = 132;
const FRAME_TILE = 76;

const dateVN = (iso: string) =>
  new Date(iso).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });

/** PicCap Up: the perks, the free week, and (soon) the paid plans. */
export default function UpScreen() {
  const me = useMe();
  const { setUser } = useAuth();
  const [plan, setPlan] = useState('year');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [justStarted, setJustStarted] = useState(false);
  /** The frame being looked at (yours until you tap another). */
  const [frame, setFrame] = useState(me.upFrame ?? 'gold');
  const [savingFrame, setSavingFrame] = useState<string | null>(null);
  /** Your own frame, as you edit it (saved with "Lưu viền"). */
  const [draft, setDraft] = useState<FrameCustom>(me.upFrameCustom ?? DEFAULT_CUSTOM);
  const current = me.upFrame ?? 'gold';
  const draftSaved =
    current === CUSTOM_FRAME && JSON.stringify(draft) === JSON.stringify(me.upFrameCustom);

  async function save(id: string, custom?: FrameCustom) {
    setSavingFrame(id);
    setError(null);
    try {
      setUser(await api.setUpFrame(id, custom));
      if (Platform.OS !== 'web')
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSavingFrame(null);
    }
  }

  function pickFrame(id: string) {
    setFrame(id);
    if (Platform.OS !== 'web') void Haptics.selectionAsync();
    // Anyone can look; only members keep one. Your own design waits for "Lưu viền".
    if (!me.up || id === current || id === CUSTOM_FRAME) return;
    void save(id);
  }

  const frameName =
    frame === NO_FRAME
      ? 'Không dùng viền'
      : frame === CUSTOM_FRAME
        ? 'Viền của bạn'
        : frameById(frame).name;

  async function startTrial() {
    setBusy(true);
    setError(null);
    try {
      setUser(await api.startUpTrial());
      setJustStarted(true);
      if (Platform.OS !== 'web')
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <SettingsHeader title="PicCap Up" />
      <ScrollView
        contentContainerStyle={styles.content}
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive">
        <Animated.View entering={FadeInDown.duration(420)} style={styles.hero}>
          <LinearGradient
            colors={['#2A1F05', '#140F05', Colors.background]}
            style={StyleSheet.absoluteFill}
          />
          <Shine />
          <Animated.View entering={ZoomIn.delay(120).springify().damping(12)}>
            <LinearGradient
              colors={UP_GOLD}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.logo}>
              <Text style={styles.logoText}>✦</Text>
            </LinearGradient>
          </Animated.View>
          <Text style={styles.heroTitle}>
            PicCap <Text style={{ color: UP_GOLD[0] }}>Up</Text>
          </Text>
          <AppText variant="muted" style={{ textAlign: 'center', lineHeight: 20 }}>
            Nổi bật hơn trên màn hình bạn bè, và nhiều chỗ hơn cho hội bạn thân.
          </AppText>
          {me.up && me.planExpiresAt && (
            <View style={styles.active}>
              <UpBadge />
              <Text style={styles.activeText}>
                {justStarted ? 'Đã kích hoạt! ' : 'Đang hoạt động '}đến {dateVN(me.planExpiresAt)}
              </Text>
            </View>
          )}
        </Animated.View>

        <View style={{ gap: Spacing.two }}>
          {PERKS.map((p, i) => (
            <Animated.View
              key={p.title}
              entering={FadeInDown.delay(150 + i * 70)}
              style={styles.perk}>
              <View style={styles.perkIcon}>
                <Text style={{ fontSize: 22 }}>{p.icon}</Text>
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.perkTitle}>{p.title}</Text>
                <AppText variant="muted" style={{ fontSize: 13 }}>
                  {p.body}
                </AppText>
              </View>
              {me.up && <Text style={styles.check}>✓</Text>}
            </Animated.View>
          ))}
        </View>

        <View style={{ gap: Spacing.two }}>
          <Text style={styles.section}>Sắp có thêm</Text>
          <View style={styles.soonRow}>
            {SOON.map((s) => (
              <View key={s.title} style={styles.soon}>
                <Text style={{ fontSize: 20 }}>{s.icon}</Text>
                <Text style={styles.soonText}>{s.title}</Text>
              </View>
            ))}
          </View>
        </View>

        {!me.up && (
          <View style={{ gap: Spacing.three }}>
            {me.trialAvailable && (
              <GradientButton
                title="Dùng thử miễn phí 7 ngày"
                icon="sparkles"
                loading={busy}
                onPress={startTrial}
              />
            )}
            <Text style={styles.section}>Gói trả phí</Text>
            <View style={styles.plans}>
              {PLANS.map((p) => (
                <Pressable
                  key={p.id}
                  onPress={() => setPlan(p.id)}
                  style={[styles.plan, plan === p.id && styles.planActive]}>
                  {p.tag && <Text style={styles.planTag}>{p.tag}</Text>}
                  <Text style={styles.planTitle}>{p.title}</Text>
                  <Text style={styles.planPrice}>
                    {p.price}
                    <Text style={styles.planPer}>{p.per}</Text>
                  </Text>
                </Pressable>
              ))}
            </View>
            <View style={styles.soonPay}>
              <Text style={styles.soonPayText}>
                Thanh toán qua MoMo, VNPay và thẻ ngân hàng sắp ra mắt.
                {me.trialAvailable ? ' Trong lúc chờ, hãy dùng thử miễn phí 7 ngày nhé!' : ''}
              </Text>
            </View>
          </View>
        )}
        <View style={{ gap: Spacing.three }}>
          <Text style={styles.section}>Viền chạy · {UP_FRAMES.length} kiểu</Text>
          <View style={styles.framePreview}>
            <View style={styles.framePhoto}>
              <LinearGradient
                colors={['#3DD5F3', '#6B7BFF']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={StyleSheet.absoluteFill}
              />
              <Text style={{ fontSize: 54 }}>🏖️</Text>
              <UpFrame frameId={frame} custom={draft} size={FRAME_PREVIEW} radius={44} width={5} />
            </View>
            <View style={{ flex: 1, gap: Spacing.one }}>
              <Text style={styles.frameName}>{frameName}</Text>
              <AppText variant="muted" style={{ fontSize: 13, lineHeight: 18 }}>
                {!me.up
                  ? 'Xem trước thoải mái — có PicCap Up để dùng viền cho ảnh của bạn.'
                  : savingFrame
                    ? 'Đang lưu…'
                    : frame === CUSTOM_FRAME
                      ? draftSaved
                        ? '✓ Bạn bè đang thấy viền này quanh khoảnh khắc của bạn'
                        : 'Chỉnh bên dưới rồi bấm "Lưu viền"'
                      : frame === current
                        ? frame === NO_FRAME
                          ? '✓ Đã tắt — khoảnh khắc của bạn hiện không có viền'
                          : '✓ Bạn bè đang thấy viền này quanh khoảnh khắc của bạn'
                        : 'Chạm để dùng viền này'}
              </AppText>
            </View>
          </View>
          {frame === CUSTOM_FRAME && (
            <CustomEditor
              draft={draft}
              onChange={setDraft}
              locked={!me.up}
              saving={savingFrame === CUSTOM_FRAME}
              saved={draftSaved}
              onSave={() => save(CUSTOM_FRAME, { ...draft, text: draft.text.trim() })}
            />
          )}
          <View style={styles.frames}>
            {[
              { id: NO_FRAME, name: 'Tắt viền' },
              { id: CUSTOM_FRAME, name: 'Viền của bạn' },
            ].map((f) => {
              const on = frame === f.id;
              const mine = me.up && current === f.id;
              return (
                <Pressable key={f.id} onPress={() => pickFrame(f.id)} style={styles.frameTileWrap}>
                  <View style={[styles.frameTile, on && styles.frameTileOn]}>
                    <View style={styles.frameMini}>
                      <LinearGradient
                        colors={['#2A2A36', '#17171D']}
                        style={StyleSheet.absoluteFill}
                      />
                      {f.id === NO_FRAME ? (
                        <Text style={{ fontSize: 26, opacity: 0.8 }}>🚫</Text>
                      ) : (
                        <>
                          <UpFrame
                            frameId={CUSTOM_FRAME}
                            custom={draft}
                            size={FRAME_TILE}
                            radius={20}
                            width={3}
                            animated={on}
                          />
                          <Text style={{ fontSize: 22 }}>✏️</Text>
                        </>
                      )}
                      {mine && (
                        <View style={styles.frameCheck}>
                          <Text style={{ color: '#3B2600', fontSize: 10, fontWeight: '900' }}>
                            ✓
                          </Text>
                        </View>
                      )}
                    </View>
                    <Text style={styles.frameTileName} numberOfLines={1}>
                      {f.name}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
            {UP_FRAMES.map((f) => {
              const on = frame === f.id;
              const mine = me.up && (me.upFrame ?? 'gold') === f.id;
              return (
                <Pressable key={f.id} onPress={() => pickFrame(f.id)} style={styles.frameTileWrap}>
                  <View style={[styles.frameTile, on && styles.frameTileOn]}>
                    <View style={styles.frameMini}>
                      <LinearGradient
                        colors={['#2A2A36', '#17171D']}
                        style={StyleSheet.absoluteFill}
                      />
                      <UpFrame
                        frameId={f.id}
                        size={FRAME_TILE}
                        radius={20}
                        width={3}
                        animated={on}
                      />
                      {!me.up && <Text style={styles.lock}>🔒</Text>}
                      {f.traveler && <Text style={styles.special}>ĐẶC BIỆT</Text>}
                      {mine && (
                        <View style={styles.frameCheck}>
                          <Text style={{ color: '#3B2600', fontSize: 10, fontWeight: '900' }}>
                            ✓
                          </Text>
                        </View>
                      )}
                    </View>
                    <Text style={styles.frameTileName} numberOfLines={1}>
                      {f.name}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>

        {error && <AppText style={{ color: Colors.danger, textAlign: 'center' }}>{error}</AppText>}
      </ScrollView>
    </SafeAreaView>
  );
}

/** Your own frame: the words, their colour, the ring's colour, an emoji, the speed. */
function CustomEditor({
  draft,
  onChange,
  locked,
  saving,
  saved,
  onSave,
}: {
  draft: FrameCustom;
  onChange: (next: FrameCustom) => void;
  locked: boolean;
  saving: boolean;
  saved: boolean;
  onSave: () => void;
}) {
  const set = (patch: Partial<FrameCustom>) => onChange({ ...draft, ...patch });
  const empty = !draft.text.trim();
  return (
    <View style={styles.editor}>
      <Text style={styles.editorLabel}>Nội dung chạy quanh viền</Text>
      <TextInput
        value={draft.text}
        onChangeText={(text) => set({ text })}
        maxLength={40}
        placeholder="Tên bạn, một lời nhắn…"
        placeholderTextColor={Colors.textSecondary}
        style={styles.editorInput}
      />
      <Text style={styles.editorCount}>{draft.text.length}/40</Text>

      <Text style={styles.editorLabel}>Màu chữ</Text>
      <Swatches value={draft.textColor} onPick={(textColor) => set({ textColor })} />

      <Text style={styles.editorLabel}>Màu viền</Text>
      <Swatches value={draft.ringColor} onPick={(ringColor) => set({ ringColor })} />

      <Text style={styles.editorLabel}>Biểu tượng xen giữa</Text>
      <View style={styles.swatches}>
        {CUSTOM_EMOJIS.map((e) => {
          const on = (draft.emoji ?? '') === e;
          return (
            <Pressable
              key={e || 'none'}
              onPress={() => set({ emoji: e || undefined })}
              style={[styles.emojiChip, on && styles.chipOn]}>
              <Text style={{ fontSize: e ? 18 : 12, color: Colors.textSecondary }}>
                {e || 'Không'}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={styles.editorLabel}>Tốc độ chạy</Text>
      <View style={styles.speeds}>
        {(
          [
            ['slow', 'Chậm'],
            ['normal', 'Vừa'],
            ['fast', 'Nhanh'],
          ] as const
        ).map(([id, label]) => (
          <Pressable
            key={id}
            onPress={() => set({ speed: id })}
            style={[styles.speed, draft.speed === id && styles.chipOn]}>
            <Text style={styles.speedText}>{label}</Text>
          </Pressable>
        ))}
      </View>

      {locked ? (
        <AppText variant="muted" style={{ textAlign: 'center', fontSize: 13 }}>
          🔒 Có PicCap Up để dùng viền của riêng bạn.
        </AppText>
      ) : (
        <GradientButton
          title={saving ? 'Đang lưu…' : saved ? '✓ Đang dùng viền này' : 'Lưu viền'}
          onPress={onSave}
          disabled={saving || saved || empty}
        />
      )}
    </View>
  );
}

function Swatches({ value, onPick }: { value: string; onPick: (color: string) => void }) {
  return (
    <View style={styles.swatches}>
      {CUSTOM_COLORS.map((c) => (
        <Pressable
          key={c}
          onPress={() => onPick(c)}
          style={[styles.swatch, value === c && styles.swatchOn]}>
          <View style={[styles.swatchDot, { backgroundColor: c }]} />
        </Pressable>
      ))}
    </View>
  );
}

/** A slow gold glow drifting behind the hero. */
function Shine() {
  const t = useSharedValue(0);
  useEffect(() => {
    t.set(
      withRepeat(withTiming(1, { duration: 4000, easing: Easing.inOut(Easing.sin) }), -1, true),
    );
  }, [t]);
  const style = useAnimatedStyle(() => ({
    opacity: 0.1 + t.get() * 0.14,
    transform: [{ translateX: -60 + t.get() * 120 }, { scale: 1 + t.get() * 0.2 }],
  }));
  return <Animated.View pointerEvents="none" style={[styles.shine, style]} />;
}

const styles = themedStyles(() => ({
  editor: {
    gap: Spacing.two,
    padding: Spacing.three,
    borderRadius: Radius.lg,
    backgroundColor: Colors.surface,
  },
  editorLabel: { color: Colors.text, fontSize: 14, fontWeight: '700', marginTop: Spacing.one },
  editorInput: {
    color: Colors.text,
    fontSize: 16,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + 2,
    borderRadius: Radius.md,
    backgroundColor: Colors.surfaceRaised,
  },
  editorCount: { color: Colors.textSecondary, fontSize: 11, alignSelf: 'flex-end' },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  swatch: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 2,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatchOn: { borderColor: UP_GOLD[0] },
  swatchDot: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
  },
  emojiChip: {
    minWidth: 38,
    height: 38,
    paddingHorizontal: 6,
    borderRadius: 12,
    backgroundColor: Colors.surfaceRaised,
    borderWidth: 2,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipOn: { borderColor: UP_GOLD[0], backgroundColor: 'rgba(255,226,122,0.1)' },
  speeds: { flexDirection: 'row', gap: Spacing.two, marginBottom: Spacing.two },
  speed: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: Spacing.two,
    borderRadius: Radius.md,
    backgroundColor: Colors.surfaceRaised,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  speedText: { color: Colors.text, fontWeight: '700' },
  framePreview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.three,
    borderRadius: Radius.lg,
    backgroundColor: Colors.surface,
  },
  framePhoto: {
    width: FRAME_PREVIEW,
    height: FRAME_PREVIEW,
    borderRadius: 44,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  frameName: { color: Colors.text, fontSize: 18, fontWeight: '800' },
  frames: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4 },
  frameTileWrap: { width: '25%', padding: 4 },
  frameTile: {
    alignItems: 'center',
    gap: 4,
    paddingVertical: 6,
    borderRadius: Radius.md,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  frameTileOn: { borderColor: UP_GOLD[0], backgroundColor: 'rgba(255,226,122,0.08)' },
  frameMini: {
    width: FRAME_TILE,
    height: FRAME_TILE,
    borderRadius: 20,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  lock: { fontSize: 14, opacity: 0.8 },
  special: {
    position: 'absolute',
    bottom: 5,
    color: '#3B2600',
    backgroundColor: UP_GOLD[0],
    fontSize: 7.5,
    fontWeight: '900',
    letterSpacing: 0.4,
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 4,
    overflow: 'hidden',
  },
  frameCheck: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: UP_GOLD[0],
    alignItems: 'center',
    justifyContent: 'center',
  },
  frameTileName: {
    color: Colors.textSecondary,
    fontSize: 11,
    fontWeight: '700',
    textAlign: 'center',
  },
  safe: { ...screenColumn, backgroundColor: Colors.screen },
  content: { padding: Spacing.three, gap: Spacing.four, paddingBottom: Spacing.six },
  hero: {
    alignItems: 'center',
    gap: Spacing.two,
    padding: Spacing.four,
    paddingTop: Spacing.five,
    borderRadius: Radius.lg,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,226,122,0.3)',
  },
  shine: {
    position: 'absolute',
    top: -80,
    width: 260,
    height: 260,
    borderRadius: 130,
    backgroundColor: '#FFB347',
  },
  logo: {
    width: 72,
    height: 72,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#FFB347',
    shadowOpacity: 0.6,
    shadowRadius: 20,
  },
  logoText: { fontSize: 38, color: '#3B2600', fontWeight: '900' },
  heroTitle: { color: Colors.text, fontSize: 30, fontWeight: '900', letterSpacing: -0.6 },
  active: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    marginTop: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: 999,
    backgroundColor: 'rgba(255,226,122,0.12)',
  },
  activeText: { color: UP_GOLD[0], fontWeight: '700', fontSize: 13 },
  perk: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.three,
    borderRadius: Radius.md,
    backgroundColor: Colors.surface,
  },
  perkIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: 'rgba(255,226,122,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  perkTitle: { color: Colors.text, fontSize: 16, fontWeight: '700' },
  check: { color: '#43E5A0', fontSize: 18, fontWeight: '900' },
  section: {
    color: Colors.textSecondary,
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginLeft: Spacing.two,
  },
  soonRow: { flexDirection: 'row', gap: Spacing.two },
  soon: {
    flex: 1,
    alignItems: 'center',
    gap: Spacing.one,
    padding: Spacing.three,
    borderRadius: Radius.md,
    backgroundColor: Colors.surface,
    opacity: 0.75,
  },
  soonText: { color: Colors.textSecondary, fontSize: 12, fontWeight: '600', textAlign: 'center' },
  plans: { flexDirection: 'row', gap: Spacing.two },
  plan: {
    flex: 1,
    padding: Spacing.three,
    borderRadius: Radius.md,
    backgroundColor: Colors.surface,
    borderWidth: 2,
    borderColor: 'transparent',
    gap: Spacing.one,
  },
  planActive: { borderColor: UP_GOLD[0], backgroundColor: 'rgba(255,226,122,0.06)' },
  planTag: {
    alignSelf: 'flex-start',
    color: '#3B2600',
    backgroundColor: UP_GOLD[0],
    fontSize: 10,
    fontWeight: '900',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    overflow: 'hidden',
  },
  planTitle: { color: Colors.textSecondary, fontSize: 13, fontWeight: '700' },
  planPrice: { color: Colors.text, fontSize: 20, fontWeight: '900' },
  planPer: { color: Colors.textSecondary, fontSize: 12, fontWeight: '600' },
  soonPay: {
    padding: Spacing.three,
    borderRadius: Radius.md,
    backgroundColor: Colors.surfaceRaised,
  },
  soonPayText: { color: Colors.textSecondary, fontSize: 13, lineHeight: 19, textAlign: 'center' },
}));
