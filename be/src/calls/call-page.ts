import { createHash } from 'node:crypto';

/**
 * The video call screen, opened in the app's WebView at `/call#call=<id>&token=<jwt>`
 * (the fragment never reaches the server). It is plain WebRTC: the phone's camera,
 * one peer connection per other person, and the realtime socket for signalling.
 *
 * Kept free of backticks and `${`: it lives inside a template literal.
 */
export const CALL_PAGE = `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, user-scalable=no">
<title>PicCap · Gọi video</title>
<style>
  :root { color-scheme: dark; --accent: #ff5c7a; }
  * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
  html, body { margin: 0; height: 100%; background: #0b0b0f; color: #fff; overflow: hidden;
    font: 15px/1.4 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
  #grid { position: absolute; inset: 0; display: grid; gap: 4px; padding: 4px;
    padding-top: calc(env(safe-area-inset-top) + 4px); grid-template-columns: 1fr; }
  #grid.n2 { grid-template-rows: 1fr 1fr; }
  #grid.n3, #grid.n4 { grid-template-columns: 1fr 1fr; grid-template-rows: 1fr 1fr; }
  #grid.n5, #grid.n6 { grid-template-columns: 1fr 1fr; grid-template-rows: 1fr 1fr 1fr; }
  .tile { position: relative; border-radius: 18px; overflow: hidden; background: #1a1a22; min-height: 0; }
  .tile video { width: 100%; height: 100%; object-fit: cover; display: block; }
  .tile .name { position: absolute; left: 10px; bottom: 10px; padding: 4px 10px; border-radius: 999px;
    background: rgba(0,0,0,.5); font-size: 13px; font-weight: 600; }
  .tile .initial { position: absolute; inset: 0; display: grid; place-items: center; font-size: 44px;
    font-weight: 800; color: rgba(255,255,255,.85); }
  .tile .initial span { width: 96px; height: 96px; border-radius: 50%; display: grid; place-items: center;
    background: linear-gradient(135deg, #ff4d7a, #ff9a5c); }
  .tile.waiting video { visibility: hidden; }
  #self { position: absolute; right: 14px; top: calc(env(safe-area-inset-top) + 14px); width: 104px;
    height: 148px; border-radius: 16px; overflow: hidden; background: #222; z-index: 5;
    box-shadow: 0 6px 24px rgba(0,0,0,.5); border: 2px solid rgba(255,255,255,.25); }
  #self video { width: 100%; height: 100%; object-fit: cover; transform: scaleX(-1); }
  #self.back video { transform: none; }
  #self.off video { visibility: hidden; }
  #status { position: absolute; left: 0; right: 0; top: 38%; text-align: center; z-index: 4; }
  #status h1 { margin: 0 0 6px; font-size: 24px; }
  #status p { margin: 0; color: #a1a1ae; }
  /* Transform and opacity only (an animated box-shadow repaints every frame). */
  .pulse { position: relative; width: 112px; height: 112px; margin: 0 auto 18px; border-radius: 50%;
    background: linear-gradient(135deg, #ff4d7a, #ff9a5c); animation: pulse 1.6s ease-in-out infinite; }
  .pulse::after { content: ""; position: absolute; inset: 0; border-radius: 50%; background: rgba(255,92,122,.5);
    animation: ring 1.6s ease-out infinite; will-change: transform, opacity; }
  @keyframes pulse { 0%,100% { transform: scale(.92); } 50% { transform: scale(1); } }
  @keyframes ring { from { transform: scale(1); opacity: .6; } to { transform: scale(1.45); opacity: 0; } }
  #timer { position: absolute; left: 16px; top: calc(env(safe-area-inset-top) + 16px); z-index: 5;
    padding: 4px 12px; border-radius: 999px; background: rgba(0,0,0,.45); font-weight: 700;
    font-variant-numeric: tabular-nums; display: none; }
  #bar { position: absolute; left: 0; right: 0; bottom: 0; z-index: 6; display: flex; justify-content: center;
    gap: 18px; padding: 18px 0 calc(env(safe-area-inset-bottom) + 22px);
    background: linear-gradient(transparent, rgba(0,0,0,.65)); }
  #bar button { width: 60px; height: 60px; border-radius: 50%; border: 0; color: #fff;
    background: rgba(255,255,255,.18); display: grid; place-items: center; }
  #bar button.off { background: #fff; color: #111; }
  #bar button.end { background: #ff3b30; width: 68px; height: 68px; }
  #bar svg { width: 26px; height: 26px; fill: currentColor; }
  #toast { position: absolute; left: 50%; bottom: 130px; transform: translateX(-50%); z-index: 7;
    padding: 8px 16px; border-radius: 999px; background: rgba(0,0,0,.7); font-size: 14px;
    opacity: 0; transition: opacity .25s; pointer-events: none; white-space: nowrap; }
</style>
</head>
<body>
<div id="grid"></div>
<div id="status"><div class="pulse"></div><h1 id="statusTitle">Đang gọi…</h1><p id="statusText">Đang bật camera</p></div>
<div id="timer">00:00</div>
<div id="self"><video id="selfVideo" autoplay playsinline muted></video></div>
<div id="bar">
  <button id="mic" aria-label="Tắt micro"><svg viewBox="0 0 24 24"><path d="M12 14a3 3 0 0 0 3-3V5a3 3 0 1 0-6 0v6a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-3.08A7 7 0 0 0 19 11h-2z"/></svg></button>
  <button id="cam" aria-label="Tắt camera"><svg viewBox="0 0 24 24"><path d="M17 10.5V7a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-3.5l4 4v-11l-4 4z"/></svg></button>
  <button id="flip" aria-label="Đổi camera"><svg viewBox="0 0 24 24"><path d="M20 5h-3.17L15 3H9L7.17 5H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2zm-5 11.5V14H9v2.5L5.5 13 9 9.5V12h6V9.5l3.5 3.5-3.5 3.5z"/></svg></button>
  <button id="end" class="end" aria-label="Kết thúc"><svg viewBox="0 0 24 24"><path d="M12 9c-1.6 0-3.15.25-4.6.72v3.1c0 .39-.23.74-.56.9-.98.49-1.87 1.12-2.66 1.85a.99.99 0 0 1-1.4-.01L.29 13.08a.99.99 0 0 1 0-1.41C3.34 8.78 7.46 7 12 7s8.66 1.78 11.71 4.67a.99.99 0 0 1 0 1.41l-2.49 2.48a.99.99 0 0 1-1.4.01c-.79-.73-1.69-1.36-2.67-1.85a1 1 0 0 1-.56-.9v-3.1C15.15 9.25 13.6 9 12 9z"/></svg></button>
</div>
<div id="toast"></div>
<script>
(function () {
  var params = new URLSearchParams(location.hash.slice(1));
  var callId = params.get('call');
  var token = params.get('token');
  var title = params.get('title') || '';
  history.replaceState(null, '', location.pathname); // The token leaves the address bar.

  var grid = document.getElementById('grid');
  var statusBox = document.getElementById('status');
  var statusTitle = document.getElementById('statusTitle');
  var statusText = document.getElementById('statusText');
  var timerEl = document.getElementById('timer');
  var selfBox = document.getElementById('self');
  var selfVideo = document.getElementById('selfVideo');
  var toastEl = document.getElementById('toast');

  var ws = null;
  var local = null;
  var facing = 'user';
  var iceServers = [{ urls: 'stun:stun.l.google.com:19302' }];
  var peers = {}; // userId -> { pc, tile, video, user, queue: [] }
  var startedAt = 0;
  var closed = false;

  function post(msg) {
    if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(msg));
    // In the web app the page sits in an iframe instead.
    else if (window.parent !== window) window.parent.postMessage(JSON.stringify(msg), '*');
  }
  function toast(text) {
    toastEl.textContent = text;
    toastEl.style.opacity = 1;
    clearTimeout(toast.t);
    toast.t = setTimeout(function () { toastEl.style.opacity = 0; }, 2500);
  }
  function send(msg) {
    msg.callId = callId;
    if (ws && ws.readyState === 1) ws.send(JSON.stringify(msg));
  }
  function finish(reason) {
    if (closed) return;
    closed = true;
    send({ type: 'call.leave' });
    Object.keys(peers).forEach(drop);
    if (local) local.getTracks().forEach(function (t) { t.stop(); });
    statusBox.style.display = 'block';
    statusTitle.textContent = reason || 'Cuộc gọi đã kết thúc';
    statusText.textContent = '';
    setTimeout(function () { post({ type: 'ended' }); }, 600);
  }

  function layout() {
    var n = Object.keys(peers).length;
    grid.className = 'n' + Math.max(1, n);
    var connected = Object.keys(peers).some(function (id) { return peers[id].live; });
    statusBox.style.display = connected ? 'none' : 'block';
    if (connected && !startedAt) {
      startedAt = Date.now();
      timerEl.style.display = 'block';
    }
  }
  setInterval(function () {
    if (!startedAt) return;
    var s = Math.floor((Date.now() - startedAt) / 1000);
    timerEl.textContent = String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
  }, 1000);

  function tileFor(user) {
    var tile = document.createElement('div');
    tile.className = 'tile waiting';
    var initial = document.createElement('div');
    initial.className = 'initial';
    var circle = document.createElement('span');
    circle.textContent = ((user.displayName || '?').trim()[0] || '?').toUpperCase();
    initial.appendChild(circle);
    var video = document.createElement('video');
    video.autoplay = true;
    video.playsInline = true;
    video.setAttribute('playsinline', '');
    var name = document.createElement('div');
    name.className = 'name';
    name.textContent = user.displayName || '';
    tile.appendChild(initial);
    tile.appendChild(video);
    tile.appendChild(name);
    grid.appendChild(tile);
    return { tile: tile, video: video };
  }

  function peerFor(user) {
    if (peers[user.id]) return peers[user.id];
    var pc = new RTCPeerConnection({ iceServers: iceServers });
    var t = tileFor(user);
    var p = { pc: pc, tile: t.tile, video: t.video, user: user, queue: [], live: false };
    peers[user.id] = p;
    local.getTracks().forEach(function (track) { pc.addTrack(track, local); });
    pc.onicecandidate = function (e) {
      if (e.candidate) send({ type: 'call.signal', to: user.id, data: { candidate: e.candidate } });
    };
    pc.ontrack = function (e) {
      p.video.srcObject = e.streams[0];
      p.video.play().catch(function () {});
      p.tile.classList.remove('waiting');
      p.live = true;
      layout();
    };
    pc.onconnectionstatechange = function () {
      if (pc.connectionState === 'failed') {
        toast('Mất kết nối với ' + (user.displayName || 'một người'));
        pc.restartIce && pc.restartIce();
      }
    };
    layout();
    return p;
  }

  function drop(id) {
    var p = peers[id];
    if (!p) return;
    p.pc.close();
    p.tile.remove();
    delete peers[id];
    layout();
  }

  async function call(user) {
    var p = peerFor(user);
    var offer = await p.pc.createOffer();
    await p.pc.setLocalDescription(offer);
    send({ type: 'call.signal', to: user.id, data: { description: p.pc.localDescription } });
  }

  async function onSignal(from, data, fromUser) {
    var p = peers[from] || peerFor(fromUser || { id: from });
    if (data.description) {
      await p.pc.setRemoteDescription(data.description);
      if (data.description.type === 'offer') {
        await p.pc.setLocalDescription(await p.pc.createAnswer());
        send({ type: 'call.signal', to: from, data: { description: p.pc.localDescription } });
      }
      while (p.queue.length) await p.pc.addIceCandidate(p.queue.shift()).catch(function () {});
    } else if (data.candidate) {
      if (p.pc.remoteDescription) await p.pc.addIceCandidate(data.candidate).catch(function () {});
      else p.queue.push(data.candidate);
    }
  }

  var known = {}; // userId -> user, from call.peers / call.joined

  function connect() {
    var proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    ws = new WebSocket(proto + '//' + location.host + '/ws?token=' + encodeURIComponent(token));
    ws.onmessage = function (e) {
      var m;
      try { m = JSON.parse(e.data); } catch (err) { return; }
      if (m.type === 'ready') return send({ type: 'call.join' });
      if (m.callId !== callId) return;
      if (m.type === 'call.peers') {
        if (m.iceServers && m.iceServers.length) iceServers = m.iceServers;
        var others = m.peers; // Everyone already in the call (not me).
        others.forEach(function (u) { known[u.id] = u; call(u); });
        statusTitle.textContent = others.length ? 'Đang kết nối…' : (title || 'Đang gọi…');
        statusText.textContent = others.length ? '' : 'Đang chờ bắt máy';
      } else if (m.type === 'call.joined') {
        known[m.user.id] = m.user;
        statusTitle.textContent = 'Đang kết nối…';
        statusText.textContent = m.user.displayName || '';
        toast((m.user.displayName || 'Một người') + ' đã vào cuộc gọi');
      } else if (m.type === 'call.signal') {
        onSignal(m.from, m.data, known[m.from]).catch(function (err) { console.warn(err); });
      } else if (m.type === 'call.left') {
        var p = peers[m.userId];
        if (p) toast((p.user.displayName || 'Một người') + ' đã rời cuộc gọi');
        drop(m.userId);
      } else if (m.type === 'call.ended') {
        finish('Cuộc gọi đã kết thúc');
      } else if (m.type === 'call.error') {
        finish(m.message);
      }
    };
    ws.onclose = function (e) {
      if (!closed) finish(e.code === 4401 ? 'Phiên đăng nhập hết hạn' : 'Mất kết nối máy chủ');
    };
  }

  async function camera() {
    return navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true },
      video: { facingMode: facing, width: { ideal: 720 }, height: { ideal: 1280 } },
    });
  }

  document.getElementById('mic').onclick = function () {
    var track = local && local.getAudioTracks()[0];
    if (!track) return;
    track.enabled = !track.enabled;
    this.classList.toggle('off', !track.enabled);
    toast(track.enabled ? 'Đã bật micro' : 'Đã tắt micro');
  };
  document.getElementById('cam').onclick = function () {
    var track = local && local.getVideoTracks()[0];
    if (!track) return;
    track.enabled = !track.enabled;
    this.classList.toggle('off', !track.enabled);
    selfBox.classList.toggle('off', !track.enabled);
  };
  document.getElementById('flip').onclick = async function () {
    if (!local) return;
    facing = facing === 'user' ? 'environment' : 'user';
    try {
      var fresh = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing } });
      var track = fresh.getVideoTracks()[0];
      var old = local.getVideoTracks()[0];
      track.enabled = old ? old.enabled : true;
      Object.keys(peers).forEach(function (id) {
        var sender = peers[id].pc.getSenders().find(function (s) { return s.track && s.track.kind === 'video'; });
        if (sender) sender.replaceTrack(track);
      });
      if (old) { local.removeTrack(old); old.stop(); }
      local.addTrack(track);
      selfVideo.srcObject = local;
      selfBox.classList.toggle('back', facing === 'environment');
    } catch (err) {
      facing = facing === 'user' ? 'environment' : 'user';
      toast('Không đổi được camera');
    }
  };
  document.getElementById('end').onclick = function () { finish('Đã kết thúc cuộc gọi'); };

  if (!callId || !token) return finish('Liên kết cuộc gọi không hợp lệ');
  if (!navigator.mediaDevices || !window.RTCPeerConnection)
    return finish('Cần mở qua HTTPS (đặt PUBLIC_URL) để gọi video');
  camera()
    .then(function (stream) {
      local = stream;
      selfVideo.srcObject = stream;
      statusText.textContent = 'Đang kết nối';
      connect();
    })
    .catch(function () { finish('Không mở được camera hoặc micro'); });
})();
</script>
</body>
</html>`;

/**
 * The page's Content-Security-Policy: only its own inline script (by hash) runs, it
 * talks only to this server (the realtime socket), and media comes from the camera.
 */
const script = CALL_PAGE.slice(
  CALL_PAGE.indexOf('<script>') + '<script>'.length,
  CALL_PAGE.indexOf('</script>'),
);
const scriptHash = createHash('sha256').update(script).digest('base64');
export const CALL_PAGE_CSP = [
  "default-src 'none'",
  `script-src 'sha256-${scriptHash}'`,
  "style-src 'unsafe-inline'",
  "connect-src 'self'",
  "media-src 'self' blob: mediastream:",
  "img-src 'self' data: blob:",
  "base-uri 'none'",
  "form-action 'none'",
  // The web app shows it in an iframe. Framing is harmless: without the token in the
  // fragment, which only the app has, the page does nothing.
  'frame-ancestors *',
].join('; ');
