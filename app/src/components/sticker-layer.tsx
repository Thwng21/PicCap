import { Image } from 'expo-image';
import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector, type GestureType } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';

import { Colors } from '@/constants/theme';
import { STICKER_IMAGES } from '@/lib/sticker-images';
import { STICKERS_BY_ID } from '@/lib/stickers';
import type { PlacedSticker } from '@/lib/types';
import { Icon } from './icon';
import { themedStyles } from '@/lib/themed-styles';

/** The pre-rendered PNG: shows at once, with no GPU canvas per sticker. */
export function StickerImage({ id, width, height }: { id: string; width: number; height: number }) {
  return (
    <Image
      source={STICKER_IMAGES[id]}
      style={{ width, height }}
      contentFit="contain"
      cachePolicy="memory"
    />
  );
}

/** Stickers are drawn at this fraction of the frame, then scaled by a transform. */
const BASE = 0.6;

/**
 * Stickers over the camera, a photo or a video. When `editable`, each one can be dragged,
 * pinched and twisted; tapping selects it and shows a delete button.
 */
export function StickerLayer({
  stickers,
  size,
  editable = false,
  selectedIndex = null,
  onSelect,
  onChange,
  onRemove,
  onDragChange,
  blocks = [],
}: {
  stickers: PlacedSticker[];
  size: number;
  editable?: boolean;
  selectedIndex?: number | null;
  onSelect?: (index: number | null) => void;
  onChange?: (index: number, sticker: PlacedSticker) => void;
  onRemove?: (index: number) => void;
  /** True while a finger is on a sticker, so the page can stop scrolling. */
  onDragChange?: (dragging: boolean) => void;
  /** Gestures on the frame (filter swipe, zoom) that a sticker touch should pre-empt. */
  blocks?: GestureType[];
}) {
  if (stickers.length === 0) return null;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents={editable ? 'box-none' : 'none'}>
      {stickers.map((st, i) =>
        editable ? (
          <EditableSticker
            // Re-mount when another sticker takes this slot, so shared values reset.
            key={`${i}-${st.id}`}
            sticker={st}
            size={size}
            selected={selectedIndex === i}
            onSelect={() => onSelect?.(i)}
            onCommit={(next) => onChange?.(i, next)}
            onRemove={() => onRemove?.(i)}
            onDragChange={onDragChange}
            blocks={blocks}
          />
        ) : (
          <StaticSticker key={i} sticker={st} size={size} />
        ),
      )}
    </View>
  );
}

function boxFor(id: string, size: number) {
  const aspect = STICKERS_BY_ID.get(id)?.aspect ?? 1;
  const w = size * BASE;
  return { w, h: w * aspect };
}

function StaticSticker({ sticker, size }: { sticker: PlacedSticker; size: number }) {
  const { w, h } = boxFor(sticker.id, size);
  return (
    <View
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        width: w,
        height: h,
        transform: [
          { translateX: sticker.x * size - w / 2 },
          { translateY: sticker.y * size - h / 2 },
          { rotate: `${sticker.rotation}rad` },
          { scale: sticker.scale / BASE },
        ],
      }}>
      <StickerImage id={sticker.id} width={w} height={h} />
    </View>
  );
}

function EditableSticker({
  sticker,
  size,
  selected,
  onSelect,
  onCommit,
  onRemove,
  onDragChange,
  blocks,
}: {
  sticker: PlacedSticker;
  size: number;
  selected: boolean;
  onSelect: () => void;
  onCommit: (s: PlacedSticker) => void;
  onRemove: () => void;
  onDragChange?: (dragging: boolean) => void;
  blocks: GestureType[];
}) {
  const { w, h } = boxFor(sticker.id, size);
  // If the sticker goes away mid-drag (deleted, photo switched), the page mustn't stay
  // locked thinking a finger is still on it.
  useEffect(() => () => onDragChange?.(false), [onDragChange]);
  const x = useSharedValue(sticker.x * size);
  const y = useSharedValue(sticker.y * size);
  const scale = useSharedValue(sticker.scale);
  const rotation = useSharedValue(sticker.rotation);
  const start = useSharedValue({ x: 0, y: 0, scale: 0, rotation: 0 });

  const commit = () =>
    onCommit({
      id: sticker.id,
      x: x.get() / size,
      y: y.get() / size,
      scale: scale.get(),
      rotation: rotation.get(),
    });

  const begin = () => {
    start.set({ x: x.get(), y: y.get(), scale: scale.get(), rotation: rotation.get() });
  };

  const pan = Gesture.Pan()
    .runOnJS(true)
    .onBegin(() => {
      begin();
      onDragChange?.(true);
      onSelect();
    })
    .onUpdate((e) => {
      x.set(Math.min(size * 1.1, Math.max(-size * 0.1, start.get().x + e.translationX)));
      y.set(Math.min(size * 1.1, Math.max(-size * 0.1, start.get().y + e.translationY)));
    })
    .onFinalize(() => {
      onDragChange?.(false);
      commit();
    });
  const pinch = Gesture.Pinch()
    .runOnJS(true)
    .onBegin(begin)
    .onUpdate((e) => scale.set(Math.min(2.5, Math.max(0.08, start.get().scale * e.scale))))
    .onEnd(commit);
  const rotate = Gesture.Rotation()
    .runOnJS(true)
    .onBegin(begin)
    .onUpdate((e) => rotation.set(start.get().rotation + e.rotation))
    .onEnd(commit);
  const gesture = Gesture.Simultaneous(pan, pinch, rotate);
  for (const g of [pan, pinch, rotate]) g.blocksExternalGesture(...blocks);

  const style = useAnimatedStyle(() => ({
    transform: [
      { translateX: x.get() - w / 2 },
      { translateY: y.get() - h / 2 },
      { rotate: `${rotation.get()}rad` },
      { scale: scale.get() / BASE },
    ],
  }));

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View style={[styles.sticker, { width: w, height: h }, style]}>
        <StickerImage id={sticker.id} width={w} height={h} />
        {selected && (
          <>
            <View pointerEvents="none" style={styles.selection} />
            <Pressable hitSlop={10} onPress={onRemove} style={styles.remove}>
              <Icon name="close" size={14} color="#fff" />
            </Pressable>
          </>
        )}
      </Animated.View>
    </GestureDetector>
  );
}

const styles = themedStyles(() => ({
  sticker: { position: 'absolute', left: 0, top: 0 },
  selection: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.9)',
    borderStyle: 'dashed',
    borderRadius: 8,
  },
  remove: {
    position: 'absolute',
    top: -12,
    right: -12,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: Colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
