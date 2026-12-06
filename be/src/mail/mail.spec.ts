import type { ConfigService } from '@nestjs/config';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { maskEmail } from '../account/account.service.js';
import { Mailer } from './mailer.js';
import { codeEmail } from './templates.js';

const config = (values: Record<string, string | undefined>) =>
  ({ get: (key: string) => values[key] }) as unknown as ConfigService;

describe('codeEmail', () => {
  it('puts the code in the subject line preview, the HTML and the text', () => {
    const mail = codeEmail('012345', 'register');
    expect(mail.subject).toContain('PicCap');
    expect(mail.html).toContain('012 345');
    expect(mail.text).toContain('012 345');
    expect(mail.text).toContain('10 phút');
  });

  it('words the password email differently', () => {
    expect(codeEmail('111111', 'password').subject).toContain('mật khẩu');
  });
});

describe('Mailer', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('posts to Brevo with the key and sender', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValue(new Response('{}', { status: 201 }));
    vi.stubGlobal('fetch', fetch);
    const mailer = new Mailer(
      config({ BREVO_API_KEY: 'key-1', MAIL_FROM: 'hi@piccap.test' }),
    );
    await mailer.sendCode('an@example.com', '123456', 'register');
    const [url, init] = fetch.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.brevo.com/v3/smtp/email');
    expect((init.headers as Record<string, string>)['api-key']).toBe('key-1');
    const body = JSON.parse(init.body as string);
    expect(body.sender).toEqual({ email: 'hi@piccap.test', name: 'PicCap' });
    expect(body.to).toEqual([{ email: 'an@example.com' }]);
    expect(body.htmlContent).toContain('123 456');
  });

  it('says so when Brevo refuses, without leaking its reply', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response('bad key', { status: 401 })),
    );
    const mailer = new Mailer(
      config({ BREVO_API_KEY: 'k', MAIL_FROM: 'hi@piccap.test' }),
    );
    await expect(
      mailer.sendCode('an@example.com', '123456', 'password'),
    ).rejects.toThrow('Chưa gửi được email');
  });

  it('sends nothing without a key (development)', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    await new Mailer(config({})).sendCode('an@example.com', '1', 'register');
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe('maskEmail', () => {
  it('keeps enough to recognise the address', () => {
    expect(maskEmail('an.nguyen@gmail.com')).toBe('an•••••n@gmail.com');
    expect(maskEmail('ab@x.vn')).toBe('a•@x.vn');
  });
});
