import { createHash } from 'node:crypto';

/**
 * The "Gặp gỡ" screen, opened in the app's WebView at
 * `/meet#token=<jwt>&mode=<strangers|friends>&radius=<km>&lat=..&lng=..&kw=..`
 * (the fragment never reaches the server). One WebRTC peer connection at a time:
 * swipe up (or "Tiếp") and the server pairs you with the next person. The camera and
 * microphone start off and are asked for only when turned on; until then the other
 * person sees this one's avatar and profile card.
 *
 * Kept free of backticks and `${`: it lives inside a template literal.
 */
export const MEET_PAGE = `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, user-scalable=no">
<title>PicCap · Gặp gỡ</title>
<style>
  :root { color-scheme: dark; --accent: #ff5c7a; }
  * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
  html, body { margin: 0; height: 100%; background: #0b0b0f; color: #fff; overflow: hidden;
    font: 15px/1.4 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    touch-action: none; user-select: none; -webkit-user-select: none; }
  /* Only transform and opacity animate: the GPU does them without repainting. */
  /* Two halves: them on top, me below. */
  #stage { position: absolute; left: 0; right: 0; top: 0; height: 50%; overflow: hidden; transition: transform .28s ease, opacity .28s ease; will-change: transform; }
  #stage.out { transform: translateY(-60%); opacity: 0; }
  #remote { width: 100%; height: 100%; object-fit: cover; display: block; background: #0b0b0f; }
  #remote.mirror { transform: scaleX(-1); }
  #stage.waiting #remote, #stage.nocam #remote { visibility: hidden; }
  /* Their card while their camera is off (or before it comes on). */
  #card { position: absolute; inset: 0; display: none; flex-direction: column; align-items: center;
    justify-content: center; gap: 6px; padding: calc(env(safe-area-inset-top) + 56px) 24px 40px; text-align: center;
    cursor: pointer;
    background: radial-gradient(circle at 50% 35%, #3a1624 0, #0b0b0f 70%); }
  #stage.nocam #card { display: flex; }
  #cardAvatar { width: 112px; height: 112px; border-radius: 50%; display: grid; place-items: center;
    font-size: 46px; font-weight: 800; margin-bottom: 4px; border: 4px solid rgba(255,255,255,.18);
    background: linear-gradient(135deg, #ff4d7a, #ff9a5c) center / cover; }
  #cardName { font-size: 24px; font-weight: 800; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  #cardMeta { color: #d0d0da; }
  #cardTags { display: flex; flex-wrap: wrap; justify-content: center; gap: 6px; max-width: 320px; }
  #cardTags span { padding: 4px 12px; border-radius: 999px; background: rgba(255,92,122,.22);
    color: #ff9ab0; font-weight: 700; font-size: 13px; }
  #cardCam { display: flex; align-items: center; gap: 6px; margin-top: 10px; color: #a1a1ae; font-size: 13px; }
  #cardCam svg { width: 18px; height: 18px; fill: currentColor; }
  /* My half: my camera, or my own card while it is off. */
  #self { position: absolute; left: 0; right: 0; top: 50%; bottom: 0; overflow: hidden; z-index: 2;
    background: #121218; border-top: 2px solid rgba(255,255,255,.08); }
  #self video { width: 100%; height: 100%; object-fit: cover; transform: scaleX(-1); }
  #self.back video { transform: none; }
  #self.off video { visibility: hidden; }
  #selfOff { position: absolute; inset: 0; display: none; flex-direction: column; align-items: center;
    justify-content: center; gap: 6px; padding: 0 24px 80px; text-align: center;
    background: radial-gradient(circle at 50% 30%, #1d2238 0, #121218 70%); }
  #self.off #selfOff { display: flex; }
  #meAvatar { width: 96px; height: 96px; border-radius: 50%; display: grid; place-items: center; font-size: 40px;
    font-weight: 800; border: 3px solid rgba(255,255,255,.16);
    background: linear-gradient(135deg, #6b7bff, #3dd5f3) center / cover; }
  #meName { font-size: 20px; font-weight: 800; }
  #meHint { display: flex; align-items: center; gap: 6px; color: #a1a1ae; font-size: 13px; }
  #meHint svg { width: 16px; height: 16px; fill: currentColor; }
  #meTag { position: absolute; left: 14px; top: 12px; z-index: 3; padding: 3px 10px; border-radius: 999px;
    background: rgba(0,0,0,.5); font-size: 12px; font-weight: 700; }
  #status { position: absolute; left: 24px; right: 24px; top: 0; height: 50%; z-index: 4; display: none;
    flex-direction: column; align-items: center; justify-content: center; text-align: center;
    padding-top: calc(env(safe-area-inset-top) + 24px); }
  body.searching #status { display: flex; }
  #status h1 { margin: 0 0 6px; font-size: 24px; }
  #status p { margin: 0; color: #d0d0da; }
  /* Searching: the PicCap mark breathing, with sonar rings going out from it. */
  .radar { width: 150px; height: 150px; margin: 0 auto 8px; position: relative; display: grid; place-items: center; }
  .radar .ring { position: absolute; inset: 0; border-radius: 50%; border: 2px solid var(--accent);
    opacity: 0; animation: radar 2.4s ease-out infinite; will-change: transform, opacity; }
  .radar .ring:nth-child(2) { animation-delay: .8s; }
  .radar .ring:nth-child(3) { animation-delay: 1.6s; }
  @keyframes radar { from { transform: scale(.35); opacity: .9; } to { transform: scale(1); opacity: 0; } }
  .logo { position: relative; width: 84px; height: 84px; animation: breathe 2.4s ease-in-out infinite;
    will-change: transform; }
  .logo .halo { position: absolute; inset: -10px; border-radius: 36px;
    background: radial-gradient(circle, rgba(255,92,122,.55), transparent 70%);
    animation: halo 2.4s ease-in-out infinite; will-change: opacity; }
  .logo .mark { position: absolute; inset: 0; border-radius: 27px; display: grid; place-items: center;
    background: linear-gradient(135deg, #ff5c7a, #ff9a5c); box-shadow: 0 10px 30px rgba(255,92,122,.35); }
  .logo .frame { width: 40px; height: 40px; border-radius: 13px; border: 6px solid #fff; display: grid; place-items: center; }
  .logo .dot { width: 9px; height: 9px; border-radius: 50%; background: #fff;
    animation: blink 2.9s ease-in-out infinite; will-change: transform, opacity; }
  @keyframes breathe { 0%,100% { transform: scale(.94); } 50% { transform: scale(1.04); } }
  @keyframes halo { 0%,100% { opacity: .35; } 50% { opacity: .8; } }
  @keyframes blink { 0%,86%,100% { transform: scale(1); opacity: 1; } 91% { transform: scale(.2); opacity: .2; } }
  .brand { font-weight: 800; font-size: 20px; letter-spacing: -.5px; margin-bottom: 10px; }
  .brand span { color: var(--accent); }
  #peer { position: absolute; left: 14px; top: calc(env(safe-area-inset-top) + 12px); z-index: 5;
    display: none; align-items: center; gap: 10px; padding: 6px 14px 6px 6px; border-radius: 999px;
    background: rgba(0,0,0,.5); max-width: calc(100% - 80px); cursor: pointer; }
  body.matched #peer { display: flex; }
  #peerAvatar { width: 40px; height: 40px; border-radius: 50%; flex: none; display: grid; place-items: center;
    font-weight: 800; background: linear-gradient(135deg, #ff4d7a, #ff9a5c) center / cover; }
  #peerName { font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  #peerMeta { font-size: 12px; color: #d0d0da; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  #mode { padding: 0 60px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  #mode { position: absolute; left: 0; right: 0; top: calc(env(safe-area-inset-top) + 18px); z-index: 4;
    text-align: center; font-weight: 700; color: rgba(255,255,255,.8); display: none; }
  body.searching #mode { display: block; }
  #hint { position: absolute; left: 0; right: 0; bottom: calc(50% + 10px); z-index: 5; pointer-events: none;
    text-align: center; color: rgba(255,255,255,.75); font-size: 13px; display: none; }
  body.matched #hint { display: block; animation: bob 1.6s ease-in-out infinite; }
  @keyframes bob { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-6px); } }
  /* Round buttons: mine in the bar under my half; "Dừng" and "Kết bạn" on theirs. */
  .rb { width: 48px; height: 48px; border-radius: 50%; border: 0; color: #fff; padding: 0;
    background: rgba(255,255,255,.16); display: grid; place-items: center; font: inherit;
    -webkit-backdrop-filter: none; }
  .rb svg { width: 24px; height: 24px; fill: currentColor; }
  .rb.off { background: rgba(255,255,255,.92); color: #111; }
  .rb:disabled { opacity: .4; }
  .rb[hidden] { display: none; }
  .rb:active, #next:active { transform: scale(.92); }
  #bar { position: absolute; left: 0; right: 0; bottom: 0; z-index: 6; display: flex;
    align-items: center; justify-content: space-between; gap: 12px;
    padding: 14px 16px calc(env(safe-area-inset-bottom) + 14px);
    background: linear-gradient(transparent, rgba(0,0,0,.55)); }
  #bar .tools { display: flex; gap: 10px; }
  #next { height: 52px; padding: 0 22px; border: 0; border-radius: 999px; display: flex; align-items: center;
    gap: 6px; font: inherit; font-size: 16px; font-weight: 800; color: #fff; background: var(--accent);
    box-shadow: 0 6px 18px rgba(255,92,122,.35); }
  #next svg { width: 22px; height: 22px; fill: currentColor; }
  #stop { position: absolute; z-index: 7; right: 12px; top: calc(env(safe-area-inset-top) + 12px);
    width: 38px; height: 38px; background: rgba(0,0,0,.45); }
  #stop svg { width: 20px; height: 20px; }
  #like { position: absolute; z-index: 6; right: 14px; bottom: calc(50% + 14px); width: 44px; height: 44px;
    background: rgba(0,0,0,.45); display: none; }
  body.matched #like { display: grid; }
  #like svg { width: 22px; height: 22px; }
  #like.sent, #like.friends { color: var(--accent); }
  #like:disabled { opacity: 1; }
  #toast { position: absolute; left: 50%; top: 50%; margin-top: -20px; transform: translateX(-50%); z-index: 7;
    padding: 10px 18px; border-radius: 999px; background: rgba(0,0,0,.75); font-size: 15px; font-weight: 600;
    opacity: 0; transition: opacity .25s; pointer-events: none; white-space: nowrap; }
  /* Wide screens (the web app): side by side, them on the left, me on the right. */
  @media (min-width: 760px) and (min-aspect-ratio: 1/1) {
    #stage, #status { top: 0; bottom: 0; left: 0; right: auto; width: 50%; height: auto; }
    #self { top: 0; left: 50%; border-top: 0; border-left: 2px solid rgba(255,255,255,.08); }
    #mode { right: 50%; }
    #hint { right: 50%; bottom: calc(env(safe-area-inset-bottom) + 24px); }
    #bar { left: 50%; }
    #stop { right: calc(50% + 12px); }
    #like { right: calc(50% + 14px); bottom: calc(env(safe-area-inset-bottom) + 20px); }
    #peer { max-width: calc(50% - 80px); }
    #toast { top: 40%; }
  }
  /* Their profile: basic info and their 3 latest photos (if they allow it). */
  #sheet { position: absolute; inset: 0; z-index: 20; display: none; }
  #sheet.open { display: block; }
  #sheetBg { position: absolute; inset: 0; background: rgba(0,0,0,.6); animation: fade .2s ease; }
  #sheetBox { position: absolute; left: 0; right: 0; bottom: 0; max-height: 88%; overflow-y: auto;
    padding: 12px 20px calc(env(safe-area-inset-bottom) + 20px); border-radius: 24px 24px 0 0;
    background: #17171d; animation: up .25s ease; touch-action: pan-y; }
  @keyframes fade { from { opacity: 0; } }
  @keyframes up { from { transform: translateY(100%); } }
  #sheetBox .grab { width: 40px; height: 5px; border-radius: 3px; background: #3a3a44; margin: 0 auto 14px; }
  #sheetClose { position: absolute; right: 14px; top: 12px; width: 34px; height: 34px; border-radius: 50%;
    border: 0; background: #2a2a33; color: #fff; font-size: 18px; }
  #sAvatar { width: 92px; height: 92px; border-radius: 50%; margin: 0 auto 10px; display: grid; place-items: center;
    font-size: 38px; font-weight: 800; background: linear-gradient(135deg, #ff4d7a, #ff9a5c) center / cover; }
  #sName { text-align: center; font-size: 22px; font-weight: 800; }
  #sMeta { text-align: center; color: #a1a1ae; margin-top: 2px; }
  #sTags { display: flex; flex-wrap: wrap; justify-content: center; gap: 6px; margin-top: 10px; }
  #sTags span { padding: 4px 12px; border-radius: 999px; background: rgba(255,92,122,.22); color: #ff9ab0;
    font-weight: 700; font-size: 13px; }
  #sPhotosTitle { margin: 18px 0 8px; font-weight: 700; color: #d0d0da; }
  #sPhotos { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
  #sPhotos img { width: 100%; aspect-ratio: 1; object-fit: cover; border-radius: 12px; background: #24242c; display: block; }
  #sEmpty { color: #6b6b78; font-size: 14px; text-align: center; padding: 18px 0; display: none; }
  #sLike { width: 100%; margin-top: 18px; height: 50px; border: 0; border-radius: 14px; font: inherit;
    font-weight: 800; color: #fff; background: var(--accent); }
  #sLike:disabled { background: #2a2a33; color: #a1a1ae; }
  /* Wide screens: a centred card instead of a sheet across the whole width. */
  @media (min-width: 760px) {
    #sheetBox { left: 50%; right: auto; bottom: 50%; width: min(480px, calc(100% - 32px));
      max-height: calc(100% - 48px); border-radius: 24px; transform: translate(-50%, 50%);
      animation: pop .2s ease; padding-bottom: 20px; }
    #sheetBox .grab { display: none; }
    @keyframes pop { from { opacity: 0; transform: translate(-50%, 50%) scale(.96); } }
  }
</style>
</head>
<body class="searching">
<div id="stage" class="waiting">
  <video id="remote" autoplay playsinline></video>
  <div id="card">
    <div id="cardAvatar"></div>
    <div id="cardName"></div>
    <div id="cardMeta"></div>
    <div id="cardTags"></div>
    <div id="cardCam"><svg viewBox="0 0 24 24"><path d="M21 6.5l-4 4V7a1 1 0 0 0-1-1H9.82L21 17.18V6.5zM3.27 2 2 3.27 4.73 6H4a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h12c.21 0 .39-.08.54-.18L19.73 21 21 19.73 3.27 2z"/></svg><span id="cardCamText">Đang tắt camera</span></div>
  </div>
</div>
<div id="self"><video id="selfVideo" autoplay playsinline muted></video><div id="meTag">Bạn</div><div id="selfOff"><div id="meAvatar"></div><div id="meName"></div><div id="meHint"><svg viewBox="0 0 24 24"><path d="M21 6.5l-4 4V7a1 1 0 0 0-1-1H9.82L21 17.18V6.5zM3.27 2 2 3.27 4.73 6H4a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h12c.21 0 .39-.08.54-.18L19.73 21 21 19.73 3.27 2z"/></svg>Camera đang tắt · bấm nút camera để bật</div></div></div>
<div id="mode"></div>
<div id="status"><div class="radar"><i class="ring"></i><i class="ring"></i><i class="ring"></i><div class="logo"><div class="halo"></div><div class="mark"><div class="frame"><div class="dot"></div></div></div></div></div><div class="brand">Pic<span>Cap</span></div><h1 id="statusTitle">Đang tìm…</h1><p id="statusText">Đang kết nối</p></div>
<div id="peer"><div id="peerAvatar"></div><div style="min-width:0"><div id="peerName"></div><div id="peerMeta"></div></div></div>
<div id="hint">Vuốt lên để gặp người tiếp theo</div>
<div id="bar">
  <div class="tools"><button id="cam" class="rb off" aria-label="Bật camera"><svg viewBox="0 0 24 24"><path d="M17 10.5V7a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-3.5l4 4v-11l-4 4z"/></svg></button><button id="mic" class="rb off" aria-label="Bật micro"><svg viewBox="0 0 24 24"><path d="M12 14a3 3 0 0 0 3-3V5a3 3 0 1 0-6 0v6a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-3.08A7 7 0 0 0 19 11h-2z"/></svg></button><button id="flip" class="rb" aria-label="Đổi camera" hidden><svg viewBox="0 0 24 24"><path d="M20 5h-3.17L15 3H9L7.17 5H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2zm-5 11.5V14H9v2.5L5.5 13 9 9.5V12h6V9.5l3.5 3.5-3.5 3.5z"/></svg></button></div>
  <button id="next" aria-label="Tiếp">Tiếp <svg viewBox="0 0 24 24"><path d="M4 18l8.5-6L4 6v12zm9-12v12l8.5-6L13 6z"/></svg></button>
</div>
<button id="stop" class="rb" aria-label="Dừng"><svg viewBox="0 0 24 24"><path d="M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/></svg></button>
<button id="like" class="rb" aria-label="Kết bạn" disabled><svg viewBox="0 0 24 24"><path d="M15 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm-9-2V7H4v3H1v2h3v3h2v-3h3v-2H6zm9 4c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/></svg></button>
<div id="toast"></div>
<div id="sheet" role="dialog" aria-modal="true">
  <div id="sheetBg"></div>
  <div id="sheetBox">
    <div class="grab"></div>
    <button id="sheetClose" aria-label="Đóng">✕</button>
    <div id="sAvatar"></div>
    <div id="sName"></div>
    <div id="sMeta"></div>
    <div id="sTags"></div>
    <div id="sPhotosTitle">Ảnh gần đây</div>
    <div id="sPhotos"></div>
    <div id="sEmpty"></div>
    <button id="sLike">Kết bạn</button>
  </div>
</div>
<script>
(function () {
  var params = new URLSearchParams(location.hash.slice(1));
  var token = params.get('token');
  var mode = params.get('mode') === 'friends' ? 'friends' : 'strangers';
  var radius = Number(params.get('radius')) || null;
  var lat = params.has('lat') ? Number(params.get('lat')) : null;
  var lng = params.has('lng') ? Number(params.get('lng')) : null;
  var keywords = mode === 'strangers' ? params.getAll('kw') : [];
  history.replaceState(null, '', location.pathname); // The token leaves the address bar.

  function $(id) { return document.getElementById(id); }
  var body = document.body;
  var stage = $('stage');
  var remote = $('remote');
  var selfBox = $('self');
  var selfVideo = $('selfVideo');
  var statusTitle = $('statusTitle');
  var statusText = $('statusText');
  var likeBtn = $('like');
  var camBtn = $('cam');
  // '' (not asked), 'sent' or 'friends'; kept apart from the button's classes.
  var likeState = '';
  function setLike(state) {
    likeState = state;
    likeBtn.classList.toggle('sent', state === 'sent');
    likeBtn.classList.toggle('friends', state === 'friends');
  }
  var flipBtn = $('flip');
  var facing = 'user';
  var micBtn = $('mic');
  var toastEl = $('toast');
  $('mode').textContent = mode === 'friends'
    ? 'Lướt bạn bè'
    : (radius ? 'Người lạ trong ' + radius + ' km' : 'Người lạ khắp nơi')
      + (keywords.length ? ' · #' + keywords.join(' #') : '');

  var ws = null;
  var pc = null;
  var matchId = null;
  var queue = [];
  var iceServers = [{ urls: 'stun:stun.l.google.com:19302' }];
  var closed = false;
  // Camera and microphone start off: they are asked for only when turned on.
  var videoTrack = null;
  var audioTrack = null;
  var peerState = { cam: false, mic: false };
  var peer = null; // Who I'm matched with (as the server described them).
  function api(path) {
    return fetch(path, { headers: {
      Authorization: 'Bearer ' + token,
      // ngrok's free plan puts a warning page in front unless told not to.
      'ngrok-skip-browser-warning': '1',
    } }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); });
  }

  function post(msg) {
    if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(msg));
    // In the web app the page sits in an iframe instead.
    else if (window.parent !== window) window.parent.postMessage(JSON.stringify(msg), '*');
  }
  function toast(text) {
    toastEl.textContent = text;
    toastEl.style.opacity = 1;
    clearTimeout(toast.t);
    toast.t = setTimeout(function () { toastEl.style.opacity = 0; }, 2200);
  }
  function send(msg) {
    if (ws && ws.readyState === 1) ws.send(JSON.stringify(msg));
  }
  function signal(data) {
    if (matchId) send({ type: 'meet.signal', matchId: matchId, data: data });
  }
  function haptic() { post({ type: 'haptic' }); }
  function myState() {
    return { cam: !!videoTrack, mic: !!audioTrack, front: !!videoTrack && facing === 'user' };
  }

  function searching(title, text) {
    dropPeer();
    body.className = 'searching';
    stage.className = 'waiting';
    statusTitle.textContent = title || 'Đang tìm…';
    statusText.textContent = text || '';
  }
  function dropPeer() {
    peer = null;
    closeSheet();
    if (pc) { pc.onicecandidate = pc.ontrack = pc.onconnectionstatechange = null; pc.close(); }
    pc = null;
    matchId = null;
    queue = [];
    remote.srcObject = null;
    peerState = { cam: false, mic: false };
  }
  function finish(reason) {
    if (closed) return;
    closed = true;
    send({ type: 'meet.leave' });
    dropPeer();
    if (videoTrack) videoTrack.stop();
    if (audioTrack) audioTrack.stop();
    post({ type: 'ended', reason: reason || '' });
  }

  function setAvatar(el, p, name) {
    el.textContent = '';
    el.style.backgroundImage = '';
    if (p.avatarUrl && /^(https:|\\/)/.test(p.avatarUrl))
      el.style.backgroundImage = 'url("' + p.avatarUrl.replace(/"/g, '') + '")';
    else el.textContent = (name.trim()[0] || '?').toUpperCase();
  }

  /** Who they are: the small chip on top, and the big card while their camera is off. */
  function showPeer(p) {
    peer = p;
    var name = p.displayName || 'Ai đó';
    var meta = [];
    if (p.friend) meta.push('Bạn bè' + (p.username ? ' · @' + p.username : ''));
    if (p.distanceKm) meta.push(p.distanceKm <= 1 ? 'Dưới 1 km' : 'Cách ~' + p.distanceKm + ' km');
    $('peerName').textContent = name;
    $('peerMeta').textContent = (p.shared && p.shared.length ? '#' + p.shared.join(' #') + ' · ' : '')
      + (meta.join(' · ') || 'Người lạ');
    setAvatar($('peerAvatar'), p, name);
    setAvatar($('cardAvatar'), p, name);
    $('cardName').textContent = name;
    $('cardMeta').textContent = meta.join(' · ') || (mode === 'friends' ? 'Bạn bè' : 'Người lạ');
    var tags = $('cardTags');
    tags.textContent = '';
    (p.shared || []).forEach(function (k) {
      var t = document.createElement('span');
      t.textContent = '#' + k;
      tags.appendChild(t);
    });
    setLike(p.friend ? 'friends' : '');
    likeBtn.disabled = !!p.friend;
  }

  /** Their profile sheet: what I know of them, then their latest photos from the server. */
  var sheet = $('sheet');
  function closeSheet() { sheet.className = ''; }
  function openSheet() {
    if (!peer || !matchId) return;
    var p = peer;
    var name = p.displayName || 'Ai đó';
    setAvatar($('sAvatar'), p, name);
    $('sName').textContent = name;
    $('sMeta').textContent = $('cardMeta').textContent;
    var tags = $('sTags');
    tags.textContent = '';
    (p.shared || []).forEach(function (k) {
      var t = document.createElement('span');
      t.textContent = '#' + k;
      tags.appendChild(t);
    });
    var photos = $('sPhotos');
    var empty = $('sEmpty');
    photos.textContent = '';
    empty.style.display = 'block';
    empty.textContent = 'Đang tải ảnh…';
    syncSheetLike();
    sheet.className = 'open';
    api('/meet/profile/' + encodeURIComponent(p.id))
      .then(function (r) {
        if (peer !== p) return;
        r.photos.forEach(function (url) {
          var img = document.createElement('img');
          img.alt = '';
          img.loading = 'lazy';
          img.src = url;
          photos.appendChild(img);
        });
        empty.style.display = r.photos.length ? 'none' : 'block';
        empty.textContent = r.hidden
          ? 'Người này chưa cho người lạ xem ảnh'
          : 'Chưa có ảnh nào';
      })
      .catch(function () { if (peer === p) empty.textContent = 'Không tải được ảnh'; });
  }
  function syncSheetLike() {
    var b = $('sLike');
    var c = likeState;
    b.disabled = !!c;
    b.textContent = c === 'friends' ? 'Đã là bạn bè' : c === 'sent' ? 'Đã gửi lời mời' : 'Kết bạn';
  }
  $('peer').onclick = openSheet;
  $('card').onclick = openSheet;
  $('sheetBg').onclick = closeSheet;
  $('sheetClose').onclick = closeSheet;
  $('sLike').onclick = function () { likeBtn.onclick(); };

  /** My own card, for my half while my camera is off (the server sends it on joining). */
  function showMe(me) {
    var name = me.displayName || 'Bạn';
    setAvatar($('meAvatar'), me, name);
    $('meName').textContent = name;
  }

  /** Their video when their camera is on; otherwise their card (their voice still plays). */
  function showPeerState() {
    var cam = peerState.cam;
    stage.className = cam ? '' : 'nocam';
    // Their front camera shown as they see it themselves (mirrored), not reversed.
    remote.classList.toggle('mirror', !!peerState.front);
    $('cardCamText').textContent = peerState.mic ? 'Camera tắt · đang bật micro' : 'Đang tắt camera';
  }

  /** What this phone sends: the tracks that are on (none at first). */
  function syncSenders() {
    if (!pc) return;
    pc.getTransceivers().forEach(function (t) {
      var kind = t.receiver && t.receiver.track && t.receiver.track.kind;
      var track = kind === 'video' ? videoTrack : kind === 'audio' ? audioTrack : null;
      if (t.sender) t.sender.replaceTrack(track).catch(function () {});
    });
  }

  function startPeer(m) {
    dropPeer();
    matchId = m.matchId;
    if (m.iceServers && m.iceServers.length) iceServers = m.iceServers;
    showPeer(m.peer);
    body.className = 'matched';
    stage.className = 'nocam';
    haptic();
    // A few candidates gathered ahead, so the video starts sooner.
    pc = new RTCPeerConnection({ iceServers: iceServers, iceCandidatePoolSize: 4 });
    var mine = pc;
    var incoming = new MediaStream();
    remote.srcObject = incoming;
    pc.onicecandidate = function (e) {
      if (e.candidate) signal({ candidate: e.candidate });
    };
    pc.ontrack = function (e) {
      incoming.addTrack(e.track);
      remote.play().catch(function () {});
    };
    pc.onconnectionstatechange = function () {
      // Video that can't get through is no reason to lose the match: their card
      // stays, and swiping on is up to the person.
      if (mine === pc && pc.connectionState === 'failed') {
        toast('Không kết nối được video, thử lại…');
        if (pc.restartIce) pc.restartIce();
      }
    };
    if (m.initiator) {
      // A video and an audio slot both ways, even with nothing to send yet: turning the
      // camera on later only swaps the track in, no new offer needed.
      pc.addTransceiver('video', { direction: 'sendrecv' });
      pc.addTransceiver('audio', { direction: 'sendrecv' });
      syncSenders();
      pc.createOffer()
        .then(function (offer) { return mine.setLocalDescription(offer); })
        .then(function () {
          if (mine === pc) signal({ description: mine.localDescription, state: myState() });
        })
        .catch(function (err) { console.warn(err); });
    }
    showPeerState();
  }

  async function onSignal(data) {
    var mine = pc;
    if (!mine) return;
    if (data.state) {
      peerState = { cam: !!data.state.cam, mic: !!data.state.mic, front: data.state.front !== false };
      showPeerState();
    }
    if (data.description) {
      await mine.setRemoteDescription(data.description);
      if (data.description.type === 'offer') {
        mine.getTransceivers().forEach(function (t) { t.direction = 'sendrecv'; });
        syncSenders();
        await mine.setLocalDescription(await mine.createAnswer());
        if (mine === pc) signal({ description: mine.localDescription, state: myState() });
      }
      while (queue.length) await mine.addIceCandidate(queue.shift()).catch(function () {});
    } else if (data.candidate) {
      if (mine.remoteDescription) await mine.addIceCandidate(data.candidate).catch(function () {});
      else queue.push(data.candidate);
    }
  }

  /** Asks for the camera or microphone only now, when turned on. */
  async function turnOn(kind) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      toast('Cần HTTPS (PUBLIC_URL) để bật camera, micro');
      return false;
    }
    var wantVideo = kind === 'video';
    // Turning the camera on is to talk: the microphone comes on with it.
    var wantAudio = kind === 'audio' || !audioTrack;
    try {
      var stream = await navigator.mediaDevices.getUserMedia({
        video: wantVideo ? { facingMode: facing, width: { ideal: 720 }, height: { ideal: 1280 } } : false,
        audio: wantAudio ? { echoCancellation: true, noiseSuppression: true } : false,
      });
      if (closed) { stream.getTracks().forEach(function (t) { t.stop(); }); return false; }
      var v = stream.getVideoTracks()[0];
      var a = stream.getAudioTracks()[0];
      if (v) { videoTrack = v; selfVideo.srcObject = new MediaStream([v]); }
      if (a && !audioTrack) audioTrack = a;
      else if (a) a.stop();
      return true;
    } catch (err) {
      toast(wantVideo ? 'Chưa có quyền camera' : 'Chưa có quyền micro');
      post({ type: 'mediaDenied', kind: kind });
      return false;
    }
  }

  function render() {
    camBtn.classList.toggle('off', !videoTrack);
    micBtn.classList.toggle('off', !audioTrack);
    camBtn.setAttribute('aria-label', videoTrack ? 'Tắt camera' : 'Bật camera');
    micBtn.setAttribute('aria-label', audioTrack ? 'Tắt micro' : 'Bật micro');
    selfBox.classList.toggle('off', !videoTrack);
    selfBox.classList.toggle('back', facing !== 'user');
    flipBtn.hidden = !videoTrack;
    syncSenders();
    signal({ state: myState() });
  }

  camBtn.onclick = async function () {
    if (videoTrack) {
      videoTrack.stop();
      videoTrack = null;
      selfVideo.srcObject = null;
    } else if (!(await turnOn('video'))) return;
    render();
  };
  /** Front or back camera: a new track swapped into the same video slot. */
  flipBtn.onclick = async function () {
    if (!videoTrack) return;
    var want = facing === 'user' ? 'environment' : 'user';
    try {
      var stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: want, width: { ideal: 720 }, height: { ideal: 1280 } },
      });
      var v = stream.getVideoTracks()[0];
      if (!v) return;
      videoTrack.stop();
      videoTrack = v;
      facing = want;
      selfVideo.srcObject = new MediaStream([v]);
      render();
    } catch (err) {
      toast('Không đổi được camera');
    }
  };
  micBtn.onclick = async function () {
    if (audioTrack) {
      audioTrack.stop();
      audioTrack = null;
    } else if (!(await turnOn('audio'))) return;
    toast(audioTrack ? 'Đã bật micro' : 'Đã tắt micro');
    render();
  };

  function join() {
    var m = { type: 'meet.join', mode: mode };
    if (radius) m.radiusKm = radius;
    if (keywords.length) m.keywords = keywords;
    if (lat !== null && lng !== null && isFinite(lat) && isFinite(lng)) { m.lat = lat; m.lng = lng; }
    send(m);
  }

  /** Why nobody fits yet, from the server's count of the others by reason. */
  var REASONS = {
    busy: 'đang trò chuyện với người khác',
    notFriends: 'chưa là bạn bè của bạn',
    mode: 'đang ở chế độ khác',
    noLocation: 'chưa bật vị trí (chọn Khắp nơi để gặp)',
    tooFar: 'ở ngoài phạm vi bạn chọn',
    keywords: 'không có từ khóa chung',
    skipped: 'vừa được bạn bỏ qua',
  };
  function waitingText(online, reasons) {
    var others = Math.max(0, (online || 1) - 1);
    if (!others)
      return mode === 'friends'
        ? 'Chưa có bạn bè nào đang lướt. Rủ bạn cùng mở Gặp gỡ nhé'
        : 'Chưa có ai khác đang lướt, chờ chút nhé';
    var parts = Object.keys(reasons).map(function (k) {
      return reasons[k] + ' người ' + (REASONS[k] || 'chưa hợp');
    });
    return others + ' người khác đang lướt' + (parts.length ? ': ' + parts.join('; ') : '');
  }

  var lastNext = 0;
  function next() {
    var now = Date.now();
    if (closed || now - lastNext < 600) return;
    lastNext = now;
    haptic();
    send({ type: 'meet.next' });
    dropPeer();
    stage.className = 'out';
    setTimeout(function () {
      if (!matchId) searching('Đang tìm người tiếp theo…', '');
    }, 180);
  }

  function connect() {
    var proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    ws = new WebSocket(proto + '//' + location.host + '/ws?token=' + encodeURIComponent(token));
    ws.onmessage = function (e) {
      var m;
      try { m = JSON.parse(e.data); } catch (err) { return; }
      if (m.type === 'ready') return join();
      if (m.type === 'meet.me') {
        showMe(m.me || {});
      } else if (m.type === 'meet.waiting') {
        if (body.className !== 'searching') searching();
        statusTitle.textContent = mode === 'friends' ? 'Đang chờ bạn bè…' : 'Đang tìm người lạ…';
        statusText.textContent = waitingText(m.online, m.reasons || {});
      } else if (m.type === 'meet.matched') {
        startPeer(m);
      } else if (m.type === 'meet.signal') {
        if (m.matchId === matchId) onSignal(m.data || {}).catch(function (err) { console.warn(err); });
      } else if (m.type === 'meet.partnerLeft') {
        toast('Người kia đã lướt tiếp');
        searching('Đang tìm người tiếp theo…', '');
      } else if (m.type === 'meet.liked') {
        if (m.matchId === matchId) { toast('💗 Họ muốn kết bạn với bạn!'); haptic(); }
      } else if (m.type === 'meet.likeSent') {
        if (m.matchId === matchId) { setLike('sent'); syncSheetLike(); toast('Đã gửi lời mời kết bạn'); }
      } else if (m.type === 'meet.friends') {
        if (m.matchId === matchId) { setLike('friends'); likeBtn.disabled = true; syncSheetLike(); }
        toast('🎉 Hai bạn đã là bạn PicCap!');
        haptic();
      } else if (m.type === 'meet.error') {
        toast(m.message || 'Có lỗi');
        if (/vị trí/.test(m.message || '')) setTimeout(function () { finish(m.message); }, 1500);
      }
    };
    ws.onclose = function (e) {
      if (!closed) finish(e.code === 4401 ? 'Phiên đăng nhập hết hạn' : 'Mất kết nối máy chủ');
    };
  }

  $('stop').onclick = function () { finish(''); };
  $('next').onclick = next;
  likeBtn.onclick = function () {
    if (!matchId || likeState) return;
    send({ type: 'meet.like' });
  };

  // Swipe up anywhere (but on the buttons) for the next person.
  var touchY = null;
  document.addEventListener('touchstart', function (e) {
    touchY = e.target.closest('#bar, #sheet, #self, .rb') ? null : e.touches[0].clientY;
  }, { passive: true });
  document.addEventListener('touchmove', function (e) {
    if (touchY === null || !matchId) return;
    var dy = Math.min(0, e.touches[0].clientY - touchY);
    stage.style.transition = 'none';
    stage.style.transform = 'translateY(' + dy + 'px)';
  }, { passive: true });
  document.addEventListener('touchend', function (e) {
    if (touchY === null) return;
    var dy = e.changedTouches[0].clientY - touchY;
    touchY = null;
    stage.style.transition = '';
    stage.style.transform = '';
    if (dy < -80 && matchId) next();
  });

  if (!token) return finish('Liên kết không hợp lệ');
  if (!window.RTCPeerConnection) return finish('Trình duyệt này không hỗ trợ Gặp gỡ');
  selfBox.classList.add('off');
  connect();
})();
</script>
</body>
</html>`;

const script = MEET_PAGE.slice(
  MEET_PAGE.indexOf('<script>') + '<script>'.length,
  MEET_PAGE.indexOf('</script>'),
);
const scriptHash = createHash('sha256').update(script).digest('base64');
/** Only its own inline script runs; it talks only to this server; avatars may be remote. */
export const MEET_PAGE_CSP = [
  "default-src 'none'",
  `script-src 'sha256-${scriptHash}'`,
  "style-src 'unsafe-inline'",
  "connect-src 'self'",
  "media-src 'self' blob: mediastream:",
  "img-src 'self' https: data: blob:",
  "base-uri 'none'",
  "form-action 'none'",
  // The web app shows it in an iframe. Framing is harmless: without the token in the
  // fragment, which only the app has, the page does nothing.
  'frame-ancestors *',
].join('; ');
