/**
 * expo-camera's web code checks `error instanceof OverconstrainedError` when the webcam
 * won't open. Some browsers (Firefox) don't have that class, so the check itself threw
 * "OverconstrainedError is not defined" and hid the real reason. Give them one.
 */
const g = globalThis as { OverconstrainedError?: unknown };
if (typeof g.OverconstrainedError === 'undefined') {
  g.OverconstrainedError = class OverconstrainedError extends Error {
    constraint: string;
    constructor(constraint = '', message = '') {
      super(message);
      this.name = 'OverconstrainedError';
      this.constraint = constraint;
    }
  };
}

/**
 * iPhone Safari and the camera preview. React never writes `muted` as an attribute
 * (only the property), and Safari decides about autoplay from the attributes: so the
 * live camera <video> stayed paused behind a ▶ button, and tapping it opened the
 * video full screen instead of in its frame. For every video showing a live stream
 * (in this page that's only the camera; calls run in their own framed page): mark it
 * inline and muted, start it, hide the ▶, and try again on the next touch if Safari
 * still said no (Low Power Mode).
 */
/**
 * An app, not a document: a long press (holding the shutter to record, holding a
 * photo) must not start selecting text, which on a phone painted the whole screen
 * blue/black, or open the copy / save-image menu. Typing fields and text marked
 * `selectable` (e.g. the 2-step secret) still select.
 */
if (typeof document !== 'undefined') {
  const noSelect = document.createElement('style');
  noSelect.textContent = `
    html, body {
      -webkit-user-select: none;
      user-select: none;
      -webkit-touch-callout: none;
      -webkit-tap-highlight-color: transparent;
    }
    input, textarea, [contenteditable="true"] {
      -webkit-user-select: text;
      user-select: text;
      -webkit-touch-callout: default;
    }`;
  document.head.appendChild(noSelect);
}

if (typeof document !== 'undefined') {
  const LIVE = 'piccap-live-video';
  const style = document.createElement('style');
  style.textContent = `
    video.${LIVE}::-webkit-media-controls,
    video.${LIVE}::-webkit-media-controls-start-playback-button,
    video.${LIVE}::-webkit-media-controls-overlay-play-button {
      display: none !important;
      -webkit-appearance: none;
    }`;
  document.head.appendChild(style);

  const isLive = (v: HTMLVideoElement) =>
    typeof MediaStream !== 'undefined' && v.srcObject instanceof MediaStream;

  const inline = (v: HTMLVideoElement) => {
    v.playsInline = true;
    v.setAttribute('playsinline', '');
    v.setAttribute('webkit-playsinline', '');
  };

  const start = (v: HTMLVideoElement) => {
    inline(v);
    v.classList.add(LIVE);
    // The camera's own picture: its sound, if any, is never meant to play back.
    v.muted = true;
    v.setAttribute('muted', '');
    v.controls = false;
    if (v.paused) v.play().catch(() => {});
  };

  // Inline before a stream is attached, so the first play() can't go full screen.
  new MutationObserver((records) => {
    for (const r of records)
      for (const node of r.addedNodes) {
        if (node instanceof HTMLVideoElement) inline(node);
        else if (node instanceof Element) node.querySelectorAll('video').forEach(inline);
      }
  }).observe(document.documentElement, { childList: true, subtree: true });

  // Attaching a stream (srcObject) starts loading: that's when it can play.
  for (const type of ['loadstart', 'loadedmetadata'])
    document.addEventListener(
      type,
      (e) => {
        const v = e.target;
        if (v instanceof HTMLVideoElement && isLive(v)) start(v);
      },
      true,
    );

  // Safari refused to start one: a touch anywhere counts as permission.
  const retry = () =>
    document.querySelectorAll<HTMLVideoElement>(`video.${LIVE}`).forEach((v) => {
      if (v.paused && isLive(v)) v.play().catch(() => {});
    });
  document.addEventListener('touchend', retry, true);
  document.addEventListener('click', retry, true);
}

export {};
