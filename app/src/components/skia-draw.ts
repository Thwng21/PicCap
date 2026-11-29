/**
 * Drawing shared by every Skia picture the app makes: a photo with its filter and
 * stickers, and turning a surface into a file to upload. Only loaded through
 * filter-studio (web needs CanvasKit first, see lib/filter-studio-loader).
 */
import {
  BlendMode as SkBlendMode,
  ClipOp,
  ImageFormat,
  Skia,
  TileMode,
  vec,
  type SkCanvas,
  type SkImage,
  type SkRect,
  type SkSurface,
  type SkSVG,
} from '@shopify/react-native-skia';
import { Platform } from 'react-native';

import { VIGNETTE_START, type BlendMode, type PhotoFilter } from '@/lib/filters';
import { STICKERS_BY_ID } from '@/lib/stickers';
import type { PlacedSticker } from '@/lib/types';

const svgCache = new Map<string, SkSVG | null>();

/** Each sticker's SVG is parsed once. */
export function stickerSvg(id: string): SkSVG | null {
  if (!svgCache.has(id)) {
    const def = STICKERS_BY_ID.get(id);
    svgCache.set(id, def ? Skia.SVG.MakeFromString(def.svg) : null);
  }
  return svgCache.get(id) ?? null;
}

export const vignetteColors = (strength: number) => ['transparent', `rgba(0,0,0,${strength})`];

/** Centre to corner: CSS's `farthest-corner`, so it matches the live overlay. */
export const vignetteRadius = (w: number, h: number) => Math.hypot(w, h) / 2;

/** Our blend names (CSS's) to Skia's, for the declarative canvas. */
export const SKIA_BLEND = {
  multiply: 'multiply',
  screen: 'screen',
  overlay: 'overlay',
  'soft-light': 'softLight',
  lighten: 'lighten',
  darken: 'darken',
  saturation: 'saturation',
  color: 'color',
} as const satisfies Record<BlendMode, string>;

const BLEND_ENUM: Record<BlendMode, SkBlendMode> = {
  multiply: SkBlendMode.Multiply,
  screen: SkBlendMode.Screen,
  overlay: SkBlendMode.Overlay,
  'soft-light': SkBlendMode.SoftLight,
  lighten: SkBlendMode.Lighten,
  darken: SkBlendMode.Darken,
  saturation: SkBlendMode.Saturation,
  color: SkBlendMode.Color,
};

export async function loadImage(uri: string): Promise<SkImage> {
  const image = Skia.Image.MakeImageFromEncoded(await Skia.Data.fromURI(uri));
  if (!image) throw new Error('Không đọc được ảnh');
  return image;
}

/**
 * Draws a photo into `dest` the way it looks on screen: cropped to fill (centred),
 * then its filter layers, vignette and stickers. Everything stays inside `dest`.
 * Stickers are placed as fractions of the photo, so they follow the crop.
 */
export function drawShotInto(
  canvas: SkCanvas,
  image: SkImage,
  dest: SkRect,
  filter: PhotoFilter,
  stickers: PlacedSticker[],
  cornerRadius = 0,
  /** Crops further into the centre, like the camera's zoom (1 = none). */
  zoom = 1,
) {
  const iw = image.width();
  const ih = image.height();
  const scale = Math.max(dest.width / iw, dest.height / ih) * Math.max(1, zoom);
  const srcW = dest.width / scale;
  const srcH = dest.height / scale;
  const srcX = (iw - srcW) / 2;
  const srcY = (ih - srcH) / 2;

  canvas.save();
  canvas.clipRRect(Skia.RRectXY(dest, cornerRadius, cornerRadius), ClipOp.Intersect, true);
  canvas.drawImageRect(image, Skia.XYWHRect(srcX, srcY, srcW, srcH), dest, Skia.Paint());

  // The same layers, blend modes and opacities as the live camera overlay.
  for (const layer of filter.layers) {
    const paint = Skia.Paint();
    paint.setColor(Skia.Color(layer.color));
    paint.setAlphaf(layer.opacity);
    paint.setBlendMode(BLEND_ENUM[layer.blend]);
    canvas.drawRect(dest, paint);
  }
  if (filter.vignette) {
    const shade = Skia.Paint();
    shade.setShader(
      Skia.Shader.MakeRadialGradient(
        vec(dest.x + dest.width / 2, dest.y + dest.height / 2),
        vignetteRadius(dest.width, dest.height),
        vignetteColors(filter.vignette).map((c) => Skia.Color(c)),
        [VIGNETTE_START, 1],
        TileMode.Clamp,
      ),
    );
    canvas.drawRect(dest, shade);
  }

  for (const st of stickers) {
    const def = STICKERS_BY_ID.get(st.id);
    const svgDom = stickerSvg(st.id);
    if (!def || !svgDom) continue;
    const sw = st.scale * iw * scale;
    const sh = sw * def.aspect;
    canvas.save();
    canvas.translate(dest.x + (st.x * iw - srcX) * scale, dest.y + (st.y * ih - srcY) * scale);
    canvas.rotate((st.rotation * 180) / Math.PI, 0, 0);
    canvas.translate(-sw / 2, -sh / 2);
    canvas.drawSvg(svgDom, sw, sh);
    canvas.restore();
  }
  canvas.restore();
}

/**
 * A finished surface as something the uploader takes: a file:// JPEG on devices,
 * a data: URL on web.
 */
export async function encodeSurface(surface: SkSurface, name: string): Promise<string> {
  surface.flush();
  const snapshot = surface.makeImageSnapshot();
  // GPU-backed snapshots must be copied to the CPU before encoding.
  const encodable = snapshot.makeNonTextureImage() ?? snapshot;
  const base64 = encodable.encodeToBase64(ImageFormat.JPEG, 88);
  if (Platform.OS === 'web') return `data:image/jpeg;base64,${base64}`;
  const { File, Paths } = await import('expo-file-system');
  const file = new File(Paths.cache, `piccap-${name}-${Date.now()}.jpg`);
  await file.write(base64, { encoding: 'base64' });
  return file.uri;
}

export function makeSurface(w: number, h: number): SkSurface {
  const surface = Skia.Surface.MakeOffscreen(w, h) ?? Skia.Surface.Make(w, h);
  if (!surface) throw new Error('Không tạo được vùng vẽ');
  return surface;
}
