import { Pressable, ScrollView, View } from 'react-native';
import { Image } from 'expo-image';

import { Colors, Radius, Spacing } from '@/constants/theme';
import type { FilterStudio } from '@/lib/filter-studio-loader';
import { FILTERS, type PhotoFilter } from '@/lib/filters';
import { AppText } from './ui';
import { themedStyles } from '@/lib/themed-styles';

const THUMB = 58;

/**
 * One small preview per filter, drawn from a downscaled copy of the photo; before a
 * photo exists (live camera), a colour swatch stands in for each filter.
 */
export function FilterStrip({
  thumbUri,
  selected,
  onSelect,
  studio,
}: {
  thumbUri: string | null;
  selected: PhotoFilter;
  onSelect: (f: PhotoFilter) => void;
  studio: FilterStudio | null;
}) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}>
      {FILTERS.map((f) => {
        const active = f.id === selected.id;
        return (
          <Pressable key={f.id} style={styles.item} onPress={() => onSelect(f)}>
            <View style={[styles.thumb, active && styles.thumbActive]}>
              {!thumbUri ? (
                <View style={[styles.swatch, { backgroundColor: f.swatch }]} />
              ) : studio ? (
                <studio.FilteredImage uri={thumbUri} size={THUMB} filter={f} />
              ) : (
                <Image source={{ uri: thumbUri }} style={{ width: THUMB, height: THUMB }} />
              )}
            </View>
            <AppText variant="caption" style={[styles.name, active && { color: Colors.accent }]}>
              {f.name}
            </AppText>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = themedStyles(() => ({
  row: { paddingHorizontal: Spacing.three, gap: Spacing.two },
  item: { alignItems: 'center', gap: Spacing.one, width: THUMB + 8 },
  thumb: {
    width: THUMB + 4,
    height: THUMB + 4,
    borderRadius: Radius.sm + 2,
    borderWidth: 2,
    borderColor: 'transparent',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbActive: { borderColor: Colors.accent },
  swatch: { width: THUMB - 14, height: THUMB - 14, borderRadius: (THUMB - 14) / 2 },
  name: { fontSize: 11, color: Colors.textSecondary },
}));
