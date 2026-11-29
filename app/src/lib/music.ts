import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { prefs } from './prefs';
import type { Song } from './types';

const MUTED_KEY = 'music-muted';

/**
 * One player for the whole app: only the moment on screen (or the song being tried in
 * the picker) plays, and whoever asked last owns it.
 */
let player: AudioPlayer | null = null;
let loadedUrl: string | null = null;
let owner: symbol | null = null;

let muted = false;
let mutedLoaded = false;
const mutedListeners = new Set<(m: boolean) => void>();

function getPlayer() {
  if (!player) {
    player = createAudioPlayer(null);
    player.loop = true;
    // Play even with the iPhone's silent switch on, like a video would.
    void setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});
  }
  return player;
}

function play(url: string, token: symbol) {
  const p = getPlayer();
  if (loadedUrl !== url) {
    p.replace({ uri: url });
    loadedUrl = url;
  } else if (owner !== token) {
    // The same song on another moment: start it over.
    void p.seekTo(0).catch(() => {});
  }
  owner = token;
  p.muted = muted;
  p.play();
}

function stop(token: symbol) {
  if (owner !== token) return;
  owner = null;
  player?.pause();
}

/**
 * Where the shared player is in `url`'s preview, in ms, or null when it isn't the one
 * playing (lyrics follow it).
 */
export function previewPositionMs(url: string): number | null {
  if (!player || owner === null || loadedUrl !== url) return null;
  return player.currentTime * 1000;
}

export function setMusicMuted(next: boolean) {
  muted = next;
  if (player) player.muted = next;
  for (const l of mutedListeners) l(next);
  void prefs.set(MUTED_KEY, next ? '1' : '0').catch(() => {});
}

/** Whether moments' music is muted: one switch for every moment, kept on the device. */
export function useMusicMuted() {
  const [value, setValue] = useState(muted);
  useEffect(() => {
    mutedListeners.add(setValue);
    if (!mutedLoaded) {
      mutedLoaded = true;
      prefs
        .get(MUTED_KEY)
        .then((v) => v === '1' && setMusicMuted(true))
        .catch(() => {});
    }
    return () => {
      mutedListeners.delete(setValue);
    };
  }, []);
  return value;
}

/**
 * Plays `song` while `playing` is true, the screen is in front and the app is open;
 * pauses as soon as any of those stops being true.
 */
export function useSongPlayback(song: Song | null | undefined, playing: boolean) {
  const token = useRef(Symbol('song'));
  const [focused, setFocused] = useState(true);
  const [appActive, setAppActive] = useState(AppState.currentState === 'active');

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setAppActive(s === 'active'));
    return () => sub.remove();
  }, []);

  const url = song?.previewUrl;
  const on = !!url && playing && focused && appActive;
  useEffect(() => {
    if (!on || !url) return;
    const t = token.current;
    play(url, t);
    return () => stop(t);
  }, [on, url]);

  return on;
}
