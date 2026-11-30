import { useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Colors, Radius, Spacing } from '@/constants/theme';
import {
  colorsCaption,
  dateCaption,
  holidayCaption,
  locationCaption,
  lunarCaption,
  moodCaption,
  moonCaption,
  partOfDayCaption,
  starSignCaption,
  streakCaption,
  tetCaption,
  timeCaption,
  voiceLengthCaption,
  weatherCaption,
  weekendCaption,
  yearProgressCaption,
  zodiacYearCaption,
  type QuickCaption,
} from '@/lib/quick-captions';
import type { CaptionEffect, CaptionKind } from '@/lib/types';
import { CaptionBadge } from './caption-badge';
import { AppText, Button } from './ui';
import { themedStyles } from '@/lib/themed-styles';

const KINDS: { kind: CaptionKind | 'write'; icon: string; label: string }[] = [
  { kind: 'write', icon: '✏️', label: 'Tự viết' },
  { kind: 'location', icon: '📍', label: 'Vị trí' },
  { kind: 'weather', icon: '🌤️', label: 'Thời tiết' },
  { kind: 'date', icon: '📅', label: 'Hôm nay' },
  { kind: 'time', icon: '🕒', label: 'Giờ' },
  { kind: 'streak', icon: '🔥', label: 'Chuỗi ngày' },
  { kind: 'colors', icon: '🎨', label: 'Bảng màu' },
];

/** Ready-made captions worked out on the phone (no permission, instant). */
const SPECIALS: {
  id: string;
  icon: string;
  label: string;
  make: (prev?: string) => QuickCaption;
}[] = [
  { id: 'tet', icon: '🧧', label: 'Đếm ngược Tết', make: () => tetCaption() },
  { id: 'lunar', icon: '🏮', label: 'Âm lịch', make: () => lunarCaption() },
  { id: 'year', icon: '🐴', label: 'Năm can chi', make: () => zodiacYearCaption() },
  { id: 'moon', icon: '🌕', label: 'Mặt trăng', make: () => moonCaption() },
  { id: 'part', icon: '🌅', label: 'Buổi trong ngày', make: () => partOfDayCaption() },
  { id: 'weekend', icon: '🎉', label: 'Cuối tuần', make: () => weekendCaption() },
  { id: 'progress', icon: '📊', label: 'Tiến độ năm', make: () => yearProgressCaption() },
  { id: 'holiday', icon: '🎄', label: 'Ngày lễ tới', make: () => holidayCaption() },
  { id: 'stars', icon: '♐', label: 'Cung hoàng đạo', make: () => starSignCaption() },
  { id: 'mood', icon: '🎲', label: 'Tâm trạng', make: (prev) => moodCaption(prev) },
];

const EFFECTS: { effect: CaptionEffect; label: string }[] = [
  { effect: 'none', label: 'Tĩnh' },
  { effect: 'rainbow', label: '🌈 Cầu vồng' },
  { effect: 'bounce', label: '⤴︎ Nảy' },
  { effect: 'glow', label: '✨ Phát sáng' },
  { effect: 'wave', label: '〰︎ Gợn sóng' },
  { effect: 'typewriter', label: '⌨︎ Gõ chữ' },
];

/**
 * Quick captions: pick a ready-made one (where you are, the weather, today's date,
 * the time, your posting streak, the photo's colours) or write your own, then an
 * animation for it. The pill at the top previews exactly what friends will see.
 */
export function CaptionSheet({
  visible,
  value,
  meId,
  palette,
  voiceMs,
  onChange,
  onWrite,
  onClose,
}: {
  visible: boolean;
  value: QuickCaption | null;
  meId: string;
  /** Loads the current photo's colours; null when there's no photo (video). */
  palette: (() => Promise<string[]>) | null;
  /** Voice moments: the recording's length, for a "Tâm sự 0:42" caption. */
  voiceMs?: number;
  onChange: (caption: QuickCaption | null) => void;
  /** "Tự viết": close and focus the text field on the photo. */
  onWrite: () => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [loading, setLoading] = useState<CaptionKind | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Which special caption is showing (several share a kind). */
  const [specialId, setSpecialId] = useState<string | null>(null);

  const specials =
    voiceMs !== undefined
      ? [
          { id: 'voice', icon: '🎙️', label: 'Độ dài', make: () => voiceLengthCaption(voiceMs) },
          ...SPECIALS,
        ]
      : SPECIALS;

  function pickSpecial(s: (typeof specials)[number]) {
    setError(null);
    setSpecialId(s.id);
    const next = s.make(value?.text);
    onChange({ ...next, style: { ...next.style, effect: value?.style.effect } });
  }

  async function pick(kind: CaptionKind | 'write') {
    if (kind === 'write') return onWrite();
    setError(null);
    setLoading(kind);
    try {
      let next: QuickCaption;
      switch (kind) {
        case 'date':
          next = dateCaption();
          break;
        case 'time':
          next = timeCaption();
          break;
        case 'location':
          next = await locationCaption();
          break;
        case 'weather':
          next = await weatherCaption();
          break;
        case 'streak':
          next = await streakCaption(meId);
          break;
        case 'colors': {
          const colors = palette ? await palette() : [];
          if (!colors.length) throw new Error('Không lấy được màu từ ảnh này');
          next = colorsCaption(colors);
          break;
        }
        default:
          return;
      }
      // Keep the animation already picked.
      onChange({ ...next, style: { ...next.style, effect: value?.style.effect } });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(null);
    }
  }

  function setEffect(effect: CaptionEffect) {
    if (!value) return;
    onChange({ ...value, style: { ...value.style, effect } });
  }

  const kinds = KINDS.filter((k) => k.kind !== 'colors' || palette);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + Spacing.three }]}>
        <View style={styles.handle} />
        <AppText variant="heading">Chú thích nhanh</AppText>

        <View style={styles.preview}>
          {value ? (
            <CaptionBadge text={value.text} style={value.style} />
          ) : (
            <AppText variant="muted">Chọn một chú thích bên dưới</AppText>
          )}
        </View>

        <View style={styles.grid}>
          {kinds.map((k) => {
            const active = value?.style.kind === k.kind;
            return (
              <Pressable
                key={k.kind}
                onPress={() => pick(k.kind)}
                disabled={!!loading}
                style={({ pressed }) => [
                  styles.card,
                  active && styles.cardActive,
                  pressed && { opacity: 0.75 },
                ]}>
                {loading === k.kind ? (
                  <ActivityIndicator color={Colors.text} />
                ) : (
                  <AppText style={styles.cardIcon}>{k.icon}</AppText>
                )}
                <AppText variant="caption" numberOfLines={1}>
                  {k.label}
                </AppText>
              </Pressable>
            );
          })}
        </View>
        {error && <AppText style={{ color: Colors.danger }}>{error}</AppText>}

        <AppText variant="caption" style={{ color: Colors.textSecondary, marginTop: Spacing.two }}>
          ĐẶC BIỆT
        </AppText>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.specials}>
          {specials.map((sp) => {
            const active = value?.style.kind === 'special' && specialId === sp.id;
            return (
              <Pressable
                key={sp.id}
                onPress={() => pickSpecial(sp)}
                style={({ pressed }) => [
                  styles.special,
                  active && styles.cardActive,
                  pressed && { opacity: 0.75 },
                ]}>
                <AppText style={styles.cardIcon}>{sp.icon}</AppText>
                <AppText variant="caption" numberOfLines={2} style={styles.specialLabel}>
                  {sp.label}
                </AppText>
              </Pressable>
            );
          })}
        </ScrollView>

        <AppText variant="caption" style={{ color: Colors.textSecondary, marginTop: Spacing.two }}>
          HIỆU ỨNG
        </AppText>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.effects}>
          {EFFECTS.map((e) => {
            const active = (value?.style.effect ?? 'none') === e.effect;
            return (
              <Pressable
                key={e.effect}
                disabled={!value}
                onPress={() => setEffect(e.effect)}
                style={[styles.effect, active && styles.effectActive, !value && { opacity: 0.4 }]}>
                <AppText variant="caption" style={active && { color: Colors.accent }}>
                  {e.label}
                </AppText>
              </Pressable>
            );
          })}
        </ScrollView>

        <View style={styles.actions}>
          <Button
            title="Xoá"
            variant="secondary"
            disabled={!value}
            onPress={() => onChange(null)}
            style={{ flex: 1 }}
          />
          <Button title="Xong" onPress={onClose} style={{ flex: 2 }} />
        </View>
      </View>
    </Modal>
  );
}

const styles = themedStyles(() => ({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' },
  sheet: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: Radius.lg,
    borderTopRightRadius: Radius.lg,
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.two,
    gap: Spacing.two,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 5,
    borderRadius: 3,
    backgroundColor: Colors.border,
  },
  preview: {
    height: 76,
    borderRadius: Radius.md,
    backgroundColor: '#2a2a35',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.three,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  card: {
    width: '23%',
    flexGrow: 1,
    height: 72,
    borderRadius: Radius.md,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  cardActive: { borderColor: Colors.accent, backgroundColor: Colors.accentSoft },
  cardIcon: { fontSize: 22 },
  effects: { gap: Spacing.two, paddingVertical: Spacing.one },
  specials: { gap: Spacing.two },
  special: {
    width: 84,
    height: 80,
    borderRadius: Radius.md,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 4,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  specialLabel: { fontSize: 11, textAlign: 'center' },
  effect: {
    height: 36,
    paddingHorizontal: Spacing.three,
    borderRadius: Radius.pill,
    backgroundColor: Colors.background,
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  effectActive: { borderColor: Colors.accent },
  actions: { flexDirection: 'row', gap: Spacing.two, marginTop: Spacing.two },
}));
