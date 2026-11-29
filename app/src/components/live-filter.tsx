import { StyleSheet, View } from 'react-native';

import { vignetteGradient, type PhotoFilter } from '@/lib/filters';

/**
 * Draws a filter over whatever is underneath (the live camera, or a video) with
 * blend-mode views; Skia draws the same layers into photos (see filter-studio).
 * The parent must isolate the blend (`isolation: 'isolate'`) so it mixes with the
 * picture only.
 */
export function LiveFilter({ filter }: { filter: PhotoFilter }) {
  if (filter.layers.length === 0 && !filter.vignette) return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {filter.layers.map((layer, i) => (
        <View
          key={i}
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: layer.color, opacity: layer.opacity, mixBlendMode: layer.blend },
          ]}
        />
      ))}
      {!!filter.vignette && (
        <View
          style={[StyleSheet.absoluteFill, { backgroundImage: vignetteGradient(filter.vignette) }]}
        />
      )}
    </View>
  );
}
