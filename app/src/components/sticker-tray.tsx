import { Modal, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Colors, Radius, Spacing } from '@/constants/theme';
import { STICKERS, type StickerDef } from '@/lib/stickers';
import { StickerImage } from './sticker-layer';
import { AppText } from './ui';
import { themedStyles } from '@/lib/themed-styles';

/** A bottom sheet of stickers; tapping one adds it to the frame. */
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
  const cols = 4;
  const cell = Math.floor(
    (Math.min(width, 560) - Spacing.three * 2 - Spacing.two * (cols - 1)) / cols,
  );

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + Spacing.three }]}>
        <View style={styles.handle} />
        <AppText variant="heading" style={{ marginBottom: Spacing.two }}>
          Sticker
        </AppText>
        <ScrollView contentContainerStyle={styles.grid}>
          {STICKERS.map((s) => (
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
    </Modal>
  );
}

const styles = themedStyles(() => ({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: {
    maxHeight: '60%',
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
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two, alignSelf: 'center' },
  item: { alignItems: 'center', gap: 2 },
  art: {
    borderRadius: Radius.md,
    backgroundColor: Colors.surfaceRaised,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
