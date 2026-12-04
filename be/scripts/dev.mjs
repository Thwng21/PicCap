#!/usr/bin/env node
/**
 * `npm run dev`: the whole backend while developing, in one terminal (the app runs
 * on its own: `npm start` in ../app).
 *
 *  1. An HTTPS tunnel to the API (video calls, "Gặp gỡ" and Google/Facebook sign-in
 *     need one): PUBLIC_URL from be/.env if set; otherwise `cloudflared` (a free
 *     trycloudflare.com address) or `ngrok`, whichever is installed. A PUBLIC_URL on
 *     an ngrok domain (*.ngrok-free.dev) starts `ngrok http <PORT> --url PUBLIC_URL`.
 *  2. The API (`nest start --watch`), with PUBLIC_URL set to the tunnel.
 *
 * Ctrl+C stops both.
 */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { connect } from 'node:net';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const children = [];

const color = (code, text) => `\x1b[${code}m${text}\x1b[0m`;
const say = (text) => console.log(color('35;1', '[dev] ') + text);

/** Prints a child's output line by line, with a coloured tag in front. */
function pipe(stream, tag, onLine) {
  let rest = '';
  stream.on('data', (chunk) => {
    const lines = (rest + chunk).split('\n');
    rest = lines.pop();
    for (const line of lines) {
      onLine?.(line);
      if (tag) console.log(tag + line);
    }
  });
}

function run(cmd, args, opts = {}) {
  // Its own process group, so stopping it also stops what it started (nest → node dist/main).
  const child = spawn(cmd, args, { env: process.env, detached: true, ...opts });
  children.push(child);
  return child;
}

/** Reads one key from be/.env (process.env wins, as in @nestjs/config). */
function envValue(key) {
  if (process.env[key]) return process.env[key];
  const file = join(root, '.env');
  if (!existsSync(file)) return '';
  const m = readFileSync(file, 'utf8').match(new RegExp(`^${key}=(.*)$`, 'm'));
  return m ? m[1].trim().replace(/^["']|["']$/g, '') : '';
}

const has = (bin) =>
  spawnSync(process.platform === 'win32' ? 'where' : 'which', [bin]).status === 0;

/** One try at a tunnel: its https address, or null (and what it printed). */
function tunnelOnce(port) {
  const tag = color('36', '[tunnel] ');
  let child;
  let match;
  if (has('cloudflared')) {
    child = run('cloudflared', ['tunnel', '--no-autoupdate', '--url', `http://localhost:${port}`]);
    match = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/;
  } else if (has('ngrok')) {
    child = run('ngrok', ['http', String(port), '--log', 'stdout', '--log-format', 'json']);
    match = /"url":"(https:\/\/[^"]+)"/;
  } else return Promise.resolve({ url: null, log: [], missing: true });

  const log = [];
  return new Promise((resolve) => {
    let found = false;
    const fail = (why) => {
      if (found) return;
      found = true;
      clearTimeout(timer);
      if (child.exitCode === null) child.kill('SIGTERM');
      log.push(why);
      resolve({ url: null, log });
    };
    const timer = setTimeout(() => fail('Không nhận được địa chỉ sau 30 giây'), 30_000);
    const onLine = (line) => {
      log.push(line);
      if (log.length > 20) log.shift();
      const m = !found && line.match(match);
      if (m) {
        found = true;
        clearTimeout(timer);
        resolve({ url: m[1] ?? m[0], log });
      } else if (found && / ERR /.test(line)) console.log(tag + line);
    };
    pipe(child.stdout, null, onLine);
    pipe(child.stderr, null, onLine);
    child.on('error', (e) => fail(e.message));
    child.on('exit', (code) => {
      if (found) {
        if (!stopping) say(color('31', `Tunnel đã dừng (mã ${code}): Ctrl+C rồi chạy lại npm run dev.`));
      } else fail(`cloudflared/ngrok thoát (mã ${code})`);
    });
  });
}

/** A tunnel to the API, tried a few times (trycloudflare.com sometimes refuses one). */
async function tunnel(port) {
  let last = [];
  for (let attempt = 1; attempt <= 3; attempt++) {
    const r = await tunnelOnce(port);
    if (r.url || r.missing) return r.url;
    last = r.log;
    say(color('33', `Mở tunnel lần ${attempt} chưa được, thử lại…`));
    await new Promise((res) => setTimeout(res, 3000 * attempt));
  }
  say(color('31', 'Không mở được tunnel. Lỗi cuối của cloudflared:'));
  for (const line of last.slice(-10)) console.log(color('36', '[tunnel] ') + line);
  return null;
}

/** `ngrok http <port> --url <my domain>`: resolves true once it is up. */
function ngrokDomain(port, url) {
  const child = run('ngrok', ['http', String(port), '--url', url, '--log', 'stdout', '--log-format', 'json']);
  const log = [];
  return new Promise((resolve) => {
    let done = false;
    const finish = (ok) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      if (!ok) {
        say(color('31', 'ngrok không chạy được. Lỗi cuối:'));
        for (const l of log.slice(-6)) console.log(color('36', '[ngrok] ') + l);
        if (log.some((l) => l.includes('ERR_NGROK_334')))
          say(
            color('33', 'Domain đang được một ngrok khác dùng. Tắt nó (Ctrl+C ở terminal đó, ') +
              color('33', 'hoặc pkill -f "ngrok http") rồi chạy lại npm run dev.'),
          );
      }
      resolve(ok);
    };
    const timer = setTimeout(() => finish(false), 30_000);
    const onLine = (line) => {
      log.push(line);
      if (log.length > 20) log.shift();
      if (/started tunnel|"url":"https:/.test(line)) finish(true);
      else if (/"lvl":"(eror|crit)"|ERR_NGROK/.test(line)) {
        if (done) console.log(color('36', '[ngrok] ') + line);
        else finish(false);
      }
    };
    pipe(child.stdout, null, onLine);
    pipe(child.stderr, null, onLine);
    child.on('error', (e) => (log.push(e.message), finish(false)));
    child.on('exit', (code) => {
      if (done && !stopping) say(color('31', `ngrok đã dừng (mã ${code}): Ctrl+C rồi chạy lại.`));
      finish(false);
    });
  });
}

let stopping = false;
function stopAll(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const c of children) {
    if (c.exitCode !== null) continue;
    try {
      process.kill(-c.pid, 'SIGTERM');
    } catch {
      c.kill('SIGTERM');
    }
  }
  setTimeout(() => process.exit(code), 1500).unref();
}
process.on('SIGINT', () => stopAll(0));
process.on('SIGTERM', () => stopAll(0));

const port = envValue('PORT') || '3000';

/** Whether something already listens on a local port. */
const busy = (p) =>
  new Promise((resolve) => {
    const s = connect(Number(p), '127.0.0.1');
    s.once('connect', () => (s.destroy(), resolve(true)));
    s.once('error', () => resolve(false));
  });
if (await busy(port)) {
  say(
    color('31', `Cổng ${port} đang bận: API cũ vẫn chạy ở terminal khác. `) +
      'Dừng nó (Ctrl+C ở terminal đó) rồi chạy lại npm run dev.',
  );
  process.exit(1);
}
let publicUrl = envValue('PUBLIC_URL');

if (publicUrl && !/^https:\/\/[^\s/]+\/?$/.test(publicUrl)) {
  say(
    color('31', `PUBLIC_URL trong be/.env sai: "${publicUrl}". `) +
      'Chỉ ghi địa chỉ, ví dụ PUBLIC_URL=https://ten-cua-ban.ngrok-free.dev',
  );
  process.exit(1);
}
publicUrl = publicUrl.replace(/\/$/, '');

if (/\.ngrok(-free)?\.(app|dev)$/.test(publicUrl)) {
  // My own ngrok domain: ngrok forwards it to the API.
  if (!has('ngrok')) {
    say(color('31', 'PUBLIC_URL là domain ngrok nhưng máy chưa cài ngrok.'));
    process.exit(1);
  }
  say(`Đang mở ngrok cho ${publicUrl}…`);
  const ok = await ngrokDomain(port, publicUrl);
  if (!ok) process.exit(1);
  say(color('32;1', `HTTPS: ${publicUrl}`) + ' (gọi video và Gặp gỡ dùng địa chỉ này)');
} else if (publicUrl) say(`PUBLIC_URL từ .env: ${publicUrl}`);
else {
  say('Đang mở tunnel HTTPS…');
  publicUrl = await tunnel(port);
  if (publicUrl) say(color('32;1', `HTTPS: ${publicUrl}`) + ' (gọi video và Gặp gỡ dùng địa chỉ này)');
  else
    say(
      color('33', 'Không có tunnel: gọi video, Gặp gỡ và đăng nhập Google/Facebook sẽ không chạy. ') +
        'Cài cloudflared (https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/) ' +
        'hoặc ngrok, hoặc đặt PUBLIC_URL trong be/.env.',
    );
}

// The API, with its output tagged.
const api = run(join(root, 'node_modules', '.bin', 'nest'), ['start', '--watch'], {
  cwd: root,
  env: { ...process.env, ...(publicUrl ? { PUBLIC_URL: publicUrl } : {}), FORCE_COLOR: '1' },
});
pipe(api.stdout, color('34', '[api] '));
pipe(api.stderr, color('34', '[api] '));
api.on('exit', (code) => {
  if (!stopping) {
    say(color('31', `API đã dừng (mã ${code}).`));
    stopAll(code ?? 1);
  }
});
