/**
 * Draws a photobooth: the background, the card, each photo (with its own filter and
 * stickers), and the date label. The same function paints the on-screen preview and
 * the 1080px picture that gets sent. Only loaded through filter-studio.
 */
import {
  Canvas,
  ClipOp,
  matchFont,
  PaintStyle,
  Picture,
  Skia,
  TileMode,
  vec,
  type SkCanvas,
  type SkImage,
  type SkRect,
} from '@shopify/react-native-skia';
import { useEffect, useMemo, useState } from 'react';
import { Platform } from 'react-native';

import type { PhotoFilter } from '@/lib/filters';
import {
  POLAROID_PAD,
  boothLabel,
  type BoothLayout,
  type BoothTheme,
  type Box,
} from '@/lib/photobooth';
import { STICKERS_BY_ID } from '@/lib/stickers';
import type { PlacedSticker } from '@/lib/types';
import { drawShotInto, encodeSurface, loadImage, makeSurface, stickerSvg } from './skia-draw';

/** One photo for the booth: where it is, and what was set for it. */
export interface BoothShot {
  uri: string;
  filter: PhotoFilter;
  stickers: PlacedSticker[];
}

const EXPORT_SIZE = 1080;

const paint = (color: string, alpha = 1) => {
  const p = Skia.Paint();
  p.setColor(Skia.Color(color));
  p.setAlphaf(alpha);
  p.setAntiAlias(true);
  return p;
};

const rect = (b: Box, S: number) => Skia.XYWHRect(b.x * S, b.y * S, b.w * S, b.h * S);

function drawBackground(c: SkCanvas, S: number, theme: BoothTheme) {
  const all = Skia.XYWHRect(0, 0, S, S);
  const bg = theme.background;
  switch (bg.kind) {
    case 'solid':
      c.drawRect(all, paint(bg.color));
      break;
    case 'gradient': {
      const p = Skia.Paint();
      p.setShader(
        Skia.Shader.MakeLinearGradient(
          vec(0, 0),
          vec(S, S),
          bg.colors.map((x) => Skia.Color(x)),
          null,
          TileMode.Clamp,
        ),
      );
      c.drawRect(all, p);
      break;
    }
    case 'dots': {
      c.drawRect(all, paint(bg.color));
      const step = S / 14;
      const dot = paint(bg.dot);
      for (let row = 0; row < 15; row++)
        for (let col = 0; col < 15; col++)
          c.drawCircle(col * step + (row % 2 ? step / 2 : 0), row * step, S * 0.012, dot);
      break;
    }
    case 'stripes': {
      c.drawRect(all, paint(bg.a));
      const step = S / 16;
      const b = paint(bg.b);
      // Diagonal candy stripes.
      c.save();
      c.rotate(-30, S / 2, S / 2);
      for (let x = -S; x < S * 2; x += step * 2) c.drawRect(Skia.XYWHRect(x, -S, step, S * 3), b);
      c.restore();
      break;
    }
    case 'checker': {
      c.drawRect(all, paint(bg.a));
      const step = S / 12;
      const b = paint(bg.b);
      for (let row = 0; row < 12; row++)
        for (let col = row % 2; col < 12; col += 2)
          c.drawRect(Skia.XYWHRect(col * step, row * step, step, step), b);
      break;
    }
  }
}

/** A soft drop shadow, then the card, as a rounded rectangle. */
function drawCard(c: SkCanvas, S: number, box: Box, r: number, color: string) {
  const shadow = Skia.XYWHRect(box.x * S, box.y * S + S * 0.008, box.w * S, box.h * S);
  c.drawRRect(Skia.RRectXY(shadow, r * S, r * S), paint('#000000', 0.18));
  c.drawRRect(Skia.RRectXY(rect(box, S), r * S, r * S), paint(color));
}

/** Film holes down both sides of the card. */
function drawSprockets(c: SkCanvas, S: number, card: Box, color: string) {
  const w = S * 0.014;
  const h = S * 0.022;
  const gap = S * 0.018;
  const p = paint(color, 0.9);
  const inset = Math.min(card.w * S * 0.012, S * 0.008) + S * 0.004;
  for (let y = card.y * S + gap; y + h < (card.y + card.h) * S - gap / 2; y += h + gap) {
    for (const x of [card.x * S + inset, (card.x + card.w) * S - inset - w]) {
      c.drawRRect(Skia.RRectXY(Skia.XYWHRect(x, y, w, h), w * 0.3, w * 0.3), p);
    }
  }
}

function drawLabel(c: SkCanvas, S: number, box: Box, text: string, color: string) {
  let font;
  try {
    font = matchFont({
      fontFamily: Platform.select({ ios: 'Helvetica', default: 'sans-serif' }),
      fontSize: Math.round(S * 0.03),
      fontWeight: 'bold',
    });
  } catch {
    return; // No system fonts (web without CanvasKit fonts): the label is skipped.
  }
  const width = font.measureText(text).width;
  const x = box.x * S + (box.w * S - width) / 2;
  const y = box.y * S + box.h * S * 0.65;
  c.drawText(text, x, y, paint(color), font);
}

/** Where a photo would go, before one is picked for it. */
function drawEmptySlot(c: SkCanvas, dest: SkRect, radius: number, theme: BoothTheme) {
  const rr = Skia.RRectXY(dest, radius, radius);
  c.drawRRect(rr, paint(theme.text, 0.12));
  const stroke = paint(theme.text, 0.45);
  stroke.setStyle(PaintStyle.Stroke);
  stroke.setStrokeWidth(Math.max(1.5, dest.width * 0.012));
  c.drawRRect(rr, stroke);
  // A small "+" in the middle.
  const cx = dest.x + dest.width / 2;
  const cy = dest.y + dest.height / 2;
  const arm = Math.min(dest.width, dest.height) * 0.08;
  c.drawLine(cx - arm, cy, cx + arm, cy, stroke);
  c.drawLine(cx, cy - arm, cx, cy + arm, stroke);
}

/** Stickers placed as fractions of the whole square (the theme's or your own). */
function drawFreeStickers(c: SkCanvas, S: number, stickers: PlacedSticker[]) {
  for (const st of stickers) {
    const def = STICKERS_BY_ID.get(st.id);
    const svgDom = stickerSvg(st.id);
    if (!def || !svgDom) continue;
    const sw = st.scale * S;
    const sh = sw * def.aspect;
    c.save();
    c.translate(st.x * S, st.y * S);
    c.rotate((st.rotation * 180) / Math.PI, 0, 0);
    c.translate(-sw / 2, -sh / 2);
    c.drawSvg(svgDom, sw, sh);
    c.restore();
  }
}

/**
 * Paints the whole booth on `c`, `S` pixels square. Each slot gets the next photo;
 * slots left over show as empty, so no photo is repeated.
 */
export function drawBooth(
  c: SkCanvas,
  S: number,
  images: { image: SkImage; shot: BoothShot }[],
  layout: BoothLayout,
  theme: BoothTheme,
  label: string,
  stickers: PlacedSticker[] = [],
) {
  drawBackground(c, S, theme);
  if (layout.card) {
    drawCard(c, S, layout.card, layout.card.r, theme.card);
    if (theme.sprockets) drawSprockets(c, S, layout.card, theme.sprockets);
  }

  layout.slots.forEach((slot, i) => {
    const photo = images[i];
    const dest = rect(slot, S);
    if (slot.polaroid) {
      const frame: Box = {
        x: slot.x - POLAROID_PAD.side,
        y: slot.y - POLAROID_PAD.top,
        w: slot.w + POLAROID_PAD.side * 2,
        h: slot.h + POLAROID_PAD.top + POLAROID_PAD.bottom,
      };
      c.save();
      c.rotate(slot.polaroid.rotate, (frame.x + frame.w / 2) * S, (frame.y + frame.h / 2) * S);
      drawCard(c, S, frame, 0.008, theme.card);
      if (photo) drawShotInto(c, photo.image, dest, photo.shot.filter, photo.shot.stickers, 0);
      else drawEmptySlot(c, dest, 0, theme);
      c.restore();
    } else if (photo) {
      drawShotInto(c, photo.image, dest, photo.shot.filter, photo.shot.stickers, slot.r * S);
    } else {
      drawEmptySlot(c, dest, slot.r * S, theme);
    }
  });

  drawLabel(c, S, layout.label, label, theme.text);
  // Decorations ride on the border, over the card and photo edges; your own stickers
  // go on top of everything.
  drawFreeStickers(c, S, theme.decor ?? []);
  drawFreeStickers(c, S, stickers);
}

function useBoothImages(shots: BoothShot[]) {
  const [images, setImages] = useState<{ image: SkImage; shot: BoothShot }[]>([]);
  const key = shots.map((s) => s.uri).join('|');
  useEffect(() => {
    let alive = true;
    Promise.all(shots.map(async (shot) => ({ image: await loadImage(shot.uri), shot })))
      .then((list) => alive && setImages(list))
      .catch(() => alive && setImages([]));
    return () => {
      alive = false;
    };
    // `key` stands for the photos; their edits are read when drawing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  // Use the latest edits even when the photos themselves haven't changed; memoised so
  // the preview only redraws when the photos or their edits do (not on every keystroke).
  return useMemo(
    () => images.map((x, i) => ({ image: x.image, shot: shots[i] ?? x.shot })),
    [images, shots],
  );
}

/** The booth on screen, `size` points square. */
export function BoothPreview({
  shots,
  layout,
  theme,
  size,
  stickers = [],
  showStickers = true,
}: {
  shots: BoothShot[];
  layout: BoothLayout;
  theme: BoothTheme;
  size: number;
  /** Stickers you placed on the booth. */
  stickers?: PlacedSticker[];
  /** Off while they're being edited on top (the editable layer draws them then). */
  showStickers?: boolean;
}) {
  const images = useBoothImages(shots);
  const picture = useMemo(() => {
    const recorder = Skia.PictureRecorder();
    const c = recorder.beginRecording(Skia.XYWHRect(0, 0, size, size));
    drawBooth(c, size, images, layout, theme, boothLabel(), showStickers ? stickers : []);
    return recorder.finishRecordingAsPicture();
  }, [images, layout, theme, size, stickers, showStickers]);
  return (
    <Canvas style={{ width: size, height: size }}>
      <Picture picture={picture} />
    </Canvas>
  );
}

/** The booth as a 1080px JPEG, ready to upload. */
export async function renderBooth(
  shots: BoothShot[],
  layout: BoothLayout,
  theme: BoothTheme,
  stickers: PlacedSticker[] = [],
): Promise<string> {
  const images = await Promise.all(
    shots.map(async (shot) => ({ image: await loadImage(shot.uri), shot })),
  );
  const surface = makeSurface(EXPORT_SIZE, EXPORT_SIZE);
  const canvas = surface.getCanvas();
  canvas.clipRect(Skia.XYWHRect(0, 0, EXPORT_SIZE, EXPORT_SIZE), ClipOp.Intersect, true);
  drawBooth(canvas, EXPORT_SIZE, images, layout, theme, boothLabel(), stickers);
  return encodeSurface(surface, 'booth');
}
