import { FlipType, ImageManipulator, SaveFormat } from 'expo-image-manipulator';

/**
 * Crops the photo to a centred square and shrinks it to 1080px JPEG, ready to upload.
 *
 * `zoom` keeps only the centre 1/zoom of the square, the way the preview shows it.
 * `mirror` flips it left-to-right. Front-camera previews are mirrored on every platform,
 * but the captured file is not, so selfies are flipped here to look like the preview.
 */
export async function toSquareJpeg(
  uri: string,
  width: number,
  height: number,
  { mirror = false, zoom = 1 }: { mirror?: boolean; zoom?: number } = {},
): Promise<string> {
  // Zoom is a centred crop, matching the scaled-up preview.
  const side = Math.round(Math.min(width, height) / Math.max(1, zoom));
  const ctx = ImageManipulator.manipulate(uri);
  ctx.crop({
    originX: Math.round((width - side) / 2),
    originY: Math.round((height - side) / 2),
    width: side,
    height: side,
  });
  if (side > 1080) ctx.resize({ width: 1080, height: 1080 });
  if (mirror) ctx.flip(FlipType.Horizontal);
  const rendered = await ctx.renderAsync();
  const saved = await rendered.saveAsync({
    format: SaveFormat.JPEG,
    compress: 0.82,
  });
  return saved.uri;
}

/** A photo for the chat: at most 1600px on its long side, as JPEG. */
export async function toChatJpeg(uri: string, width: number, height: number): Promise<string> {
  const ctx = ImageManipulator.manipulate(uri);
  const long = Math.max(width, height);
  if (long > 1600)
    ctx.resize(
      width >= height
        ? { width: 1600, height: Math.round((height / width) * 1600) }
        : { width: Math.round((width / height) * 1600), height: 1600 },
    );
  const rendered = await ctx.renderAsync();
  const saved = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 0.85 });
  return saved.uri;
}

/** A small copy for filter thumbnails, so each preview decodes a tiny image. */
export async function makeThumb(uri: string, size = 160): Promise<string> {
  const rendered = await ImageManipulator.manipulate(uri)
    .resize({ width: size, height: size })
    .renderAsync();
  const saved = await rendered.saveAsync({
    format: SaveFormat.JPEG,
    compress: 0.7,
  });
  return saved.uri;
}
