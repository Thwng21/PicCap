import { Pressable, ScrollView, View, useWindowDimensions } from 'react-native';

import { Colors, Radius, Spacing } from '@/constants/theme';
import { BOOTH_LAYOUTS, BOOTH_THEMES, type BoothLayout, type BoothTheme } from '@/lib/photobooth';
import { STICKERS_BY_ID } from '@/lib/stickers';
import { Icon } from './icon';
import { StickerImage } from './sticker-layer';
import { AppText } from './ui';
import { themedStyles } from '@/lib/themed-styles';

const MINI = 44;

/**
 * Under a photobooth: the layout (each drawn small from its own numbers) and the
 * background / border theme.
 */
export function BoothPickers({
  layout,
  theme,
  onLayout,
  onTheme,
}: {
  layout: BoothLayout;
  theme: BoothTheme;
  onLayout: (l: BoothLayout) => void;
  onTheme: (t: BoothTheme) => void;
}) {
  const { width } = useWindowDimensions();
  // Four tiles a row, across the editor's width.
  const tile = Math.floor((Math.min(width, 560) - Spacing.three * 2 - Spacing.two * 3) / 4);
  return (
    <View style={{ gap: Spacing.three, width: '100%' }}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}>
        {BOOTH_LAYOUTS.map((l) => {
          const active = l.id === layout.id;
          return (
            <Pressable key={l.id} onPress={() => onLayout(l)} style={styles.item}>
              <View
                style={[styles.mini, active && styles.active, { backgroundColor: miniBg(theme) }]}>
                {l.card && (
                  <View
                    style={[
                      styles.abs,
                      box(l.card),
                      { backgroundColor: theme.card, borderRadius: l.card.r * MINI },
                    ]}
                  />
                )}
                {l.slots.map((s, i) => (
                  <View
                    key={i}
                    style={[
                      styles.abs,
                      box(s),
                      styles.slot,
                      s.polaroid && {
                        borderWidth: 1.5,
                        borderBottomWidth: 4,
                        borderColor: theme.card,
                        transform: [{ rotate: `${s.polaroid.rotate}deg` }],
                      },
                    ]}
                  />
                ))}
              </View>
              <AppText style={[styles.name, active && { color: Colors.accent }]} numberOfLines={1}>
                {l.name} · {l.slots.length}
              </AppText>
            </Pressable>
          );
        })}
      </ScrollView>
      <AppText variant="caption" style={styles.gridTitle}>
        KIỂU VIỀN
      </AppText>
      {/* Border styles as a grid: each tile is a small preview with its decorations. */}
      <View style={styles.grid}>
        {BOOTH_THEMES.map((t) => {
          const active = t.id === theme.id;
          return (
            <Pressable
              key={t.id}
              onPress={() => onTheme(t)}
              style={({ pressed }) => [{ width: tile }, pressed && { opacity: 0.8 }]}>
              <View
                style={[
                  styles.tile,
                  { width: tile, height: tile },
                  tileBackground(t),
                  active && styles.tileActive,
                ]}>
                <View
                  style={[
                    styles.tileCard,
                    {
                      backgroundColor: t.card,
                      left: tile * 0.14,
                      top: tile * 0.14,
                      width: tile * 0.72,
                      height: tile * 0.72,
                    },
                  ]}
                />
                {t.sprockets && (
                  <>
                    <View
                      style={[styles.sprockets, { left: tile * 0.17, borderColor: t.sprockets }]}
                    />
                    <View
                      style={[styles.sprockets, { right: tile * 0.17, borderColor: t.sprockets }]}
                    />
                  </>
                )}
                {t.decor?.map((d, i) => {
                  const w = d.scale * tile;
                  const h = w * (STICKERS_BY_ID.get(d.id)?.aspect ?? 1);
                  return (
                    <View
                      key={i}
                      style={{
                        position: 'absolute',
                        left: d.x * tile - w / 2,
                        top: d.y * tile - h / 2,
                        transform: [{ rotate: `${d.rotation}rad` }],
                      }}>
                      <StickerImage id={d.id} width={w} height={h} />
                    </View>
                  );
                })}
                {active && (
                  <View style={styles.tileCheck}>
                    <Icon name="check" size={12} color="#fff" />
                  </View>
                )}
              </View>
              <AppText
                style={[styles.tileName, active && { color: Colors.accent }]}
                numberOfLines={1}>
                {t.name}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const box = (b: { x: number; y: number; w: number; h: number }) => ({
  left: b.x * MINI,
  top: b.y * MINI,
  width: b.w * MINI,
  height: b.h * MINI,
});

/** A theme's background, as far as plain views can show it. */
function tileBackground(t: BoothTheme) {
  const bg = t.background;
  if (bg.kind === 'gradient')
    return {
      backgroundColor: bg.colors[0],
      backgroundImage: `linear-gradient(135deg, ${bg.colors[0]}, ${bg.colors[1]})`,
    };
  if (bg.kind === 'stripes' || bg.kind === 'checker')
    return {
      backgroundColor: bg.a,
      backgroundImage: `linear-gradient(135deg, ${bg.a} 0%, ${bg.b} 25%, ${bg.a} 50%, ${bg.b} 75%, ${bg.a} 100%)`,
    };
  return { backgroundColor: miniBg(t) };
}

/** One colour that stands for a theme's background. */
function miniBg(t: BoothTheme): string {
  const bg = t.background;
  switch (bg.kind) {
    case 'solid':
      return bg.color;
    case 'gradient':
      return bg.colors[1];
    case 'dots':
      return bg.dot;
    case 'checker':
    case 'stripes':
      return bg.b;
  }
}

const styles = themedStyles(() => ({
  row: { paddingHorizontal: Spacing.three, gap: Spacing.two },
  item: { alignItems: 'center', gap: 4, width: MINI + 26 },
  mini: {
    width: MINI,
    height: MINI,
    borderRadius: 8,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  active: { borderColor: Colors.accent },
  abs: { position: 'absolute' },
  slot: { backgroundColor: '#8f8f9c', borderRadius: 2 },
  name: { fontSize: 11, color: Colors.textSecondary },
  gridTitle: { color: Colors.textSecondary, paddingHorizontal: Spacing.three },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
  },
  tile: {
    borderRadius: Radius.sm,
    overflow: 'hidden',
    borderWidth: 2.5,
    borderColor: 'transparent',
  },
  tileActive: { borderColor: Colors.accent },
  tileCard: { position: 'absolute', borderRadius: 4 },
  sprockets: {
    position: 'absolute',
    top: '18%',
    bottom: '18%',
    width: 0,
    borderLeftWidth: 2,
    borderStyle: 'dashed',
  },
  tileCheck: {
    position: 'absolute',
    right: 3,
    top: 3,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: Colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileName: {
    marginTop: 4,
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textSecondary,
    textAlign: 'center',
  },
}));
