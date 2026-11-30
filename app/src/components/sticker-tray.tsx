import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Colors, Radius, Spacing } from '@/constants/theme';
import { STICKERS, type StickerDef } from '@/lib/stickers';
import { StickerImage } from './sticker-layer';
import { Icon } from './icon';
import { AppText } from './ui';
import { themedStyles } from '@/lib/themed-styles';

/** Lower case, without Vietnamese accents: "Trà sữa" and "tra sua" match alike. */
const plain = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .trim();

/** A bottom sheet of stickers, with a search box; tapping one adds it to the frame. */
export function StickerTray({
  visible,
  onPick,
  onClose,
}: {
  visible: boolean;
  onPick: (s: StickerDef) => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [query, setQuery] = useState('');
  const q = plain(query);
  // Every word typed must appear in the name or the tags.
  const shown = q
    ? STICKERS.filter((s) => {
        const hay = plain(`${s.name} ${s.tags ?? ''} ${s.id.replace(/-/g, ' ')}`);
        return q.split(/\s+/).every((w) => hay.includes(w));
      })
    : STICKERS;
  const cols = 4;
  const cell = Math.floor(
    (Math.min(width, 560) - Spacing.three * 2 - Spacing.two * (cols - 1)) / cols,
  );

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      {/* Lifts the sheet over the keyboard while searching. */}
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + Spacing.three }]}>
          <View style={styles.handle} />
          <AppText variant="heading" style={{ marginBottom: Spacing.two }}>
            Sticker <AppText variant="muted">· {STICKERS.length}</AppText>
          </AppText>
          <View style={styles.search}>
            <Icon name="search" size={16} color={Colors.textMuted} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Tìm sticker: tim, mèo, trà sữa, Tết…"
              placeholderTextColor={Colors.textMuted}
              style={styles.searchInput}
              autoCorrect={false}
              returnKeyType="search"
              clearButtonMode="while-editing"
            />
          </View>
          <ScrollView contentContainerStyle={styles.grid} keyboardShouldPersistTaps="handled">
            {shown.length === 0 && (
              <AppText variant="muted" style={{ padding: Spacing.four, textAlign: 'center' }}>
                Không có sticker nào khớp “{query.trim()}”
              </AppText>
            )}
            {shown.map((s) => (
              <Pressable
                key={s.id}
                onPress={() => onPick(s)}
                style={({ pressed }) => [
                  styles.item,
                  { width: cell, height: cell + 18 },
                  pressed && { opacity: 0.6 },
                ]}>
                <View style={[styles.art, { width: cell, height: cell }]}>
                  <StickerImage
                    id={s.id}
                    width={cell * 0.78}
                    height={Math.min(cell * 0.78 * s.aspect, cell * 0.78)}
                  />
                </View>
                <AppText variant="muted" style={{ fontSize: 11 }} numberOfLines={1}>
                  {s.name}
                </AppText>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = themedStyles(() => ({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: {
    maxHeight: '70%',
    backgroundColor: Colors.surface,
    borderTopLeftRadius: Radius.lg,
    borderTopRightRadius: Radius.lg,
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.two,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 5,
    borderRadius: 3,
    backgroundColor: Colors.border,
    marginBottom: Spacing.two,
  },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    height: 40,
    paddingHorizontal: Spacing.three,
    borderRadius: Radius.pill,
    backgroundColor: Colors.surfaceRaised,
    marginBottom: Spacing.three,
  },
  searchInput: { flex: 1, color: Colors.text, fontSize: 15, paddingVertical: 0 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two, alignSelf: 'center' },
  item: { alignItems: 'center', gap: 2 },
  art: {
    borderRadius: Radius.md,
    backgroundColor: Colors.surfaceRaised,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
