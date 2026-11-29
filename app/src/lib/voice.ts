import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
  type RecordingOptions,
} from 'expo-audio';
import { useEffect, useRef, useState } from 'react';

import type { VoiceClip } from './api';

/** Voice recordings stop by themselves after a minute. */
export const MAX_VOICE_MS = 60_000;
/** Shorter than this is a slip of the finger, not a recording. */
export const MIN_VOICE_MS = 600;
/** Bars in a voice recording's waveform. */
export const WAVE_BARS = 48;

/** Voice, not music: one channel at 64 kbps is plenty (about 0.5 MB a minute). */
const OPTIONS: RecordingOptions = {
  ...RecordingPresets.HIGH_QUALITY,
  numberOfChannels: 1,
  bitRate: 64_000,
  isMeteringEnabled: true,
};

/** A level in decibels (-160 … 0) as a bar height, 0–1, the way ears hear it. */
const level = (db: number | undefined) => {
  if (db === undefined || !Number.isFinite(db)) return 0;
  return Math.min(1, Math.max(0, (db + 55) / 50));
};

/** `levels` squeezed (or stretched) into `n` bars, loudest of each slice. */
export function toBars(levels: number[], n = WAVE_BARS): number[] {
  if (!levels.length) return Array.from({ length: n }, () => 0.08);
  return Array.from({ length: n }, (_, i) => {
    const from = Math.floor((i / n) * levels.length);
    const to = Math.max(from + 1, Math.floor(((i + 1) / n) * levels.length));
    let peak = 0;
    for (let j = from; j < to && j < levels.length; j++) peak = Math.max(peak, levels[j]);
    return Math.max(0.08, Math.round(peak * 100) / 100);
  });
}

/** Recording, then back to playing out loud (iOS plays quietly while it may record). */
async function audioMode(recording: boolean) {
  await setAudioModeAsync({ allowsRecording: recording, playsInSilentMode: true });
}

const NO_MIC = 'PicCap cần quyền micro để ghi âm. Hãy bật trong Cài đặt.';

export type RecorderPhase = 'idle' | 'recording' | 'done';

/**
 * Records up to a minute of voice: the live loudness for a moving waveform, the time,
 * and at the end a clip ready to send (the file, its length, its bars). Stops by
 * itself at a minute.
 */
export function useVoiceRecorder() {
  const recorder = useAudioRecorder(OPTIONS);
  const state = useAudioRecorderState(recorder, 80);
  const [phase, setPhase] = useState<RecorderPhase>('idle');
  const [clip, setClip] = useState<VoiceClip | null>(null);
  const [error, setError] = useState<string | null>(null);
  const started = useRef(0);

  // How loud it is, sampled each time the recorder reports (~12 times a second).
  const recording = phase === 'recording' && state.isRecording;
  const [samples, setSamples] = useState<number[]>([]);
  const [lastTick, setLastTick] = useState(0);
  if (recording && state.durationMillis !== lastTick) {
    setLastTick(state.durationMillis);
    setSamples([...samples, level(state.metering)]);
  }
  /** The last few seconds, for the moving waveform. */
  const live = samples.slice(-WAVE_BARS);

  const elapsedMs = phase === 'recording' ? state.durationMillis : (clip?.durationMs ?? 0);

  /** Starts recording; on failure the reason (also kept in `error`), else null. */
  async function start(): Promise<string | null> {
    setError(null);
    const { granted } = await requestRecordingPermissionsAsync();
    if (!granted) {
      setError(NO_MIC);
      return NO_MIC;
    }
    try {
      await audioMode(true);
      await recorder.prepareToRecordAsync();
      recorder.record();
      started.current = Date.now();
      setSamples([]);
      setLastTick(0);
      setClip(null);
      setPhase('recording');
      return null;
    } catch (e) {
      const why = (e as Error).message || 'Không ghi âm được';
      setError(why);
      await audioMode(false).catch(() => {});
      return why;
    }
  }

  /** Stops and keeps the recording (null when it was too short to keep). */
  async function stop(): Promise<VoiceClip | null> {
    if (phase !== 'recording') return clip;
    const durationMs = Math.min(
      MAX_VOICE_MS,
      recorder.getStatus().durationMillis || Date.now() - started.current,
    );
    await recorder.stop();
    await audioMode(false).catch(() => {});
    const uri = recorder.uri;
    if (!uri || durationMs < MIN_VOICE_MS) {
      setPhase('idle');
      setError(uri ? 'Ghi âm quá ngắn — giữ lâu hơn một chút nhé' : 'Không ghi âm được');
      return null;
    }
    const done = { uri, durationMs, waveform: toBars(samples) };
    setClip(done);
    setPhase('done');
    return done;
  }

  /** Throws the recording away (also while recording). */
  async function discard() {
    if (phase === 'recording') {
      await recorder.stop().catch(() => {});
      await audioMode(false).catch(() => {});
    }
    setClip(null);
    setSamples([]);
    setPhase('idle');
    setError(null);
  }

  // A minute: stop by itself.
  const reachedMax = phase === 'recording' && state.durationMillis >= MAX_VOICE_MS;
  useEffect(() => {
    if (reachedMax) void stop();
    // stop() reads the latest state when it runs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reachedMax]);

  // Leaving mid-recording: don't keep the microphone on.
  useEffect(
    () => () => {
      void recorder.stop().catch(() => {});
      void audioMode(false).catch(() => {});
    },
    [recorder],
  );

  return { phase, clip, elapsedMs, live, error, start, stop, discard };
}

/** 65000 → "1:05". */
export function formatClock(ms: number) {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
