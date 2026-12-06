import { NotFoundException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import { describe, expect, it, vi } from 'vitest';
import { InviteController } from './invite.controller.js';
import type { UsersRepository } from './users.repository.js';

const make = (opts: {
  publicUrl?: string;
  webUrl?: string;
  user?: unknown;
}) => {
  const users = {
    findById: vi.fn().mockResolvedValue({ username: 'an.nguyen' }),
    findByUsername: vi.fn().mockResolvedValue(opts.user ?? null),
  } as unknown as UsersRepository;
  const config = {
    get: vi.fn((key: string) =>
      key === 'PUBLIC_URL'
        ? opts.publicUrl
        : key === 'WEB_URL'
          ? opts.webUrl
          : undefined,
    ),
  } as unknown as ConfigService;
  return new InviteController(users, config);
};

const req = {
  protocol: 'http',
  get: () => '192.168.1.5:3000',
} as unknown as Request;

describe('InviteController', () => {
  it('builds the invite link from PUBLIC_URL', async () => {
    const c = make({ publicUrl: 'https://piccap.example.com/' });
    await expect(c.myInvite('me', req)).resolves.toEqual({
      url: 'https://piccap.example.com/u/an.nguyen',
    });
  });

  it("falls back to the request's host without PUBLIC_URL", async () => {
    const c = make({});
    await expect(c.myInvite('me', req)).resolves.toEqual({
      url: 'http://192.168.1.5:3000/u/an.nguyen',
    });
  });

  it('escapes the name on the invite page and links into the app', async () => {
    const c = make({
      user: { username: 'an', displayName: '<script>x</script>' },
    });
    const html = await c.page('an');
    expect(html).not.toContain('<script>x');
    expect(html).toContain('&#60;script&#62;');
    expect(html).toContain('href="piccap://add/an"');
  });

  it("links to the web app's add-friend page when WEB_URL is set", async () => {
    const c = make({
      publicUrl: 'https://api.example.com',
      webUrl: 'https://piccap.vercel.app/',
    });
    await expect(c.myInvite('me', req)).resolves.toEqual({
      url: 'https://piccap.vercel.app/add/an.nguyen',
    });
  });

  it('sends old invite pages on to the web app when WEB_URL is set', async () => {
    const c = make({
      webUrl: 'https://piccap.vercel.app',
      user: { username: 'an', displayName: 'An' },
    });
    const html = await c.page('an');
    expect(html).toContain(
      '<meta http-equiv="refresh" content="0;url=https://piccap.vercel.app/add/an">',
    );
    expect(html).toContain('href="https://piccap.vercel.app/add/an"');
  });

  it('is a 404 for someone who does not exist', async () => {
    await expect(make({}).page('nobody')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
