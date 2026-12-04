import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { Colors, Radius, Spacing } from '@/constants/theme';
import { themedStyles } from '@/lib/themed-styles';
import { Icon } from './icon';
import { AppText } from './ui';

/** At most this many keywords in use at once (presets and my own). */
export const MAX_PICKED = 7;

/** How the server compares keywords: no case, accents or spaces ("Đà Nẵng" = "da nang"). */
export const keywordKey = (k: string) =>
  k
    .normalize('NFC')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^#+\s*/, '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/đ/g, 'd')
    .replace(/[\s\-_.]/g, '');

/**
 * "Gặp gỡ" keywords: pick from the presets, or make up your own (at most `maxOwn`, e.g.
 * "DTU") to meet strangers who made the same. "Đang hot" shows made-up keywords in use
 * right now; tapping one makes it yours.
 */
export function MeetKeywords({
  presets,
  mine,
  maxOwn,
  trending,
  picked,
  onToggle,
  onCreate,
  onRemove,
}: {
  presets: string[];
  mine: string[];
  maxOwn: number;
  trending: { label: string; count: number }[];
  /** Keys (keywordKey) of the keywords in use. */
  picked: Set<string>;
  onToggle: (label: string) => void;
  /** Makes it mine; rejects with a message to show. */
  onCreate: (label: string) => Promise<void>;
  onRemove: (label: string) => void;
}) {
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mineKeys = new Set(mine.map(keywordKey));
  const presetKeys = new Set(presets.map(keywordKey));
  const hot = trending.filter((t) => !mineKeys.has(keywordKey(t.label)));
  const full = mine.length >= maxOwn;

  async function create(label: string) {
    const clean = label
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/^#+\s*/, '');
    if (!clean) return;
    if (presetKeys.has(keywordKey(clean))) {
      // Already a preset: just pick it, no slot needed.
      const preset = presets.find((p) => keywordKey(p) === keywordKey(clean))!;
      if (!picked.has(keywordKey(preset))) onToggle(preset);
      setDraft('');
      return;
    }
    if (full) {
      setError(`Mỗi người chỉ tạo được ${maxOwn} từ khóa. Xóa bớt một cái trước nhé.`);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onCreate(clean);
      setDraft('');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={styles.root}>
      <AppText variant="muted" style={styles.note}>
        Chọn từ khóa để chỉ gặp người có cùng từ khóa. Không chọn: gặp người bất kỳ.
      </AppText>

      <View style={styles.wrap}>
        {presets.map((p) => (
          <Chip key={p} label={p} active={picked.has(keywordKey(p))} onPress={() => onToggle(p)} />
        ))}
      </View>

      <AppText variant="caption" style={styles.sub}>
        Từ khóa của bạn ({mine.length}/{maxOwn})
      </AppText>
      <View style={styles.wrap}>
        {mine.map((k) => (
          <Chip
            key={k}
            label={`#${k}`}
            active={picked.has(keywordKey(k))}
            onPress={() => onToggle(k)}
            onRemove={() => onRemove(k)}
          />
        ))}
        {!full && (
          <View style={styles.inputBox}>
            <AppText style={styles.hash}>#</AppText>
            <TextInput
              value={draft}
              onChangeText={(t) => {
                setDraft(t);
                setError(null);
              }}
              placeholder="Tạo từ khóa, vd DTU"
              placeholderTextColor={Colors.textMuted}
              maxLength={24}
              autoCapitalize="characters"
              autoCorrect={false}
              returnKeyType="done"
              onSubmitEditing={() => create(draft)}
              editable={!saving}
              style={styles.input}
            />
            <Pressable
              onPress={() => create(draft)}
              disabled={saving || !draft.trim()}
              hitSlop={8}
              accessibilityLabel="Tạo từ khóa"
              style={{ opacity: draft.trim() ? 1 : 0.4 }}>
              <Icon name="plus" size={18} color={Colors.accent} />
            </Pressable>
          </View>
        )}
      </View>
      {!!error && <AppText style={styles.error}>{error}</AppText>}

      {hot.length > 0 && (
        <>
          <AppText variant="caption" style={styles.sub}>
            🔥 Đang hot
          </AppText>
          <View style={styles.wrap}>
            {hot.map((t) => (
              <Chip
                key={t.label}
                label={`#${t.label} · ${t.count}`}
                active={false}
                onPress={() => create(t.label)}
              />
            ))}
          </View>
        </>
      )}
    </View>
  );
}

function Chip({
  label,
  active,
  onPress,
  onRemove,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
  onRemove?: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: active }}
      style={[styles.chip, active && styles.chipActive]}>
      <AppText style={[styles.chipText, active && { color: Colors.accent }]}>{label}</AppText>
      {onRemove && (
        <Pressable onPress={onRemove} hitSlop={8} accessibilityLabel={`Xóa ${label}`}>
          <Icon name="close" size={14} color={Colors.textSecondary} />
        </Pressable>
      )}
    </Pressable>
  );
}

const styles = themedStyles(() => ({
  root: { gap: Spacing.two },
  note: { fontSize: 12 },
  sub: { marginTop: Spacing.one, color: Colors.textSecondary, fontWeight: '700' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: Radius.pill,
    backgroundColor: Colors.surface,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  chipActive: { borderColor: Colors.accent, backgroundColor: Colors.accentSoft },
  chipText: { fontSize: 14, fontWeight: '600' },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingLeft: 12,
    paddingRight: 10,
    borderRadius: Radius.pill,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: Colors.border,
    minWidth: 190,
  },
  hash: { color: Colors.textSecondary, fontWeight: '700' },
  input: { flex: 1, color: Colors.text, fontSize: 14, paddingVertical: 8 },
  error: { color: Colors.danger, fontSize: 13 },
}));
