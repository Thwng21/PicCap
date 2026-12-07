import {
  CameraView,
  useCameraPermissions,
  useMicrophonePermissions,
  type CameraType,
} from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { useEventListener } from 'expo';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useRef, useState, useMemo } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  useWindowDimensions,
  type ViewStyle,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  ZoomIn,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Colors, Radius, Spacing } from '@/constants/theme';
import { api } from '@/lib/api';
import { useMe } from '@/lib/auth';
import { useFilterStudio, type FilterStudio } from '@/lib/filter-studio-loader';
import { FILTERS, ORIGINAL, type PhotoFilter } from '@/lib/filters';
import { BOOTH_THEMES, layoutForCount, type BoothLayout, type BoothTheme } from '@/lib/photobooth';
import { makeThumb, toSquareJpeg } from '@/lib/image';
import { deleteTempFile } from '@/lib/image-part';
import type { StickerDef } from '@/lib/stickers';
import type { CaptionStyle, Group, Moment, PlacedSticker, Song, User } from '@/lib/types';
import { useSongPlayback } from '@/lib/music';
import { CaptionBadge } from './caption-badge';
import { PhotoboothEditor, type BoothState } from './photobooth-editor';
import { CaptionSheet } from './caption-sheet';
import { FilterStrip } from './filter-strip';
import { Icon } from './icon';
import { LatestPeek } from './latest-peek';
import { LiveFilter } from './live-filter';
import { RecipientPicker } from './recipient-picker';
import { MusicPicker } from './music-picker';
import { LyricsComposer } from './lyrics-composer';
import { VoiceComposer } from './voice-composer';
import { StickerLayer } from './sticker-layer';
import { StickerTray } from './sticker-tray';
import { AppText, Avatar, Button, IconButton } from './ui';
import { themedStyles } from '@/lib/themed-styles';

const MAX_VIDEO_SECONDS = 60;
/** Time for the camera to switch from photo to video mode before recording. */
const VIDEO_MODE_SETTLE_MS = 600;
/** Tries at starting a piece while the camera is still getting ready. */
const RECORD_ATTEMPTS = 6;
/** iOS's ultra-wide lens: the 0.5x. */
const ULTRA_WIDE = 'AVCaptureDeviceTypeBuiltInUltraWideCamera';
/** How many photos can be picked from the library at once (or added to a burst). */
const MAX_LIBRARY_PICK = 10;
/** Heights of the strips under the frame after a capture (see the styles). */
const FILTER_STRIP_HEIGHT = 84;
const SHOT_STRIP_HEIGHT = 76;
const BOOTH_ACTIONS_HEIGHT = 40;
/** How long to hold the shutter before a video starts. */
const HOLD_TO_RECORD_MS = 1500;
/** The self-timer and burst options the two small buttons cycle through. */
const TIMER_OPTIONS = [0, 10, 20, 30] as const;
const SHOT_OPTIONS = [1, 3, 5, 10] as const;
/** Seconds between photos in a burst, so you can change pose. */
const BURST_GAP = 2;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** The time now, for measuring a recording (only ever called from event handlers). */
const clockMs = () => Date.now();
/** Recording steps, in the Expo terminal: to see where a flip mid-video goes wrong. */
const recLog = (message: string) => {
  if (__DEV__) console.log(`[PicCap quay] ${message}`);
};

/**
 * On iPhone/Android, iOS's own blending of the live overlay doesn't match Skia's colours,
 * so while a filter is on the preview is built from small silent snapshots that Skia
 * filters exactly like the final photo. Browsers blend like Skia: web keeps the overlay.
 */
const EXACT_PREVIEW = Platform.OS !== 'web';
/** Width of each preview snapshot: sharp enough on screen, small enough to be quick. */
const LIVE_FRAME_WIDTH = 640;

/** One silent, small camera snapshot as base64 JPEG, with nothing left on disk. */
async function grabFrame(camera: CameraView): Promise<string> {
  const ref = await camera.takePictureAsync({ pictureRef: true, shutterSound: false });
  try {
    const rendered = await ImageManipulator.manipulate(ref)
      .resize({ width: LIVE_FRAME_WIDTH })
      .renderAsync();
    const saved = await rendered.saveAsync({
      format: SaveFormat.JPEG,
      compress: 0.7,
      base64: true,
    });
    deleteTempFile(saved.uri);
    if (!saved.base64) throw new Error('no frame');
    return saved.base64;
  } finally {
    ref.release();
  }
}

/** Space between the frame and the recording ring. */
const RING_GAP = 4;
const RING_STROKE = 4;
/**
 * expo-camera has no recorder on web, so there the browser's MediaRecorder records the
 * preview's stream. Only as MP4 (Safari; Chrome and Edge since v126), the one video
 * format PicCap's server takes; browsers that can't (Firefox) don't offer video.
 */
const WEB_VIDEO_TYPE =
  Platform.OS === 'web' && typeof MediaRecorder !== 'undefined'
    ? (['video/mp4;codecs=avc1,mp4a', 'video/mp4;codecs=avc1', 'video/mp4'].find((t) =>
        MediaRecorder.isTypeSupported(t),
      ) ?? null)
    : null;
/** Video is recorded on devices, and on web where the browser records MP4. */
const CAN_RECORD = Platform.OS !== 'web' || !!WEB_VIDEO_TYPE;
/** A phone or tablet browser (iPadOS reports itself as a Mac with a touch screen). */
const IS_MOBILE_WEB =
  Platform.OS === 'web' &&
  typeof navigator !== 'undefined' &&
  (/Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1));
/**
 * A long press in a phone browser selects text or opens the copy / save-image menu.
 * The shutter is held on purpose, so it turns both off there.
 */
const NO_CALLOUT = (
  Platform.OS === 'web'
    ? { userSelect: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none' }
    : null
) as ViewStyle | null;
/** How long a tap on the shutter waits for a paused web preview to start playing. */
const WEB_WAKE_MS = 3000;

/** What you set for one photo: in a burst, each photo keeps its own. */
export type ShotEdits = {
  filter: PhotoFilter;
  stickers: PlacedSticker[];
  caption: string;
  captionStyle: CaptionStyle;
};
export type Shot = { uri: string; thumb: string | null; edits?: ShotEdits };

type Draft =
  /** One photo, or several from a timed burst; `selected` are the ones that get sent. */
  | { kind: 'photo'; shots: Shot[]; focus: number; selected: number[] }
  /** `pieces`: the recording's parts, one per camera flip, joined on the server. */
  | { kind: 'video'; uri: string; pieces: string[]; durationMs: number };

/** "2" → "2", 2.4 → "2.4". */
const formatZoom = (z: number) => (Number.isInteger(z) ? `${z}` : z.toFixed(1));

const haptic = (style = Haptics.ImpactFeedbackStyle.Medium) => {
  if (Platform.OS !== 'web') void Haptics.impactAsync(style);
};

/**
 * The first page of the home screen: the live camera with filters, stickers and zoom.
 * Tap the shutter for a photo, hold it to record up to a minute of video.
 */
export function CameraComposer({
  width: columnWidth,
  height,
  active,
  friends,
  groups = [],
  defaultGroupId,
  incoming,
  unread,
  onDraftChange,
  onStickerDrag,
  latest,
  onOpenFeed,
}: {
  /** The column's width when it isn't the whole screen (the laptop layout). */
  width?: number;
  /** The page's full height. */
  height: number;
  /** False when the user has scrolled to the feed: the camera pauses. */
  active: boolean;
  friends: User[];
  /** My groups, offered next to friends under "Gửi tới". */
  groups?: Group[];
  /** Picked for you when the feed is showing this group. */
  defaultGroupId?: string;
  incoming: number;
  unread: number;
  /** True while a photo or video is waiting to be sent (the page stops scrolling). */
  onDraftChange: (hasDraft: boolean) => void;
  onStickerDrag: (dragging: boolean) => void;
  /** The newest moment, shown small under the shutter. */
  latest: Moment | null;
  /** Scrolls down to the moments. */
  onOpenFeed: () => void;
}) {
  const me = useMe();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const width = columnWidth ?? window.width;
  // As wide as the screen allows (a thin margin plus room for the recording ring),
  // capped by height on short phones and on tablets.
  const fullSize = Math.min(width - RING_GAP * 2, height * 0.58, 660);

  const camera = useRef<CameraView>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [micPermission, requestMicPermission] = useMicrophonePermissions();
  // Laptops only have a front (user-facing) webcam: start there on desktop web, so the
  // preview is a mirror like any webcam app and the photo comes out the same way round.
  // Phones in a browser start on the back camera, like the app.
  const [facing, setFacing] = useState<CameraType>(
    Platform.OS === 'web' && !IS_MOBILE_WEB ? 'front' : 'back',
  );
  const [flash, setFlash] = useState(false);
  const [ready, setReadyState] = useState(false);
  /** The same as `ready`, for code that awaits and would otherwise see an old render's value. */
  const readyRef = useRef(false);
  const setReady = (value: boolean) => {
    readyRef.current = value;
    setReadyState(value);
  };

  const [draft, setDraftState] = useState<Draft | null>(null);
  /** The height of the column holding the frame, measured, to fit what's under it. */
  const [centerHeight, setCenterHeight] = useState(0);
  const burst = draft?.kind === 'photo' && draft.shots.length > 1;
  /**
   * Photobooth (bursts only): the picked photos combined into one picture, in a
   * layout and theme. While it's on, the caption is the booth's own.
   */
  const [booth, setBooth] = useState<{
    layout: BoothLayout;
    theme: BoothTheme;
    /** Until you pick a layout, it follows how many photos are ticked. */
    auto: boolean;
  } | null>(null);
  /**
   * After a capture the send row, filter strip (photos) and burst strip sit under the
   * frame; when they don't all fit, the frame gives way so none of them get covered.
   */
  const underFrame =
    RING_GAP * 2 +
    Spacing.three +
    84 +
    (draft?.kind === 'photo'
      ? booth
        ? BOOTH_ACTIONS_HEIGHT + Spacing.three
        : FILTER_STRIP_HEIGHT + SHOT_STRIP_HEIGHT + Spacing.three * 2
      : 0);
  const size =
    draft && centerHeight > 0
      ? Math.max(180, Math.min(fullSize, centerHeight - underFrame))
      : fullSize;
  const [caption, setCaption] = useState('');
  /** What the caption is (typed, place, weather…), its icon and its animation. */
  const [captionStyle, setCaptionStyle] = useState<CaptionStyle>({ kind: 'text' });
  const [editingCaption, setEditingCaption] = useState(false);
  const [captionSheet, setCaptionSheet] = useState(false);
  const [recipients, setRecipients] = useState<string[]>([]);
  /** Groups to post into instead (one moment each); empty: friends as above. */
  const [groupTargets, setGroupTargets] = useState<string[]>([]);
  /** The song that plays over the moment; you hear it while the draft is open. */
  const [song, setSong] = useState<Song | null>(null);
  const [musicOpen, setMusicOpen] = useState(false);
  /** Posting a song with no photo (its lyrics run in the frame). */
  const [lyricsOpen, setLyricsOpen] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const studio = useFilterStudio();
  // Hear the picked song over the draft (the picker plays its own previews meanwhile).
  useSongPlayback(song, !!draft && active && !musicOpen);

  function setDraft(d: Draft | null) {
    setDraftState(d);
  }

  // ── Filters ───────────────────────────────────────────────────────────
  const [filter, setFilter] = useState<PhotoFilter>(ORIGINAL);
  const [nameKey, setNameKey] = useState(0);
  const [hiddenKey, setHiddenKey] = useState(0);
  const nameVisible = nameKey !== hiddenKey;
  useEffect(() => {
    if (!nameKey) return;
    const t = setTimeout(() => setHiddenKey(nameKey), 900);
    return () => clearTimeout(t);
  }, [nameKey]);

  function chooseFilter(f: PhotoFilter) {
    if (f.id === filter.id) return;
    haptic(Haptics.ImpactFeedbackStyle.Light);
    // Coming from "Gốc" the last snapshot is stale: wait for a fresh one.
    if (filter.id === ORIGINAL.id) setFrameEpoch((n) => n + 1);
    setFilter(f);
    setNameKey((k) => k + 1);
  }

  function stepFilter(dir: 1 | -1) {
    const i = FILTERS.findIndex((f) => f.id === filter.id);
    chooseFilter(FILTERS[(i + dir + FILTERS.length) % FILTERS.length]);
  }

  // ── Stickers ──────────────────────────────────────────────────────────
  const [stickers, setStickers] = useState<PlacedSticker[]>([]);
  const [selectedSticker, setSelectedSticker] = useState<number | null>(null);
  const [trayOpen, setTrayOpen] = useState(false);

  function addSticker(def: StickerDef) {
    setTrayOpen(false);
    haptic(Haptics.ImpactFeedbackStyle.Light);
    setStickers((list) => {
      setSelectedSticker(list.length);
      return [...list, { id: def.id, x: 0.5, y: def.y, scale: def.scale, rotation: 0 }];
    });
  }

  /** Bumped to throw away the last snapshot (camera flipped, filter turned on). */
  const [frameEpoch, setFrameEpoch] = useState(0);

  // ── Zoom ──────────────────────────────────────────────────────────────
  // 0.5x is the iPhone's real ultra-wide lens. From 1x up, zoom is a centred crop of
  // the main lens, so the preview and the photo always match. `zoom` is what's shown
  // (0.5, 1, 2.4…); `zoomValue` is the crop applied to the current lens.
  /** Whether the back camera has an ultra-wide lens (iPhone 11 and later). */
  const [hasUltraWide, setHasUltraWide] = useState(false);
  const [lens, setLens] = useState<'wide' | 'ultra'>('wide');
  const lensFactor = lens === 'ultra' ? 0.5 : 1;
  const canUltraWide = hasUltraWide && facing === 'back';
  const zoomLevels = facing === 'back' ? [...(canUltraWide ? [0.5] : []), 1, 2, 5] : [1, 2];
  const maxZoom = zoomLevels[zoomLevels.length - 1];
  const [zoom, setZoomState] = useState(1);
  const zoomValue = useSharedValue(1);
  const pinchStart = useSharedValue(1);
  const pinchScale = useSharedValue(1);
  const previewStyle = useAnimatedStyle(() => ({ transform: [{ scale: zoomValue.get() }] }));

  function setZoom(z: number, animate = true) {
    const ultra = canUltraWide && z < 1;
    const crop = ultra ? Math.max(1, z / 0.5) : Math.min(maxZoom, Math.max(1, z));
    if ((ultra ? 'ultra' : 'wide') !== lens) {
      // Changing lenses restarts the camera: jump, don't animate, and drop old snapshots.
      setLens(ultra ? 'ultra' : 'wide');
      setFrameEpoch((n) => n + 1);
      animate = false;
    }
    setZoomState(ultra ? crop * 0.5 : crop);
    zoomValue.set(animate ? withTiming(crop, { duration: 220 }) : crop);
  }

  // ── Gestures on the frame ─────────────────────────────────────────────
  const swipe = Gesture.Pan()
    // In a photobooth the filters belong to each photo, set before combining.
    .enabled(!booth)
    .runOnJS(true)
    .maxPointers(1)
    .activeOffsetX([-20, 20])
    .failOffsetY([-12, 12])
    .onEnd((e) => {
      if (Math.abs(e.translationX) > 50) stepFilter(e.translationX < 0 ? 1 : -1);
    });
  // Pinching zooms within the current lens; pinching out past 1x moves to 0.5x, and
  // pinching in past 1x on the ultra-wide moves back to the main lens.
  const pinch = Gesture.Pinch()
    .enabled(!draft)
    .runOnJS(true)
    .onBegin(() => pinchStart.set(zoomValue.get()))
    .onUpdate((e) => {
      pinchScale.set(e.scale);
      const top = lens === 'ultra' ? 2 : maxZoom;
      zoomValue.set(Math.min(top, Math.max(1, pinchStart.get() * e.scale)));
    })
    .onEnd(() => {
      const shown = zoomValue.get() * lensFactor;
      if (lens === 'wide' && canUltraWide && zoomValue.get() <= 1.01 && pinchScale.get() < 0.8)
        setZoom(0.5);
      else if (lens === 'ultra' && zoomValue.get() >= 1.99) setZoom(1);
      else setZoomState(Math.round(shown * 10) / 10);
    });
  const tapAway = Gesture.Tap()
    .runOnJS(true)
    .onEnd(() => setSelectedSticker(null));
  const frameGestures = Gesture.Simultaneous(swipe, pinch, tapAway);

  // ── Animations ────────────────────────────────────────────────────────
  const shutterScale = useSharedValue(1);
  const frameScale = useSharedValue(1);
  const recordProgress = useSharedValue(0);
  const shutterStyle = useAnimatedStyle(() => ({ transform: [{ scale: shutterScale.get() }] }));
  const frameStyle = useAnimatedStyle(() => ({ transform: [{ scale: frameScale.get() }] }));

  // ── Capture ───────────────────────────────────────────────────────────
  /** Takes one photo, cropped and ready to edit. */
  async function takeShot(): Promise<Shot> {
    if (!camera.current) throw new Error('Camera chưa sẵn sàng');
    haptic();
    shutterScale.set(withSequence(withTiming(0.85, { duration: 80 }), withSpring(1)));
    frameScale.set(withSequence(withTiming(0.97, { duration: 70 }), withSpring(1)));
    await pauseFrames();
    let shot;
    try {
      shot = await camera.current.takePictureAsync({ quality: 0.9 });
    } finally {
      resumeFrames();
    }
    const uri = await toSquareJpeg(shot.uri, shot.width, shot.height, {
      // Devices mirror selfies natively (the `mirror` prop); web doesn't.
      mirror: facing === 'front' && Platform.OS === 'web',
      zoom: zoomValue.get(),
    });
    return { uri, thumb: await makeThumb(uri).catch(() => null) };
  }

  /** Every photo starts with the filter and stickers you shot it with, and no caption. */
  const photoDraft = (shots: Shot[]): Draft => ({
    kind: 'photo',
    shots: shots.map((s) => ({
      ...s,
      edits: { filter, stickers, caption: '', captionStyle: { kind: 'text' } },
    })),
    focus: 0,
    selected: shots.map((_, i) => i),
  });

  const currentEdits = (): ShotEdits => ({ filter, stickers, caption, captionStyle });

  /** The burst's photos, with what's on screen saved into the one being edited. */
  const savedShots = (d: Extract<Draft, { kind: 'photo' }>) =>
    d.shots.map((s, i) => (i === d.focus ? { ...s, edits: currentEdits() } : s));

  /** Switches the photo being edited: saves this one's edits, loads the other's. */
  function focusShot(i: number) {
    if (draft?.kind !== 'photo' || i === draft.focus) return;
    const shots = savedShots(draft);
    const e = shots[i].edits ?? currentEdits();
    setDraftState({ ...draft, shots, focus: i });
    setFilter(e.filter);
    setStickers(e.stickers);
    setCaption(e.caption);
    setCaptionStyle(e.captionStyle);
    setSelectedSticker(null);
    setEditingCaption(false);
  }

  /** The booth as a finished image (file:// or data: URL), once drawn. */
  const [boothImage, setBoothImage] = useState<string | null>(null);

  /** The photobooth's own editor, open while not null (see PhotoboothEditor). */
  const [boothEditor, setBoothEditor] = useState<BoothState | null>(null);

  /** Opens the editor with the booth as it is, or a new one from the ticked photos. */
  function openBoothEditor() {
    if (draft?.kind !== 'photo') return;
    setSelectedSticker(null);
    setBoothEditor({
      // Outside a booth, the photo on screen keeps the edits made to it.
      shots: booth ? draft.shots : savedShots(draft),
      selected: draft.selected,
      layout: booth?.layout ?? layoutForCount(draft.selected.length),
      theme: booth?.theme ?? BOOTH_THEMES[0],
      auto: booth?.auto ?? true,
      stickers: booth ? stickers : [],
    });
  }

  /** ✓ in the editor: the booth replaces the single photos, with its own caption. */
  async function saveBooth(result: BoothState) {
    if (draft?.kind !== 'photo') return;
    if (!booth) {
      setCaption('');
      setCaptionStyle({ kind: 'text' });
      setEditingCaption(false);
    }
    setDraftState({ ...draft, shots: result.shots, selected: result.selected });
    setBooth({ layout: result.layout, theme: result.theme, auto: result.auto });
    setStickers(result.stickers);
    setBoothEditor(null);

    // The finished picture, drawn once now: shown as a plain image on this screen and
    // sent as is, so what you see is exactly what friends get.
    setBoothImage(null);
    if (!studio) return;
    const shots = result.selected.map((i) => ({
      uri: result.shots[i].uri,
      filter: result.shots[i].edits?.filter ?? ORIGINAL,
      stickers: result.shots[i].edits?.stickers ?? [],
    }));
    try {
      setBoothImage(await studio.renderBooth(shots, result.layout, result.theme, result.stickers));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  /** Back to sending the photos one by one, each with its own edits. */
  function leaveBooth() {
    if (draft?.kind !== 'photo') return;
    const e = draft.shots[draft.focus].edits;
    setBooth(null);
    setBoothImage(null);
    setFilter(e?.filter ?? ORIGINAL);
    setStickers(e?.stickers ?? []);
    setCaption(e?.caption ?? '');
    setCaptionStyle(e?.captionStyle ?? { kind: 'text' });
    setSelectedSticker(null);
    setEditingCaption(false);
  }

  /** The booth's photos, in the order they fill its places. */
  const boothShots = useMemo(() => {
    if (draft?.kind !== 'photo') return [];
    return draft.selected.map((i) => ({
      uri: draft.shots[i].uri,
      filter: draft.shots[i].edits?.filter ?? ORIGINAL,
      stickers: draft.shots[i].edits?.stickers ?? [],
    }));
  }, [draft]);

  function onShutterPress() {
    // While recording, the shutter is the stop button.
    if (recording) return stopRecording();
    if (session) return cancelSession();
    if (Platform.OS === 'web' && !readyRef.current) return void wakeThenShoot();
    if (timerSec === 0 && shotCount === 1) return void capture();
    void runSession();
  }

  /**
   * Some browsers (Safari on iPhone, Low Power Mode) won't start the camera preview
   * until the page is touched, so the camera never reports ready. A tap on the shutter
   * is such a touch: start the preview, wait for its first frame, then take the photo.
   */
  async function wakeThenShoot() {
    await camera.current?.resumePreview().catch(() => {});
    const until = clockMs() + WEB_WAKE_MS;
    while (!readyRef.current && clockMs() < until) await sleep(50);
    if (!readyRef.current) {
      setError('Camera chưa sẵn sàng, thử lại nhé');
      return;
    }
    if (timerSec === 0 && shotCount === 1) void capture();
    else void runSession();
  }

  async function capture() {
    if (!camera.current || !readyRef.current || busy || recording) return;
    setBusy(true);
    try {
      setDraft(photoDraft([await takeShot()]));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  // ── Self-timer and bursts ─────────────────────────────────────────────
  const [timerSec, setTimerSec] = useState<(typeof TIMER_OPTIONS)[number]>(0);
  const [shotCount, setShotCount] = useState<(typeof SHOT_OPTIONS)[number]>(1);
  /** Set while a timed session runs: the countdown and how many photos are done. */
  const [session, setSession] = useState<{ count: number | null; done: number } | null>(null);

  // The home page stops scrolling while there's something to send or a timer running.
  // Derived here, in one place, so it can't be left on by a path that forgot to reset it.
  useEffect(() => {
    onDraftChange(!!draft || !!session);
  }, [draft, session, onDraftChange]);

  // A new capture while the feed shows a group goes to that group unless you change it.
  const hasDraft = !!draft;
  const [hadDraft, setHadDraft] = useState(hasDraft);
  if (hadDraft !== hasDraft) {
    setHadDraft(hasDraft);
    if (hasDraft) setGroupTargets(defaultGroupId ? [defaultGroupId] : []);
  }
  const sessionId = useRef(0);

  const cycle = <T,>(options: readonly T[], value: T) =>
    options[(options.indexOf(value) + 1) % options.length];

  /** Counts down `seconds`, one beat a second; false if the session was cancelled. */
  async function countDown(seconds: number, id: number, done: number) {
    for (let s = seconds; s > 0; s--) {
      if (sessionId.current !== id) return false;
      setSession({ count: s, done });
      haptic(Haptics.ImpactFeedbackStyle.Light);
      await sleep(1000);
    }
    return sessionId.current === id;
  }

  async function runSession() {
    if (!readyRef.current || busy || recording) return;
    const id = ++sessionId.current;
    const shots: Shot[] = [];
    setError(null);
    setSession({ count: null, done: 0 });

    try {
      if (timerSec > 0 && !(await countDown(timerSec, id, 0))) return;
      for (let i = 0; i < shotCount; i++) {
        // Every photo gets a countdown: the self-timer counts down to the first one,
        // or without a timer the short gap does. A cancel keeps the ones already taken.
        if ((i > 0 || timerSec === 0) && !(await countDown(BURST_GAP, id, i))) break;
        setSession({ count: null, done: i });
        shots.push(await takeShot());
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      if (sessionId.current === id) sessionId.current++;
      setSession(null);
      setDraft(shots.length ? photoDraft(shots) : null);
    }
  }

  function cancelSession() {
    sessionId.current++;
    setSession(null);
  }

  /** Photos from the library, cropped square like camera shots. */
  async function pickPhotos(limit: number): Promise<Shot[]> {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.9,
      allowsMultipleSelection: limit > 1,
      selectionLimit: limit,
    });
    if (result.canceled || !result.assets?.length) return [];
    return Promise.all(
      result.assets.map(async (a) => {
        const uri = await toSquareJpeg(a.uri, a.width, a.height);
        return { uri, thumb: await makeThumb(uri).catch(() => null) };
      }),
    );
  }

  /** One photo, or several (up to 10) to edit one by one or combine in a photobooth. */
  async function pickFromGallery() {
    const shots = await pickPhotos(MAX_LIBRARY_PICK);
    if (shots.length) setDraft(photoDraft(shots));
  }

  /** Adds library photos to the ones already taken, ticked and ready to use. */
  async function addFromGallery() {
    if (draft?.kind !== 'photo') return;
    const room = MAX_LIBRARY_PICK - draft.shots.length;
    if (room <= 0) return setError(`Tối đa ${MAX_LIBRARY_PICK} ảnh`);
    const added = await pickPhotos(room);
    if (!added.length) return;
    const base = photoDraft(added);
    if (base.kind !== 'photo') return;
    const shots = [...(booth ? draft.shots : savedShots(draft)), ...base.shots];
    const selected = [...draft.selected, ...added.map((_, i) => draft.shots.length + i)];
    setDraftState({ ...draft, shots, selected });
    if (booth?.auto) setBooth({ ...booth, layout: layoutForCount(selected.length) });
  }

  // ── Video: hold the shutter ───────────────────────────────────────────
  const [recording, setRecording] = useState(false);
  const [cameraMode, setCameraMode] = useState<'picture' | 'video'>('picture');
  /** Whether videos record sound. */
  const [micOn, setMicOn] = useState(true);
  /** Seconds recorded so far, from the recorder; null until it has really started. */
  const [recordedSeconds, setRecordedSeconds] = useState<number | null>(null);

  /** Seconds recorded so far, from the recorder's progress events. */
  const pieceSeconds = useRef(0);

  /** Each progress event moves the ring to exactly how much of the minute is used. */
  function onRecordingProgress(seconds: number) {
    pieceSeconds.current = seconds;
    const total = seconds;
    setRecordedSeconds(total);
    recordProgress.set(
      withTiming(Math.min(1, total / MAX_VIDEO_SECONDS), {
        duration: 120,
        easing: Easing.linear,
      }),
    );
  }
  const stopRequested = useRef(false);
  /** Bumped each time a piece ends, so a pending stop knows it worked. */
  const pieceEnded = useRef(0);
  /** Briefly switches the camera off: a last resort that always ends a recording. */
  const [forceOff, setForceOff] = useState(false);

  /**
   * Ends the current piece. Some phones ignore the first stop, so it's sent again
   * after a second, and if the piece still hasn't ended the camera is switched off for
   * a moment (expo-camera ends a recording when its preview stops).
   */
  function endPiece(reason: string) {
    const piece = pieceEnded.current;
    recLog(`end piece (${reason}); camera ${camera.current ? 'ok' : 'missing'}`);
    camera.current?.stopRecording();
    setTimeout(() => {
      if (pieceEnded.current !== piece) return;
      recLog('piece still running after 1s: stop again');
      camera.current?.stopRecording();
    }, 1000);
    setTimeout(() => {
      if (pieceEnded.current !== piece) return;
      recLog('piece still running after 2.5s: switching the camera off for a moment');
      setForceOff(true);
    }, 2500);
  }

  // ── Live preview in the filter's exact colours (see EXACT_PREVIEW) ────
  const framePause = useRef(false);
  const frameInFlight = useRef(false);
  const exactPreview =
    EXACT_PREVIEW &&
    filter.id !== ORIGINAL.id &&
    !!studio &&
    ready &&
    active &&
    !draft &&
    !recording &&
    !session;

  const isFramePaused = () => framePause.current;
  const setFrameBusy = (busy: boolean) => {
    frameInFlight.current = busy;
  };

  /** Holds the snapshot loop while the camera takes a real photo or starts a video. */
  async function pauseFrames() {
    framePause.current = true;
    while (frameInFlight.current) await sleep(20);
  }

  function resumeFrames() {
    framePause.current = false;
  }

  /** Web: the recorder running now, so the shutter can stop it. */
  const webRecorder = useRef<MediaRecorder | null>(null);

  /**
   * Web: records the live preview's stream (plus the microphone, if on) with
   * MediaRecorder, until the shutter is tapped again or the minute is up.
   */
  async function startWebRecording() {
    const preview = document.querySelector<HTMLVideoElement>('video.piccap-live-video');
    if (!WEB_VIDEO_TYPE || !preview || !(preview.srcObject instanceof MediaStream)) {
      setError('Camera chưa sẵn sàng, thử lại nhé');
      return;
    }
    let mic: MediaStream | null = null;
    if (micOn) {
      try {
        mic = await navigator.mediaDevices.getUserMedia({ audio: true });
      } catch {
        setError('Cần quyền micro để quay video có tiếng (hoặc tắt tiếng rồi quay)');
        return;
      }
    }
    // What's recorded is what the frame shows: the preview's centred square, zoomed as
    // it's zoomed and mirrored for the front camera (the camera's own stream is the
    // sensor's whole wide frame, unmirrored). Drawn onto a canvas every frame.
    const side = Math.min(1080, Math.min(preview.videoWidth, preview.videoHeight) || 720);
    const canvas = document.createElement('canvas');
    canvas.width = side;
    canvas.height = side;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      setError('Trình duyệt này chưa quay video được');
      return;
    }
    const mirrored = facing === 'front';
    let drawing = true;
    const draw = () => {
      if (!drawing) return;
      const vw = preview.videoWidth;
      const vh = preview.videoHeight;
      if (vw && vh) {
        const crop = Math.min(vw, vh) / Math.max(1, zoomValue.get());
        ctx.setTransform(mirrored ? -1 : 1, 0, 0, 1, mirrored ? side : 0, 0);
        ctx.drawImage(preview, (vw - crop) / 2, (vh - crop) / 2, crop, crop, 0, 0, side, side);
      }
      requestAnimationFrame(draw);
    };
    draw();
    const square = canvas.captureStream(30);

    const tracks = [...square.getVideoTracks(), ...(mic?.getAudioTracks() ?? [])];
    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(new MediaStream(tracks), {
        mimeType: WEB_VIDEO_TYPE,
        videoBitsPerSecond: 2_500_000,
      });
    } catch (e) {
      drawing = false;
      square.getTracks().forEach((t) => t.stop());
      mic?.getTracks().forEach((t) => t.stop());
      setError((e as Error).message);
      return;
    }
    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => {
      if (e.data.size) chunks.push(e.data);
    };

    haptic(Haptics.ImpactFeedbackStyle.Heavy);
    stopRequested.current = false;
    webRecorder.current = recorder;
    setRecording(true);
    setError(null);
    shutterScale.set(withSpring(1.15));
    recordProgress.set(0);
    setRecordedSeconds(null);

    const startedAt = clockMs();
    const done = new Promise<void>((resolve) => {
      recorder.onstop = () => resolve();
    });
    recorder.start(250);
    const tick = setInterval(() => {
      const seconds = (clockMs() - startedAt) / 1000;
      onRecordingProgress(seconds);
      if (seconds >= MAX_VIDEO_SECONDS && recorder.state === 'recording') recorder.stop();
    }, 100);

    await done;
    clearInterval(tick);
    drawing = false;
    square.getTracks().forEach((t) => t.stop());
    mic?.getTracks().forEach((t) => t.stop());
    webRecorder.current = null;
    cancelAnimation(recordProgress);
    recordProgress.set(0);
    setRecordedSeconds(null);
    shutterScale.set(withSpring(1));
    setRecording(false);

    const durationMs = clockMs() - startedAt;
    if (!chunks.length) return setError('Không quay được video, thử lại nhé');
    if (durationMs <= 600) return setError('Video quá ngắn, giữ nút lâu hơn nhé');
    const uri = URL.createObjectURL(new Blob(chunks, { type: 'video/mp4' }));
    setDraft({ kind: 'video', uri, pieces: [uri], durationMs });
  }

  async function startRecording() {
    if (Platform.OS === 'web') {
      if (CAN_RECORD && ready && !busy && !recording && !session) await startWebRecording();
      return;
    }
    if (!CAN_RECORD || !camera.current || !ready || busy || recording || session) return;
    if (micOn && !micPermission?.granted) {
      const res = await requestMicPermission();
      if (!res.granted) {
        setError('Cần quyền micro để quay video');
        return;
      }
    }
    // The recorder captures the full frame, so recording starts from 1x.
    if (zoomValue.get() > 1) setZoom(lensFactor, false);
    // A preview snapshot mustn't be in flight when the recorder starts.
    await pauseFrames();
    resumeFrames();
    haptic(Haptics.ImpactFeedbackStyle.Heavy);
    stopRequested.current = false;
    setRecording(true);
    setError(null);
    shutterScale.set(withSpring(1.15));
    // The ring and the clock follow the recorder's own progress events (see
    // onRecordingProgress), so they start when the video really starts.
    recordProgress.set(0);
    setRecordedSeconds(null);
    try {
      // The camera sits in photo mode (the full, widest 4:3 frame); it switches to
      // video only now, and needs a moment to set the recorder up.
      setCameraMode('video');
      await sleep(VIDEO_MODE_SETTLE_MS);
      if (stopRequested.current || !camera.current) return;
      const startedAt = clockMs();
      pieceSeconds.current = 0;
      let result;
      for (let attempt = 0; attempt < RECORD_ATTEMPTS; attempt++) {
        if (stopRequested.current || !camera.current) break;
        try {
          recLog(`start (attempt ${attempt + 1})`);
          result = await camera.current.recordAsync({
            maxDuration: MAX_VIDEO_SECONDS,
            progressUpdateInterval: 0.1,
            // HEVC: about half the size of H.264 for the same quality.
            ...(Platform.OS === 'ios' ? { codec: 'hvc1' as const } : {}),
          });
          break;
        } catch (e) {
          // The recorder wasn't ready yet (it just switched to video mode): try again.
          recLog(`start failed: ${(e as Error).message}`);
          if (attempt === RECORD_ATTEMPTS - 1) throw e;
          await sleep(400);
        }
      }
      pieceEnded.current++;
      recLog(`ended: ${pieceSeconds.current.toFixed(1)}s, file=${!!result?.uri}`);
      const pieces = result?.uri ? [result.uri] : [];
      const durationMs = Math.round(pieceSeconds.current * 1000) || clockMs() - startedAt;
      if (pieces.length && durationMs > 600)
        setDraft({ kind: 'video', uri: pieces[0], pieces, durationMs });
      else if (pieces.length) setError('Video quá ngắn, giữ nút lâu hơn nhé');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      cancelAnimation(recordProgress);
      recordProgress.set(0);
      setRecordedSeconds(null);
      shutterScale.set(withSpring(1));
      setRecording(false);
      setForceOff(false);
      setCameraMode('picture');
    }
  }

  function stopRecording() {
    if (!recording || stopRequested.current) return;
    stopRequested.current = true;
    haptic(Haptics.ImpactFeedbackStyle.Medium);
    if (Platform.OS === 'web') {
      if (webRecorder.current?.state === 'recording') webRecorder.current.stop();
      return;
    }
    endPiece('stop');
  }

  /** Flip while recording: this piece ends, the camera turns, the next piece starts. */

  /** While the shutter is held, its centre turns red and shrinks towards the record button. */
  const hold = useSharedValue(0);
  // Only numbers are animated (scale, and the opacity of a red layer inside):
  // animating colours on the UI thread can crash iOS (new architecture).
  const holdStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 1 - hold.get() * 0.25 }],
  }));
  const holdRedStyle = useAnimatedStyle(() => ({ opacity: hold.get() }));

  function startHold() {
    if (!CAN_RECORD || recording || session || draft) return;
    hold.set(withTiming(1, { duration: HOLD_TO_RECORD_MS, easing: Easing.linear }));
  }

  function endHold() {
    cancelAnimation(hold);
    hold.set(withTiming(0, { duration: 150 }));
  }

  // ── Draft ─────────────────────────────────────────────────────────────
  function discard() {
    setDraft(null);
    setSong(null);
    setCaption('');
    setCaptionStyle({ kind: 'text' });
    setEditingCaption(false);
    setError(null);
    setSelectedSticker(null);
    setBooth(null);
    setBoothImage(null);
  }

  /** One moment, to the picked groups and friends together. */
  async function post(
    uri: string,
    text: string,
    opts: NonNullable<Parameters<typeof api.createMoment>[3]>,
  ) {
    const withMusic = { ...opts, music: song };
    await api.createMoment(uri, text, recipients, { ...withMusic, groupIds: groupTargets });
  }

  async function send() {
    if (!draft) return;
    setBusy(true);
    setError(null);
    setSelectedSticker(null);
    try {
      if (draft.kind === 'photo' && booth) {
        // One picture: the ticked photos (each with its own filter and stickers) laid
        // out in the booth, sent with the booth's caption.
        if (!studio) throw new Error('Đang tải bộ vẽ, thử lại sau giây lát');
        const uri =
          boothImage ?? (await studio.renderBooth(boothShots, booth.layout, booth.theme, stickers));
        await post(uri, caption, { captionStyle });
      } else if (draft.kind === 'photo') {
        // Each photo with its own filter, stickers and caption; the filter and
        // stickers are baked into the JPEG so friends see exactly this.
        const shots = savedShots(draft);
        const picked = [...draft.selected].sort((a, b) => a - b);
        for (const [n, i] of picked.entries()) {
          setSending({ done: n, total: picked.length });
          const shot = shots[i];
          const e = shot.edits ?? currentEdits();
          const plain = e.filter.id === ORIGINAL.id && e.stickers.length === 0;
          const upload =
            plain || !studio
              ? shot.uri
              : await studio.renderFiltered(shot.uri, e.filter, e.stickers);
          await post(upload, e.caption, { captionStyle: e.captionStyle });
        }
      } else {
        await post(draft.uri, caption, {
          captionStyle,
          video: {
            pieces: draft.pieces,
            durationMs: draft.durationMs,
            effects: { filterId: filter.id === ORIGINAL.id ? undefined : filter.id, stickers },
          },
        });
      }
      if (Platform.OS !== 'web')
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      frameScale.set(withSequence(withTiming(0.92, { duration: 120 }), withSpring(1)));
      discard();
      setRecipients([]);
      setGroupTargets([]);
      setStickers([]);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      setSending(null);
    }
  }

  const [sending, setSending] = useState<{ done: number; total: number } | null>(null);

  function toggleShot(i: number) {
    if (draft?.kind !== 'photo') return;
    const selected = draft.selected.includes(i)
      ? draft.selected.filter((x) => x !== i)
      : [...draft.selected, i];
    setDraftState({ ...draft, selected });
    // A layout with exactly as many places as photos, unless you picked one yourself.
    if (booth?.auto) setBooth({ ...booth, layout: layoutForCount(selected.length) });
  }

  // ── Render ────────────────────────────────────────────────────────────
  const filterNameBadge = nameVisible && (
    <Animated.View
      entering={FadeIn.duration(150)}
      exiting={FadeOut.duration(400)}
      pointerEvents="none"
      style={styles.filterName}>
      <AppText style={styles.filterNameText}>{filter.name}</AppText>
    </Animated.View>
  );

  const stickerLayer = (
    <StickerLayer
      key={booth ? 'booth' : draft?.kind === 'photo' ? `shot-${draft.focus}` : 'live'}
      stickers={stickers}
      size={size}
      editable={!busy}
      selectedIndex={selectedSticker}
      onSelect={setSelectedSticker}
      onChange={(i, s) => setStickers((list) => list.map((x, j) => (j === i ? s : x)))}
      onRemove={(i) => {
        setStickers((list) => list.filter((_, j) => j !== i));
        setSelectedSticker(null);
      }}
      onDragChange={onStickerDrag}
      blocks={[swipe, pinch, tapAway]}
    />
  );

  // A finished caption shows as it will to friends (icon, animation); tap a typed one
  // to edit it, or a quick one to pick again.
  const captionInput = (
    <View style={styles.captionWrap}>
      {caption && !editingCaption ? (
        <Pressable
          onPress={() =>
            captionStyle.kind === 'text' ? setEditingCaption(true) : setCaptionSheet(true)
          }
          style={{ maxWidth: '86%' }}>
          <CaptionBadge text={caption} style={captionStyle} />
        </Pressable>
      ) : (
        <TextInput
          value={caption}
          onChangeText={(t) => {
            setCaption(t);
            // Typing over a quick caption turns it into your own words.
            if (captionStyle.kind !== 'text')
              setCaptionStyle({ kind: 'text', effect: captionStyle.effect });
          }}
          onFocus={() => setEditingCaption(true)}
          onBlur={() => setEditingCaption(false)}
          autoFocus={editingCaption}
          placeholder="Thêm chú thích…"
          placeholderTextColor="rgba(255,255,255,0.7)"
          maxLength={80}
          style={styles.caption}
          returnKeyType="done"
        />
      )}
    </View>
  );

  const renderViewport = () => {
    if (draft?.kind === 'photo' && booth) {
      return (
        <>
          {boothImage ? (
            <Image
              source={{ uri: boothImage }}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
              transition={150}
            />
          ) : (
            <View style={styles.boothDrawing}>
              <ActivityIndicator color={Colors.text} />
              <AppText variant="muted">Đang ghép ảnh…</AppText>
            </View>
          )}
          {captionInput}
        </>
      );
    }
    if (draft?.kind === 'photo') {
      const shot = draft.shots[draft.focus];
      return (
        <>
          {studio ? (
            <studio.FilteredImage uri={shot.uri} size={size} filter={filter} />
          ) : (
            <Image source={{ uri: shot.uri }} style={StyleSheet.absoluteFill} contentFit="cover" />
          )}
          {stickerLayer}
          {filterNameBadge}
          {burst && (
            <View style={styles.shotBadge} pointerEvents="none">
              <AppText style={styles.shotBadgeText}>
                Ảnh {draft.focus + 1}/{draft.shots.length}
              </AppText>
            </View>
          )}
          {captionInput}
        </>
      );
    }
    if (draft?.kind === 'video') {
      return (
        <>
          <DraftVideo pieces={draft.pieces} />
          <LiveFilter filter={filter} />
          {stickerLayer}
          {filterNameBadge}
          {captionInput}
        </>
      );
    }
    if (!permission) return <ActivityIndicator color={Colors.text} />;
    if (!permission.granted) {
      return (
        <View style={styles.permission}>
          <AppText style={{ textAlign: 'center' }}>PicCap cần quyền camera để chụp ảnh.</AppText>
          <Button title="Cho phép camera" onPress={requestPermission} />
        </View>
      );
    }
    return (
      <>
        <Animated.View style={[StyleSheet.absoluteFill, previewStyle]}>
          <CameraView
            ref={camera}
            style={StyleSheet.absoluteFill}
            facing={facing}
            // Photo mode uses the sensor's whole 4:3 frame (video mode is 16:9, which
            // crops the sides when held upright); it switches to video only to record.
            mode={cameraMode}
            mute={!micOn}
            videoQuality="1080p"
            // Stabilization crops the recorded video but not the preview, so posted videos
            // came out zoomed in from what was filmed. Off: the video is what you saw.
            videoStabilizationMode="off"
            // Selfies come out as you see them; on web the photo is flipped in toSquareJpeg.
            // Only the front camera: expo-camera applies `mirror` to videos from either
            // camera (photos check for the front camera themselves).
            mirror={Platform.OS !== 'web' && facing === 'front'}
            flash={flash ? 'on' : 'off'}
            // Off while the music screen covers it, and started fresh when it closes.
            active={active && !forceOff && !lyricsOpen}
            selectedLens={lens === 'ultra' && facing === 'back' ? ULTRA_WIDE : undefined}
            onAvailableLensesChanged={({ lenses }) => {
              if (facing === 'back')
                setHasUltraWide(lenses.some((l) => l.deviceType === ULTRA_WIDE));
            }}
            onCameraReady={() => setReady(true)}
            onRecordingProgress={(e) => onRecordingProgress(e.duration)}
            onMountError={(e) => setError(cameraErrorText(e.message))}
          />
        </Animated.View>
        <LiveFilter filter={filter} />
        {/* While a filter is on: the snapshot preview, in the photo's exact colours. */}
        {exactPreview && studio && (
          <ExactPreview
            key={`${facing}-${frameEpoch}`}
            camera={camera}
            studio={studio}
            filter={filter}
            size={size}
            crop={zoom / lensFactor}
            isPaused={isFramePaused}
            onBusy={setFrameBusy}
          />
        )}
        {stickerLayer}
        {filterNameBadge}
        {session && (
          <View style={styles.countdown} pointerEvents="none">
            {session.count != null && (
              <Animated.Text
                key={`${session.done}-${session.count}`}
                entering={ZoomIn.springify()}
                style={styles.countdownText}>
                {session.count}
              </Animated.Text>
            )}
            {shotCount > 1 && (
              <AppText style={styles.countdownSub}>
                Ảnh {Math.min(session.done + 1, shotCount)}/{shotCount}
              </AppText>
            )}
          </View>
        )}
        {!recording && !session && (
          <View style={styles.modeChips}>
            <Pressable
              hitSlop={6}
              onPress={() => {
                haptic(Haptics.ImpactFeedbackStyle.Light);
                setTimerSec((t) => cycle(TIMER_OPTIONS, t));
              }}
              style={[styles.modeChip, timerSec > 0 && styles.modeChipOn]}>
              <Icon name="timer" size={15} color={timerSec > 0 ? Colors.accent : '#fff'} />
              {timerSec > 0 && (
                <AppText style={[styles.modeChipText, { color: Colors.accent }]}>
                  {timerSec}s
                </AppText>
              )}
            </Pressable>
            <Pressable
              hitSlop={6}
              onPress={() => {
                haptic(Haptics.ImpactFeedbackStyle.Light);
                setShotCount((n) => cycle(SHOT_OPTIONS, n));
              }}
              style={[styles.modeChip, shotCount > 1 && styles.modeChipOn]}>
              <Icon name="burst" size={15} color={shotCount > 1 ? Colors.accent : '#fff'} />
              <AppText style={[styles.modeChipText, shotCount > 1 && { color: Colors.accent }]}>
                ×{shotCount}
              </AppText>
            </Pressable>
            {CAN_RECORD && (
              // Sound for videos: set before recording (the clock shows it while recording).
              <Pressable
                hitSlop={6}
                accessibilityLabel={micOn ? 'Tắt tiếng khi quay' : 'Bật tiếng khi quay'}
                onPress={() => {
                  haptic(Haptics.ImpactFeedbackStyle.Light);
                  setMicOn((on) => !on);
                }}
                style={[styles.modeChip, !micOn && styles.modeChipOn]}>
                <Icon
                  name={micOn ? 'mic' : 'micOff'}
                  size={15}
                  color={micOn ? '#fff' : Colors.accent}
                />
              </Pressable>
            )}
          </View>
        )}
        {!recording && !session && (
          <View style={styles.zoomBar}>
            {zoomLevels.map((z, i) => {
              // Like the iOS camera: the preset at or below the current zoom shows the live value.
              const current = i === zoomLevels.findLastIndex((p) => p <= zoom + 0.01);
              return (
                <Pressable
                  key={z}
                  hitSlop={6}
                  onPress={() => {
                    haptic(Haptics.ImpactFeedbackStyle.Light);
                    setZoom(z);
                  }}
                  style={[styles.zoomButton, current && styles.zoomButtonActive]}>
                  <AppText style={[styles.zoomText, current && { color: Colors.accent }]}>
                    {current ? `${formatZoom(zoom)}x` : z}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        )}
        {recording && <RecordingTimer seconds={recordedSeconds} micOn={micOn} />}
      </>
    );
  };

  const ringSize = size + RING_GAP * 2;
  const noneSelected = draft?.kind === 'photo' && draft.selected.length === 0;

  return (
    <KeyboardAvoidingView
      style={[styles.page, { height, paddingTop: insets.top }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={styles.topBar}>
        <Pressable onPress={() => router.push('/profile')}>
          <Avatar user={me} size={44} />
        </Pressable>
        {/* Dead centre of the bar, whatever sits on either side. */}
        <View style={styles.pillSlot} pointerEvents="box-none">
          <Pressable style={styles.pill} onPress={() => router.push('/friends')}>
            <Icon name="group" size={18} />
            <AppText variant="caption">
              {friends.length} bạn bè{incoming ? ` · ${incoming} lời mời` : ''}
            </AppText>
          </Pressable>
        </View>
        <View style={{ flexDirection: 'row', gap: Spacing.two }}>
          <IconButton
            name="meet"
            accessibilityLabel="Gặp gỡ"
            onPress={() => router.push('/meet')}
          />
          <IconButton name="chat" badge={unread} onPress={() => router.push('/messages')} />
        </View>
      </View>

      <View style={styles.center} onLayout={(e) => setCenterHeight(e.nativeEvent.layout.height)}>
        <View
          style={{
            width: ringSize,
            height: ringSize,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          {studio && recording && (
            <View style={StyleSheet.absoluteFill} pointerEvents="none">
              <studio.ProgressRing
                size={ringSize}
                radius={Radius.photo + RING_GAP}
                stroke={RING_STROKE}
                color={Colors.accent}
                progress={recordProgress}
              />
            </View>
          )}
          <GestureDetector gesture={frameGestures}>
            <Animated.View style={[styles.viewport, { width: size, height: size }, frameStyle]}>
              {renderViewport()}
            </Animated.View>
          </GestureDetector>
          {!recording && !session && !booth && (
            <Pressable style={styles.stickerButton} hitSlop={8} onPress={() => setTrayOpen(true)}>
              <Icon name="sticker" size={20} color="#fff" />
            </Pressable>
          )}
          {/* Bottom-left of the frame, small and see-through: on the live camera it posts
              a song with no photo; on a photo just taken it adds a song to it. */}
          {(draft || (!recording && !session)) && (
            <Pressable
              accessibilityLabel={
                !draft ? 'Đăng nhạc, không cần ảnh' : song ? `Nhạc: ${song.title}` : 'Thêm nhạc'
              }
              onPress={() => (draft ? setMusicOpen(true) : setLyricsOpen(true))}
              hitSlop={8}
              style={({ pressed }) => [styles.musicButton, pressed && { opacity: 0.7 }]}>
              {song ? (
                // The picked song's cover turning like a record; tap to change or remove it.
                <SpinningCover uri={song.artworkUrl} />
              ) : (
                <Icon name="music" size={15} color="#fff" />
              )}
            </Pressable>
          )}
          {/* Bottom-right, on the live camera: post a voice recording instead of a photo. */}
          {!draft && !recording && !session && (
            <Pressable
              accessibilityLabel="Đăng ghi âm, không cần ảnh"
              onPress={() => setVoiceOpen(true)}
              hitSlop={8}
              style={({ pressed }) => [styles.voiceButton, pressed && { opacity: 0.7 }]}>
              <Icon name="mic" size={15} color="#fff" />
            </Pressable>
          )}
        </View>

        {/* Every photo draft: add more from the library, or make a photobooth. */}
        {draft?.kind === 'photo' && !booth && (
          <ShotStrip
            shots={draft.shots}
            focus={draft.focus}
            selected={draft.selected}
            onFocus={focusShot}
            onToggle={toggleShot}
            onOpenBooth={openBoothEditor}
            onAdd={addFromGallery}
          />
        )}

        {draft ? (
          <View style={{ gap: Spacing.two, width: '100%' }}>
            <View style={styles.controls}>
              <IconButton name="close" size={26} style={styles.sideButton} onPress={discard} />
              <Pressable
                style={[styles.sendButton, (busy || noneSelected) && { opacity: 0.5 }]}
                onPress={send}
                disabled={busy || noneSelected}>
                {busy ? (
                  sending && sending.total > 1 ? (
                    <AppText style={styles.sendingText}>
                      {sending.done + 1}/{sending.total}
                    </AppText>
                  ) : (
                    <ActivityIndicator color="#fff" />
                  )
                ) : (
                  <Icon name="send" size={32} color="#fff" />
                )}
              </Pressable>
              <Pressable
                accessibilityLabel="Chú thích nhanh"
                onPress={() => setCaptionSheet(true)}
                style={({ pressed }) => [
                  styles.sideButton,
                  styles.captionButton,
                  pressed && { opacity: 0.7 },
                ]}>
                <AppText style={styles.captionButtonText}>Aa</AppText>
              </Pressable>
            </View>
          </View>
        ) : (
          <View style={[styles.controls, styles.liveControls]}>
            <IconButton
              name={flash ? 'flashOn' : 'flashOff'}
              color={flash ? Colors.accent : Colors.text}
              style={[styles.sideButton, (recording || session) && styles.hidden]}
              onPress={() => setFlash((f) => !f)}
            />
            <Animated.View style={shutterStyle}>
              <Pressable
                style={[styles.shutterOuter, recording && styles.shutterRecording, NO_CALLOUT]}
                onPress={onShutterPress}
                // Hold for 1.5 s to start a video; it keeps going after you let go,
                // until you tap the shutter again (or a minute is up).
                onPressIn={startHold}
                onPressOut={endHold}
                onLongPress={() => {
                  endHold();
                  void startRecording();
                }}
                delayLongPress={HOLD_TO_RECORD_MS}
                // On web the shutter also wakes a preview the browser hasn't started.
                disabled={(Platform.OS !== 'web' && !ready) || busy}>
                {session ? (
                  // Tapping again stops the timer.
                  <View style={styles.shutterInnerStop}>
                    <Icon name="close" size={30} color={Colors.accent} />
                  </View>
                ) : (
                  <Animated.View
                    style={[
                      styles.shutterInner,
                      recording ? styles.shutterInnerRecording : holdStyle,
                    ]}>
                    {!recording && <Animated.View style={[styles.shutterHoldRed, holdRedStyle]} />}
                  </Animated.View>
                )}
              </Pressable>
            </Animated.View>
            <IconButton
              name="flip"
              style={[styles.sideButton, (recording || session) && styles.hidden]}
              accessibilityLabel="Đổi camera"
              disabled={recording}
              onPress={() => {
                haptic(Haptics.ImpactFeedbackStyle.Light);
                if (facing === 'back') {
                  setLens('wide');
                  setZoom(Math.min(2, Math.max(1, zoom)), false);
                }
                setFrameEpoch((n) => n + 1);
                setFacing((f) => (f === 'back' ? 'front' : 'back'));
              }}
            />
          </View>
        )}
        {/* Filters on the live camera are picked by swiping the frame; once a photo
            is taken, its previews appear here to compare. */}
        {draft?.kind === 'photo' && booth && (
          <View style={styles.boothActions}>
            <Pressable onPress={openBoothEditor} style={styles.boothAction}>
              <Icon name="edit" size={16} color={Colors.text} />
              <AppText variant="caption">Sửa photobooth</AppText>
            </Pressable>
            <Pressable onPress={leaveBooth} style={styles.boothAction}>
              <Icon name="grid" size={16} color={Colors.textSecondary} />
              <AppText variant="caption" style={{ color: Colors.textSecondary }}>
                Tách ảnh
              </AppText>
            </Pressable>
          </View>
        )}
        {draft?.kind === 'photo' && !booth && (
          <FilterStrip
            thumbUri={draft.shots[draft.focus].thumb}
            selected={filter}
            onSelect={chooseFilter}
            studio={studio}
          />
        )}
        {error && (
          <AppText
            style={{ color: Colors.danger, textAlign: 'center', paddingHorizontal: Spacing.three }}>
            {error}
          </AppText>
        )}
      </View>

      {/* Who it goes to: pinned to the bottom of the screen, scrolling sideways when
          there are many friends, so nothing above it moves. */}
      {draft && (
        <View style={[styles.recipientsBar, { paddingBottom: insets.bottom + Spacing.two }]}>
          <RecipientPicker
            friends={friends}
            groups={groups}
            selected={recipients}
            selectedGroups={groupTargets}
            onChange={setRecipients}
            onChangeGroups={setGroupTargets}
          />
        </View>
      )}
      {!draft && !recording && !session && (
        <View style={[styles.bottomBar, { paddingBottom: insets.bottom + Spacing.two }]}>
          <IconButton name="gallery" onPress={pickFromGallery} />
          <LatestPeek moment={latest} meId={me.id} onPress={onOpenFeed} />
          <IconButton
            name="history"
            accessibilityLabel="Lịch sử"
            onPress={() => router.push('/history')}
          />
        </View>
      )}

      <PhotoboothEditor
        initial={boothEditor}
        studio={studio}
        pickPhotos={pickPhotos}
        onSave={saveBooth}
        onCancel={() => setBoothEditor(null)}
      />
      <CaptionSheet
        visible={captionSheet}
        meId={me.id}
        value={caption ? { text: caption, style: captionStyle } : null}
        palette={
          draft?.kind === 'photo' && studio
            ? () => {
                const shot = draft.shots[draft.focus];
                return studio.extractPalette(shot.thumb ?? shot.uri);
              }
            : null
        }
        onChange={(c) => {
          setCaption(c?.text ?? '');
          setCaptionStyle(c?.style ?? { kind: 'text' });
        }}
        onWrite={() => {
          setCaptionSheet(false);
          if (captionStyle.kind !== 'text') {
            setCaption('');
            setCaptionStyle({ kind: 'text', effect: captionStyle.effect });
          }
          setEditingCaption(true);
        }}
        onClose={() => setCaptionSheet(false)}
      />
      <StickerTray visible={trayOpen} onPick={addSticker} onClose={() => setTrayOpen(false)} />
      <LyricsComposer
        visible={lyricsOpen}
        friends={friends}
        groups={groups}
        defaultGroupId={defaultGroupId}
        onClose={() => setLyricsOpen(false)}
        onSent={() => {
          setLyricsOpen(false);
          frameScale.set(withSequence(withTiming(0.92, { duration: 120 }), withSpring(1)));
        }}
      />
      <VoiceComposer
        visible={voiceOpen}
        friends={friends}
        groups={groups}
        defaultGroupId={defaultGroupId}
        onClose={() => setVoiceOpen(false)}
        onSent={() => {
          setVoiceOpen(false);
          frameScale.set(withSequence(withTiming(0.92, { duration: 120 }), withSpring(1)));
        }}
      />
      <MusicPicker
        visible={musicOpen}
        selected={song}
        onPick={setSong}
        onClose={() => setMusicOpen(false)}
      />
    </KeyboardAvoidingView>
  );
}

/**
 * The live preview in the filter's exact colours (see EXACT_PREVIEW): takes small
 * silent snapshots one after another and draws each with the filter. It holds the
 * frames itself, so only this layer redraws per frame, not the whole camera screen
 * (whose gestures would be set up again every time).
 */
function ExactPreview({
  camera,
  studio,
  filter,
  size,
  crop,
  isPaused,
  onBusy,
}: {
  camera: React.RefObject<CameraView | null>;
  studio: FilterStudio;
  filter: PhotoFilter;
  size: number;
  /** How far the current lens is cropped (1 = none). */
  crop: number;
  /** True while the camera screen takes a real photo or starts a video. */
  isPaused: () => boolean;
  /** Tells the camera screen a snapshot is being taken, so it can wait for it. */
  onBusy: (busy: boolean) => void;
}) {
  const [frame, setFrame] = useState<string | null>(null);

  useEffect(() => {
    let stop = false;
    void (async () => {
      while (!stop) {
        if (isPaused() || !camera.current) {
          await sleep(60);
          continue;
        }
        onBusy(true);
        try {
          const next = await grabFrame(camera.current);
          if (!stop) setFrame(next);
        } catch {
          await sleep(250);
        } finally {
          onBusy(false);
        }
      }
    })();
    return () => {
      stop = true;
    };
    // The callbacks only read and write the camera screen's refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera]);

  if (!frame) return null;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <studio.LiveFrame base64={frame} size={size} filter={filter} zoom={crop} />
    </View>
  );
}

/** The photos from a burst: tap one to look at it, tap its tick to leave it out. */
function ShotStrip({
  shots,
  focus,
  selected,
  onFocus,
  onToggle,
  onOpenBooth,
  onAdd,
}: {
  shots: Shot[];
  focus: number;
  selected: number[];
  onFocus: (i: number) => void;
  onToggle: (i: number) => void;
  /** Opens the photobooth editor. */
  onOpenBooth: () => void;
  /** Adds photos from the library (e.g. to make a booth of 4 different photos). */
  onAdd: () => void;
}) {
  return (
    <View style={{ gap: Spacing.one, width: '100%' }}>
      <AppText variant="muted" style={{ textAlign: 'center', fontSize: 12 }}>
        Gửi {selected.length}/{shots.length} ảnh · chạm ảnh để chỉnh riêng, dấu tích để bỏ chọn
      </AppText>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.shotRow}>
        {/* Photobooth: combine the ticked photos into one picture. */}
        <Pressable onPress={onOpenBooth} accessibilityLabel="Photobooth" style={styles.boothToggle}>
          <Icon name="grid" size={18} color={Colors.text} />
          <AppText style={styles.boothToggleText}>Photobooth</AppText>
        </Pressable>
        {shots.map((s, i) => {
          const on = selected.includes(i);
          return (
            <Pressable
              key={s.uri}
              onPress={() => onFocus(i)}
              style={[styles.shot, i === focus && styles.shotFocus]}>
              <Image
                source={{ uri: s.thumb ?? s.uri }}
                style={[StyleSheet.absoluteFill, !on && { opacity: 0.35 }]}
                contentFit="cover"
              />
              <Pressable hitSlop={8} onPress={() => onToggle(i)} style={styles.shotTick}>
                <Icon
                  name={on ? 'checkCircle' : 'close'}
                  size={16}
                  color={on ? Colors.accent : '#fff'}
                />
              </Pressable>
            </Pressable>
          );
        })}
        <Pressable onPress={onAdd} accessibilityLabel="Thêm ảnh từ thư viện" style={styles.addShot}>
          <Icon name="gallery" size={18} color={Colors.textSecondary} />
          <AppText style={styles.addShotText}>Thêm</AppText>
        </Pressable>
      </ScrollView>
    </View>
  );
}

/** The just-recorded video, looping silently under the effects while you decide. */
/**
 * The just-recorded video, looping under the effects while you decide. A video
 * recorded across camera flips plays its pieces one after another, as it will once
 * the server has joined them.
 */
function DraftVideo({ pieces }: { pieces: string[] }) {
  const [index, setIndex] = useState(0);
  const player = useVideoPlayer(pieces[0], (p) => {
    p.loop = pieces.length === 1;
    // Browsers only start a video by themselves while it's muted (and only once it
    // has loaded, see below), so on web the draft plays silently.
    if (Platform.OS === 'web') p.muted = true;
    p.play();
  });
  useEventListener(player, 'statusChange', ({ status }) => {
    if (status === 'readyToPlay' && !player.playing) player.play();
  });
  useEventListener(player, 'playToEnd', () => {
    if (pieces.length < 2) return;
    const next = (index + 1) % pieces.length;
    setIndex(next);
    void player.replaceAsync(pieces[next]).then(() => player.play());
  });
  return (
    <VideoView
      player={player}
      style={StyleSheet.absoluteFill}
      contentFit="cover"
      nativeControls={false}
    />
  );
}

/** "0:12 / 1:00" from the recorder's own count; "Chuẩn bị…" until it has started. */
/** The microphone is set before recording; here it only shows whether there's sound. */
function RecordingTimer({ seconds, micOn }: { seconds: number | null; micOn: boolean }) {
  const s = Math.floor(seconds ?? 0);
  return (
    <View style={styles.timer} pointerEvents="none">
      <View style={[styles.recDot, seconds == null && { opacity: 0.4 }]} />
      <AppText style={styles.timerText}>
        {seconds == null
          ? 'Chuẩn bị…'
          : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} / 1:00`}
      </AppText>
      <Icon name={micOn ? 'mic' : 'micOff'} size={14} color={micOn ? '#fff' : Colors.accent} />
    </View>
  );
}

const styles = themedStyles(() => ({
  page: { backgroundColor: Colors.screen },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.two,
  },
  pillSlot: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: Spacing.two,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    height: 40,
    borderRadius: Radius.pill,
    backgroundColor: Colors.surfaceRaised,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
  },
  viewport: {
    // Keeps the live filter's blend modes mixing with the camera only.
    isolation: 'isolate',
    borderRadius: Radius.photo,
    overflow: 'hidden',
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  permission: { padding: Spacing.four, gap: Spacing.three, alignItems: 'center' },
  /** Small and see-through, in the frame's bottom-left corner. */
  musicButton: {
    position: 'absolute',
    bottom: RING_GAP + Spacing.three,
    left: RING_GAP + Spacing.three,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(0,0,0,0.25)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  /** The bottom-right corner, across from the music button. */
  voiceButton: {
    position: 'absolute',
    bottom: RING_GAP + Spacing.three,
    right: RING_GAP + Spacing.three,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(0,0,0,0.25)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  musicCover: { width: 28, height: 28, borderRadius: 14, opacity: 0.9 },
  musicNote: {
    position: 'absolute',
    right: -3,
    bottom: -3,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: Colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stickerButton: {
    position: 'absolute',
    top: RING_GAP + Spacing.three,
    right: RING_GAP + Spacing.three,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.overlay,
    alignItems: 'center',
    justifyContent: 'center',
  },
  zoomBar: {
    position: 'absolute',
    bottom: Spacing.three,
    alignSelf: 'center',
    flexDirection: 'row',
    gap: Spacing.one,
    padding: Spacing.one,
    borderRadius: Radius.pill,
    backgroundColor: Colors.overlay,
  },
  zoomButton: {
    minWidth: 34,
    height: 34,
    paddingHorizontal: Spacing.one,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  zoomButtonActive: { backgroundColor: 'rgba(0,0,0,0.55)' },
  zoomText: { color: '#fff', fontSize: 13, fontWeight: '700' },
  shotBadge: {
    position: 'absolute',
    top: Spacing.three,
    left: Spacing.three,
    paddingHorizontal: Spacing.two,
    paddingVertical: 4,
    borderRadius: Radius.pill,
    backgroundColor: Colors.overlay,
  },
  shotBadgeText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  modeChips: {
    position: 'absolute',
    top: Spacing.three,
    left: Spacing.three,
    flexDirection: 'row',
    gap: Spacing.two,
  },
  modeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 30,
    paddingHorizontal: Spacing.two,
    borderRadius: Radius.pill,
    backgroundColor: Colors.overlay,
  },
  modeChipOn: { backgroundColor: 'rgba(0,0,0,0.6)' },
  modeChipText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  countdown: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.15)',
  },
  countdownText: {
    color: '#fff',
    fontSize: 120,
    fontWeight: '900',
    textShadowColor: 'rgba(0,0,0,0.45)',
    textShadowRadius: 12,
  },
  countdownSub: {
    color: '#fff',
    fontWeight: '800',
    marginTop: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one,
    borderRadius: Radius.pill,
    backgroundColor: Colors.overlay,
    overflow: 'hidden',
  },
  addShot: {
    width: 52,
    height: 52,
    borderRadius: Radius.sm,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  addShotText: { fontSize: 10, fontWeight: '700', color: Colors.textSecondary },
  boothToggle: {
    height: 52,
    paddingHorizontal: Spacing.three,
    borderRadius: Radius.sm,
    backgroundColor: Colors.surfaceRaised,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  boothDrawing: { alignItems: 'center', gap: Spacing.two },
  boothActions: {
    height: BOOTH_ACTIONS_HEIGHT,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: Spacing.two,
  },
  boothAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    borderRadius: Radius.pill,
    backgroundColor: Colors.surfaceRaised,
  },
  boothToggleText: { fontSize: 11, fontWeight: '800', color: Colors.text },
  shotRow: { paddingHorizontal: Spacing.three, gap: Spacing.two },
  shot: {
    width: 52,
    height: 52,
    borderRadius: Radius.sm,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: 'transparent',
    backgroundColor: Colors.surface,
  },
  shotFocus: { borderColor: '#fff' },
  shotTick: {
    position: 'absolute',
    right: 2,
    top: 2,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterHoldRed: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    borderRadius: 33,
    backgroundColor: Colors.danger,
  },
  shutterInnerStop: {
    width: 66,
    height: 66,
    borderRadius: 33,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendingText: { color: '#fff', fontSize: 18, fontWeight: '800' },
  timer: {
    position: 'absolute',
    top: Spacing.three,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one,
    borderRadius: Radius.pill,
    backgroundColor: Colors.overlay,
  },
  recDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: Colors.danger },
  timerText: { color: '#fff', fontSize: 13, fontWeight: '700', fontVariant: ['tabular-nums'] },
  filterName: {
    position: 'absolute',
    top: '40%',
    alignSelf: 'center',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one,
    borderRadius: Radius.pill,
    backgroundColor: Colors.overlay,
  },
  filterNameText: { color: '#fff', fontSize: 18, fontWeight: '800' },
  captionWrap: {
    position: 'absolute',
    bottom: Spacing.three,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  caption: {
    minWidth: 160,
    maxWidth: '86%',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: Radius.pill,
    backgroundColor: Colors.overlay,
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
  },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.five,
  },
  sideButton: { width: 52, height: 52, borderRadius: 26 },
  captionButton: {
    backgroundColor: Colors.surfaceRaised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  captionButtonText: { fontSize: 20, fontWeight: '800', color: Colors.text },
  /** Room between the frame and the shutter row on the live camera. */
  liveControls: { marginTop: Spacing.five + Spacing.two },
  hidden: { opacity: 0 },
  shutterOuter: {
    width: 84,
    height: 84,
    borderRadius: 42,
    borderWidth: 4,
    borderColor: Colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterRecording: { borderColor: Colors.danger },
  shutterInner: { width: 66, height: 66, borderRadius: 33, backgroundColor: '#fff' },
  shutterInnerRecording: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: Colors.danger,
  },
  sendButton: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: Colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recipientsBar: {
    paddingTop: Spacing.two,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.border,
    backgroundColor: Colors.screen,
  },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
  },
}));

/** A song's cover as a little record, turning while the draft is open. */
function SpinningCover({ uri }: { uri: string }) {
  const turn = useSharedValue(0);
  useEffect(() => {
    turn.set(withRepeat(withTiming(1, { duration: 6_000, easing: Easing.linear }), -1));
  }, [turn]);
  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.get() * 360}deg` }] }));
  return (
    <View>
      <Animated.View style={style}>
        <Image source={{ uri }} style={styles.musicCover} />
      </Animated.View>
      <View style={styles.musicNote}>
        <Icon name="music" size={8} color="#fff" />
      </View>
    </View>
  );
}

/** The browser's camera errors, in words people understand. */
function cameraErrorText(message: string) {
  const m = message.toLowerCase();
  if (/notfound|not found|requested device|no device/.test(m))
    return 'Không tìm thấy camera trên máy này. Bạn vẫn có thể chọn ảnh từ thư viện hoặc đăng nhạc.';
  if (/notallowed|permission|denied/.test(m))
    return 'Trình duyệt chưa cho phép dùng camera. Hãy bật quyền camera cho trang này rồi tải lại.';
  if (/notreadable|could not start|in use|busy/.test(m))
    return 'Camera đang được ứng dụng khác dùng. Hãy đóng ứng dụng đó rồi thử lại.';
  if (/overconstrained/.test(m)) return 'Camera này không hỗ trợ chế độ đang chọn. Thử đổi camera.';
  return `Không mở được camera: ${message}`;
}
