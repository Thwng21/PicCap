import { Image } from 'expo-image';
import { useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { Colors, Radius, Spacing } from '@/constants/theme';
import type { FilterStudio } from '@/lib/filter-studio-loader';
import { ORIGINAL } from '@/lib/filters';
import { layoutForCount, type BoothLayout, type BoothTheme } from '@/lib/photobooth';
import type { StickerDef } from '@/lib/stickers';
import type { PlacedSticker } from '@/lib/types';
import { BoothPickers } from './booth-pickers';
import type { Shot } from './camera-composer';
import { Icon } from './icon';
import { StickerLayer } from './sticker-layer';
import { StickerTray } from './sticker-tray';
import { AppText, Button, IconButton } from './ui';
import { themedStyles } from '@/lib/themed-styles';

/** Everything a photobooth is made of; saved back to the capture screen with ✓. */
export interface BoothState {
  shots: Shot[];
  /** The photos in the booth, in the order they fill its places. */
  selected: number[];
  layout: BoothLayout;
  theme: BoothTheme;
  /** Until you pick a layout, it follows how many photos are in. */
  auto: boolean;
  /** Stickers anywhere on the booth. */
  stickers: PlacedSticker[];
}

const MAX_PHOTOS = 10;

/**
 * The photobooth's own full-screen editor, so the capture screen stays simple: pick
 * the photos (in the order they fill the places), the layout, the border style and
 * stickers, then ✓ to keep it or ✕ to leave without changes.
 */
export function PhotoboothEditor({
  initial,
  studio,
  pickPhotos,
  onSave,
  onCancel,
}: {
  /** Null when closed. */
  initial: BoothState | null;
  studio: FilterStudio | null;
  /** Photos from the library, at most `limit`. */
  pickPhotos: (limit: number) => Promise<Shot[]>;
  onSave: (booth: BoothState) => void;
  onCancel: () => void;
}) {
  return (
    <Modal visible={!!initial} animationType="slide" onRequestClose={onCancel}>
      {/* A Modal is its own native root: gestures and safe-area insets each need their own
          root inside it. */}
      <SafeAreaProvider>
        <GestureHandlerRootView style={{ flex: 1 }}>
          {initial && (
            <Editor
              initial={initial}
              studio={studio}
              pickPhotos={pickPhotos}
              onSave={onSave}
              onCancel={onCancel}
            />
          )}
        </GestureHandlerRootView>
      </SafeAreaProvider>
    </Modal>
  );
}

function Editor({
  initial,
  studio,
  pickPhotos,
  onSave,
  onCancel,
}: {
  initial: BoothState;
  studio: FilterStudio | null;
  pickPhotos: (limit: number) => Promise<Shot[]>;
  onSave: (booth: BoothState) => void;
  onCancel: () => void;
}) {
  const { width, height } = useWindowDimensions();
  // Fixed at the top, so a little smaller: the choices underneath need room to scroll.
  const size = Math.min(width - Spacing.three * 2, height * 0.4, 520);
  const [state, setState] = useState(initial);
  const [selectedSticker, setSelectedSticker] = useState<number | null>(null);
  const [trayOpen, setTrayOpen] = useState(false);
  const [adding, setAdding] = useState(false);

  const update = (patch: Partial<BoothState>) => setState((s) => ({ ...s, ...patch }));

  /** In or out; a layout still on auto follows the new count. */
  function togglePhoto(i: number) {
    setState((s) => {
      const selected = s.selected.includes(i)
        ? s.selected.filter((x) => x !== i)
        : [...s.selected, i];
      return { ...s, selected, layout: s.auto ? layoutForCount(selected.length) : s.layout };
    });
  }

  async function addPhotos() {
    const room = MAX_PHOTOS - state.shots.length;
    if (room <= 0) return;
    setAdding(true);
    try {
      const added = await pickPhotos(room);
      if (!added.length) return;
      setState((s) => {
        const shots = [
          ...s.shots,
          ...added.map((a) => ({
            ...a,
            edits: {
              filter: ORIGINAL,
              stickers: [],
              caption: '',
              captionStyle: { kind: 'text' as const },
            },
          })),
        ];
        const selected = [...s.selected, ...added.map((_, i) => s.shots.length + i)];
        return {
          ...s,
          shots,
          selected,
          layout: s.auto ? layoutForCount(selected.length) : s.layout,
        };
      });
    } finally {
      setAdding(false);
    }
  }

  function addSticker(def: StickerDef) {
    setTrayOpen(false);
    setState((s) => {
      setSelectedSticker(s.stickers.length);
      return {
        ...s,
        stickers: [
          ...s.stickers,
          { id: def.id, x: 0.5, y: 0.5, scale: def.scale * 0.6, rotation: 0 },
        ],
      };
    });
  }

  const boothShots = state.selected.map((i) => ({
    uri: state.shots[i].uri,
    filter: state.shots[i].edits?.filter ?? ORIGINAL,
    stickers: state.shots[i].edits?.stickers ?? [],
  }));
  const places = state.layout.slots.length;

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <IconButton name="close" accessibilityLabel="Huỷ" onPress={onCancel} />
        <AppText variant="heading">Photobooth</AppText>
        {/* Balances the close button so the title stays centred. */}
        <View style={{ width: 44 }} />
      </View>

      {/* The booth stays in view while the choices below scroll. */}
      <View style={styles.previewArea}>
        <View style={[styles.preview, { width: size, height: size }]}>
          {studio ? (
            <studio.BoothPreview
              shots={boothShots}
              layout={state.layout}
              theme={state.theme}
              size={size}
              showStickers={false}
            />
          ) : (
            <ActivityIndicator color={Colors.text} />
          )}
          <StickerLayer
            stickers={state.stickers}
            size={size}
            editable
            selectedIndex={selectedSticker}
            onSelect={setSelectedSticker}
            onChange={(i, st) =>
              update({ stickers: state.stickers.map((x, j) => (j === i ? st : x)) })
            }
            onRemove={(i) => {
              update({ stickers: state.stickers.filter((_, j) => j !== i) });
              setSelectedSticker(null);
            }}
          />
          <Pressable
            style={styles.stickerButton}
            hitSlop={8}
            accessibilityLabel="Thêm sticker"
            onPress={() => setTrayOpen(true)}>
            <Icon name="sticker" size={20} color="#fff" />
          </Pressable>
        </View>
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled">
        <Section
          title="Ảnh"
          hint={`${state.selected.length} ảnh · bố cục có ${places} chỗ · chạm để thêm hoặc bỏ`}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.row}>
            {state.shots.map((shot, i) => {
              const order = state.selected.indexOf(i);
              return (
                <Pressable key={shot.uri} onPress={() => togglePhoto(i)} style={styles.photo}>
                  <Image
                    source={{ uri: shot.thumb ?? shot.uri }}
                    style={[StyleSheet.absoluteFill, order < 0 && { opacity: 0.35 }]}
                    contentFit="cover"
                  />
                  {order >= 0 && (
                    <View style={styles.order}>
                      <AppText style={styles.orderText}>{order + 1}</AppText>
                    </View>
                  )}
                </Pressable>
              );
            })}
            {state.shots.length < MAX_PHOTOS && (
              <Pressable onPress={addPhotos} style={styles.add} accessibilityLabel="Thêm ảnh">
                {adding ? (
                  <ActivityIndicator color={Colors.textSecondary} />
                ) : (
                  <>
                    <Icon name="gallery" size={20} color={Colors.textSecondary} />
                    <AppText style={styles.addText}>Thêm</AppText>
                  </>
                )}
              </Pressable>
            )}
          </ScrollView>
        </Section>

        <Section title="Bố cục">
          <BoothPickers
            layout={state.layout}
            theme={state.theme}
            onLayout={(layout) => update({ layout, auto: false })}
            onTheme={(theme) => update({ theme })}
          />
        </Section>
      </ScrollView>

      {/* Within thumb's reach: keep the booth, or leave it as it was. */}
      <View style={styles.footer}>
        <Button title="Huỷ" variant="secondary" onPress={onCancel} style={{ flex: 1 }} />
        <Button title="Xong" icon="check" onPress={() => onSave(state)} style={{ flex: 2 }} />
      </View>

      <StickerTray visible={trayOpen} onPick={addSticker} onClose={() => setTrayOpen(false)} />
    </SafeAreaView>
  );
}

function Section({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <View style={{ gap: Spacing.two, width: '100%' }}>
      <View style={styles.sectionHead}>
        <AppText variant="caption" style={styles.sectionTitle}>
          {title.toUpperCase()}
        </AppText>
        {hint && (
          <AppText variant="muted" style={{ fontSize: 12 }}>
            {hint}
          </AppText>
        )}
      </View>
      {children}
    </View>
  );
}

const styles = themedStyles(() => ({
  safe: { flex: 1, backgroundColor: Colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  footer: {
    flexDirection: 'row',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.two,
    paddingBottom: Spacing.two,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.border,
    backgroundColor: Colors.background,
  },
  previewArea: {
    alignItems: 'center',
    paddingBottom: Spacing.three,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
  },
  content: { gap: Spacing.four, paddingTop: Spacing.three, paddingBottom: Spacing.five },
  preview: {
    borderRadius: Radius.lg,
    overflow: 'hidden',
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stickerButton: {
    position: 'absolute',
    top: Spacing.three,
    right: Spacing.three,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.overlay,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
    gap: Spacing.two,
  },
  sectionTitle: { color: Colors.textSecondary },
  row: { paddingHorizontal: Spacing.three, gap: Spacing.two },
  photo: {
    width: 64,
    height: 64,
    borderRadius: Radius.sm,
    overflow: 'hidden',
    backgroundColor: Colors.surface,
  },
  order: {
    position: 'absolute',
    right: 4,
    top: 4,
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: Colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  orderText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  add: {
    width: 64,
    height: 64,
    borderRadius: Radius.sm,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  addText: { fontSize: 11, fontWeight: '700', color: Colors.textSecondary },
}));
