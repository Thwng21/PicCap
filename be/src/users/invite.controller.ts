import {
  Controller,
  Get,
  Header,
  NotFoundException,
  Param,
  Req,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CurrentUser, Public } from '@nestjs/authentication';
import type { Request } from 'express';
import { z } from 'zod';
import { UsersRepository } from './users.repository.js';

const usernameParam = z.string().trim().min(1).max(40);

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * Friend invites: a link (and the QR code that holds it) to someone's PicCap. The
 * link opens a small web page, so it works from Facebook, Instagram, Zalo or a
 * phone's camera; the page opens the app on "add this friend".
 */
@Controller()
export class InviteController {
  constructor(
    private readonly users: UsersRepository,
    private readonly config: ConfigService,
  ) {}

  /** The API's address people outside can reach: PUBLIC_URL, else this request's host. */
  private base(req: Request) {
    const configured = this.config
      .get<string>('PUBLIC_URL')
      ?.replace(/\/$/, '');
    return configured || `${req.protocol}://${req.get('host')}`;
  }

  /**
   * The web app's "add friend" page for someone, when WEB_URL is set: it shows them
   * with "Kết bạn", after logging in or making an account if the visitor has none.
   */
  private webInvite(username: string) {
    const web = this.config.get<string>('WEB_URL')?.trim().replace(/\/$/, '');
    return web ? `${web}/add/${encodeURIComponent(username)}` : null;
  }

  /** My invite link, to share or put in a QR code. */
  @Get('me/invite')
  async myInvite(@CurrentUser('id') meId: string, @Req() req: Request) {
    const me = await this.users.findById(meId);
    if (!me) throw new NotFoundException();
    return {
      url:
        this.webInvite(me.username) ??
        `${this.base(req)}/u/${encodeURIComponent(me.username)}`,
    };
  }

  /** The page an invite link opens. */
  @Public()
  @Get('u/:username')
  @Header('Content-Type', 'text/html; charset=utf-8')
  // People's names stay out of search engines.
  @Header('X-Robots-Tag', 'noindex, nofollow')
  @Header('Cache-Control', 'no-store')
  // No scripts at all; only its own inline styles.
  @Header(
    'Content-Security-Policy',
    "default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  )
  async page(@Param('username', { schema: usernameParam }) username: string) {
    const user = await this.users.findByUsername(username);
    if (!user) throw new NotFoundException('Không tìm thấy người dùng');
    const name = escapeHtml(user.displayName);
    const handle = escapeHtml(user.username);
    // Links shared before WEB_URL was set still land here: send them on to the web app.
    const web = this.webInvite(user.username);
    const target = escapeHtml(
      web ?? `piccap://add/${encodeURIComponent(user.username)}`,
    );
    const initial = escapeHtml(
      [...user.displayName.trim()][0]?.toUpperCase() ?? 'P',
    );
    return `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Kết bạn với ${name} trên PicCap</title>
${web ? `<meta http-equiv="refresh" content="0;url=${target}">` : ''}
<meta property="og:title" content="Kết bạn với ${name} trên PicCap">
<meta property="og:description" content="@${handle} mời bạn chia sẻ khoảnh khắc trên PicCap.">
<style>
  :root { color-scheme: dark; }
  * { box-sizing: border-box; }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 24px;
    background: radial-gradient(circle at 50% 30%, #3a1420, #0b0b0f 65%); color: #fff;
    font: 16px/1.5 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
  main { width: 100%; max-width: 360px; text-align: center; }
  .avatar { width: 96px; height: 96px; border-radius: 50%; margin: 0 auto 16px; display: grid;
    place-items: center; font-size: 40px; font-weight: 800;
    background: linear-gradient(135deg, #ff4d7a, #ff9a5c); }
  h1 { margin: 0; font-size: 24px; }
  .handle { color: #a1a1ae; margin: 4px 0 24px; }
  a.button { display: block; padding: 14px; border-radius: 999px; color: #fff; font-weight: 700;
    text-decoration: none; background: linear-gradient(135deg, #ff4d7a, #ff9a5c); }
  .hint { color: #6b6b78; font-size: 13px; margin-top: 16px; }
  .brand { margin-top: 32px; font-weight: 800; letter-spacing: -0.5px; }
  .brand span { color: #ff9a5c; }
</style>
</head>
<body>
<main>
  <div class="avatar">${initial}</div>
  <h1>${name}</h1>
  <p class="handle">@${handle} mời bạn kết bạn trên PicCap</p>
  <a class="button" href="${target}">Mở PicCap và kết bạn</a>
  <p class="hint">Chưa mở được? Vào PicCap, chọn Bạn bè rồi tìm <b>@${handle}</b>.</p>
  <p class="brand">Pic<span>Cap</span></p>
</main>
</body>
</html>`;
  }
}
