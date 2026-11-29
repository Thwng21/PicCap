/**
 * Everything that touches Skia lives here, so web can load CanvasKit before this
 * module runs (see lib/filter-studio-loader).
 */
import {
  AlphaType,
  Canvas,
  ColorType,
  Image as SkiaImage,
  Path,
  Picture,
  Rect,
  RadialGradient,
  Skia,
  useImage,
  vec,
} from '@shopify/react-native-skia';
import { useMemo } from 'react';
import type { SharedValue } from 'react-native-reanimated';

import { VIGNETTE_START, type PhotoFilter } from '@/lib/filters';
import { paletteFromRgba } from '@/lib/palette';
import type { PlacedSticker } from '@/lib/types';
import {
  drawShotInto,
  encodeSurface,
  loadImage,
  makeSurface,
  SKIA_BLEND,
  vignetteColors,
  vignetteRadius,
} from './skia-draw';

export { BoothPreview, renderBooth } from './photobooth-studio';

/**
 * One small camera frame (base64 JPEG) drawn with a filter, exactly as the photo will
 * be once taken: the live preview while a filter is on (see camera-composer).
 */
export function LiveFrame({
  base64,
  size,
  filter,
  zoom,
}: {
  base64: string;
  size: number;
  filter: PhotoFilter;
  zoom: number;
}) {
  const image = useMemo(
    () => Skia.Image.MakeImageFromEncoded(Skia.Data.fromBase64(base64)),
    [base64],
  );
  const picture = useMemo(() => {
    const recorder = Skia.PictureRecorder();
    const canvas = recorder.beginRecording(Skia.XYWHRect(0, 0, size, size));
    if (image) drawShotInto(canvas, image, Skia.XYWHRect(0, 0, size, size), filter, [], 0, zoom);
    return recorder.finishRecordingAsPicture();
  }, [image, size, filter, zoom]);
  return (
    <Canvas style={{ width: size, height: size }} pointerEvents="none">
      <Picture picture={picture} />
    </Canvas>
  );
}

/**
 * The recording progress line running round the frame, like Locket's.
 * `progress` goes 0 → 1 over the recording.
 */
export function ProgressRing({
  size,
  radius,
  stroke,
  color,
  progress,
}: {
  size: number;
  radius: number;
  stroke: number;
  color: string;
  progress: SharedValue<number>;
}) {
  const inset = stroke / 2;
  // Start at the top centre and go clockwise round the rounded square, like a clock hand.
  const r = radius - inset;
  const s = size - inset;
  const d = [
    `M ${size / 2} ${inset}`,
    `L ${s - r} ${inset}`,
    `A ${r} ${r} 0 0 1 ${s} ${inset + r}`,
    `L ${s} ${s - r}`,
    `A ${r} ${r} 0 0 1 ${s - r} ${s}`,
    `L ${inset + r} ${s}`,
    `A ${r} ${r} 0 0 1 ${inset} ${s - r}`,
    `L ${inset} ${inset + r}`,
    `A ${r} ${r} 0 0 1 ${inset + r} ${inset}`,
    `Z`,
  ].join(' ');
  const path = Skia.Path.MakeFromSVGString(d);
  if (!path) return null;
  return (
    <Canvas style={{ width: size, height: size }} pointerEvents="none">
      <Path
        path={path}
        style="stroke"
        strokeWidth={stroke}
        strokeCap="round"
        color={color}
        start={0}
        end={progress}
      />
    </Canvas>
  );
}

/** The photo drawn with a filter, filling a `size` x `size` square. */
export function FilteredImage({
  uri,
  size,
  filter,
}: {
  uri: string;
  size: number;
  filter: PhotoFilter;
}) {
  const image = useImage(uri);
  return (
    <Canvas style={{ width: size, height: size }}>
      {image && (
        <>
          <SkiaImage image={image} x={0} y={0} width={size} height={size} fit="cover" />
          {filter.layers.map((layer, i) => (
            <Rect
              key={i}
              x={0}
              y={0}
              width={size}
              height={size}
              color={layer.color}
              opacity={layer.opacity}
              blendMode={SKIA_BLEND[layer.blend]}
            />
          ))}
          {!!filter.vignette && (
            <Rect x={0} y={0} width={size} height={size}>
              <RadialGradient
                c={vec(size / 2, size / 2)}
                r={vignetteRadius(size, size)}
                colors={vignetteColors(filter.vignette)}
                positions={[VIGNETTE_START, 1]}
              />
            </Rect>
          )}
        </>
      )}
    </Canvas>
  );
}

/**
 * Renders the photo with the filter at full resolution and returns something
 * the uploader takes: a file:// JPEG on devices, a data: URL on web.
 */
export async function renderFiltered(
  uri: string,
  filter: PhotoFilter,
  stickers: PlacedSticker[] = [],
): Promise<string> {
  const source = await loadImage(uri);
  const w = source.width();
  const h = source.height();
  const surface = makeSurface(w, h);
  drawShotInto(surface.getCanvas(), source, Skia.XYWHRect(0, 0, w, h), filter, stickers);
  return encodeSurface(surface, 'filtered');
}

/** The photo's main colours (best given a small thumbnail: every pixel is read). */
export async function extractPalette(uri: string, count = 5): Promise<string[]> {
  const image = Skia.Image.MakeImageFromEncoded(await Skia.Data.fromURI(uri));
  if (!image) return [];
  const pixels = image.readPixels(0, 0, {
    width: image.width(),
    height: image.height(),
    colorType: ColorType.RGBA_8888,
    alphaType: AlphaType.Unpremul,
  });
  if (!pixels || pixels instanceof Float32Array) return [];
  return paletteFromRgba(pixels, count);
}
