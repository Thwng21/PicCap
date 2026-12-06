import type { ConfigService } from '@nestjs/config';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { maskEmail } from '../account/account.service.js';
import { buildMime, Mailer } from './mailer.js';
import { linkEmail } from './templates.js';

const config = (values: Record<string, string | undefined>) =>
  ({ get: (key: string) => values[key] }) as unknown as ConfigService;

describe('linkEmail', () => {
  const link = 'https://piccap.vercel.app/verify-email?token=abc&x=<1>';

  it('has a button to the link and the link written out', () => {
    const mail = linkEmail(link, 'register');
    expect(mail.subject).toContain('PicCap');
    expect(mail.html).toContain(
      'href="https://piccap.vercel.app/verify-email?token=abc&#38;x=&#60;1&#62;"',
    );
    expect(mail.html).toContain('Xác nhận email');
    expect(mail.text).toContain(link);
    expect(mail.text).toContain('24 giờ');
  });

  it('words the password email differently', () => {
    const mail = linkEmail(link, 'password');
    expect(mail.subject).toContain('mật khẩu');
    expect(mail.text).toContain('30 phút');
  });
});

describe('Mailer', () => {
  afterEach(() => vi.unstubAllGlobals());

  const gmail = {
    GMAIL_CLIENT_ID: 'id',
    GMAIL_CLIENT_SECRET: 'secret',
    GMAIL_REFRESH_TOKEN: 'refresh',
    MAIL_FROM: 'piccap.app@gmail.com',
  };
  const tokenReply = () =>
    new Response(JSON.stringify({ access_token: 'at-1', expires_in: 3600 }));

  it('gets an access token, then sends the MIME message through Gmail', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(tokenReply())
      .mockResolvedValueOnce(new Response('{}'));
    vi.stubGlobal('fetch', fetch);
    await new Mailer(config(gmail)).sendLink(
      'an@example.com',
      'https://piccap.vercel.app/verify-email?token=t',
      'register',
    );
    const [tokenUrl] = fetch.mock.calls[0] as [string];
    expect(tokenUrl).toBe('https://oauth2.googleapis.com/token');
    const [sendUrl, init] = fetch.mock.calls[1] as [string, RequestInit];
    expect(sendUrl).toContain('/users/me/messages/send');
    expect((init.headers as Record<string, string>).authorization).toBe(
      'Bearer at-1',
    );
    const mime = Buffer.from(
      JSON.parse(init.body as string).raw,
      'base64url',
    ).toString('utf8');
    expect(mime).toContain('To: <an@example.com>');
    expect(mime).toContain('<piccap.app@gmail.com>');
  });

  it('reuses the access token for the next email', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(tokenReply())
      .mockResolvedValue(new Response('{}'));
    vi.stubGlobal('fetch', fetch);
    const mailer = new Mailer(config(gmail));
    await mailer.sendLink('a@example.com', 'https://x/1', 'register');
    await mailer.sendLink('b@example.com', 'https://x/2', 'password');
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it('says so when Gmail refuses, without leaking its reply', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response('invalid_grant', { status: 400 })),
    );
    await expect(
      new Mailer(config(gmail)).sendLink(
        'an@example.com',
        'https://x',
        'password',
      ),
    ).rejects.toThrow('Chưa gửi được email');
  });

  it('sends nothing without the Gmail settings (development)', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    await new Mailer(config({})).sendLink(
      'an@example.com',
      'https://x',
      'register',
    );
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe('buildMime', () => {
  it('encodes the Vietnamese subject and both bodies as UTF-8', () => {
    const mime = buildMime({
      from: 'a@gmail.com',
      fromName: 'PicCap',
      to: 'b@example.com',
      subject: 'Mã xác nhận',
      text: 'Mã: 123 456',
      html: '<b>Mã</b>',
    });
    expect(mime).toContain(
      `Subject: =?UTF-8?B?${Buffer.from('Mã xác nhận').toString('base64')}?=`,
    );
    expect(mime).toContain('Content-Type: text/plain; charset=UTF-8');
    expect(mime).toContain('Content-Type: text/html; charset=UTF-8');
  });
});

describe('maskEmail', () => {
  it('keeps enough to recognise the address', () => {
    expect(maskEmail('an.nguyen@gmail.com')).toBe('an•••••n@gmail.com');
    expect(maskEmail('ab@x.vn')).toBe('a•@x.vn');
  });
});
