/** The animated frames a PicCap Up member can put around their moments (app: constants/frames.ts). */
export const UP_FRAMES = [
  'gold',
  'rainbow',
  'neon-pink',
  'neon-blue',
  'fire',
  'ice',
  'sakura',
  'tet',
  'christmas',
  'halloween',
  'valentine',
  'ocean',
  'forest',
  'galaxy',
  'sunset',
  'candy',
  'kitty',
  'music',
  'diamond',
  'thunder',
  // Special: a creature running around the frame.
  'dragon',
  'snake',
  'phoenix',
  'koi',
  'train',
  'cat-mouse',
  'unicorn',
  'shark',
  'rocket',
  'bee',
  'butterfly',
] as const;

export type UpFrame = (typeof UP_FRAMES)[number];

/** Besides the ready-made ones: their own design, or no frame at all. */
export const FRAME_CHOICES = [...UP_FRAMES, 'custom', 'none'] as const;
export type FrameChoice = (typeof FRAME_CHOICES)[number];
export const DEFAULT_UP_FRAME: UpFrame = 'gold';
