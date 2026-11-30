import {
  Body,
  Controller,
  Get,
  HttpCode,
  Logger,
  Param,
  Post,
  Query,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import { Throttle } from '@nestjs/throttler';
import { AuthTokens } from '../users/auth-tokens.js';
import type { Response } from 'express';
import { z } from 'zod';
import {
  OAuthError,
  OAuthService,
  PROVIDERS,
  label,
  type Provider,
} from './oauth.service.js';

const providerSchema = z.enum(PROVIDERS);
const startQuery = z.object({
  redirect: z
    .string()
    .max(500)
    .refine(OAuthService.isAppRedirect, 'redirect không hợp lệ'),
  /** SHA-256 (base64url) of the app's own secret for this login: see OAuthService. */
  challenge: z.string().regex(/^[A-Za-z0-9_-]{43}$/, 'challenge không hợp lệ'),
});
const callbackQuery = z.object({
  code: z.string().max(2000).optional(),
  state: z.string().max(200).optional(),
  error: z.string().max(200).optional(),
  error_description: z.string().max(500).optional(),
});
const exchangeSchema = z.strictObject({
  code: z.string().min(10).max(200),
  /** The secret whose hash the app sent when it started the login. */
  verifier: z.string().min(43).max(128),
});

/** Sign in with Google / Facebook: see OAuthService for the whole round trip. */
@Public()
@Controller('auth/oauth')
export class OAuthController {
  private readonly logger = new Logger(OAuthController.name);

  constructor(
    private readonly oauth: OAuthService,
    private readonly tokens: AuthTokens,
  ) {}

  /** `{ google: startUrl | null, facebook: startUrl | null }`: null when not set up. */
  @Get('providers')
  providers() {
    return this.oauth.providers();
  }

  @Get(':provider/start')
  start(
    @Param('provider', { schema: providerSchema }) provider: Provider,
    @Query({ schema: startQuery }) query: z.infer<typeof startQuery>,
    @Res() res: Response,
  ) {
    try {
      res.redirect(
        302,
        this.oauth.start(provider, query.redirect, query.challenge),
      );
    } catch (error) {
      res.redirect(
        302,
        withParams(query.redirect, { error: messageOf(error) }),
      );
    }
  }

  @Get(':provider/callback')
  async callback(
    @Param('provider', { schema: providerSchema }) provider: Provider,
    @Query({ schema: callbackQuery }) query: z.infer<typeof callbackQuery>,
    @Res() res: Response,
  ) {
    const login = this.oauth.takePending(query.state);
    if (!login || login.provider !== provider) {
      // We can't know where to send them: say so in the browser sheet they're in.
      res
        .status(400)
        .type('html')
        .send(
          page(
            'Phiên đăng nhập đã hết hạn',
            'Hãy đóng cửa sổ này và thử đăng nhập lại trong PicCap.',
          ),
        );
      return;
    }
    if (query.error || !query.code) {
      const cancelled = query.error === 'access_denied';
      res.redirect(
        302,
        withParams(login.appRedirect, {
          error: cancelled
            ? 'cancelled'
            : `${label(provider)}: ${query.error_description ?? query.error}`,
        }),
      );
      return;
    }
    try {
      const code = await this.oauth.finish(login, query.code);
      res.redirect(302, withParams(login.appRedirect, { code }));
    } catch (error) {
      this.logger.warn(
        `${provider} sign-in failed: ${(error as Error).message}`,
      );
      res.redirect(
        302,
        withParams(login.appRedirect, { error: messageOf(error) }),
      );
    }
  }

  /** The app's one-time code → an access token, like /auth/login answers. */
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post('exchange')
  @HttpCode(200)
  async exchange(
    @Body({ schema: exchangeSchema }) body: z.infer<typeof exchangeSchema>,
  ) {
    const found = await this.oauth.redeem(body.code, body.verifier);
    if (!found)
      throw new UnauthorizedException('Mã đăng nhập đã hết hạn, hãy thử lại');
    // Two-step on: Google / Facebook counts as the password, the code is still needed.
    if (found.user.twoFactor)
      return {
        mfaRequired: true,
        mfaToken: await this.tokens.startSecondStep(found.user.id),
      };
    const { accessToken, expiresIn } = await this.tokens.issue(
      found.user.id,
      'oauth',
    );
    return { accessToken, expiresIn, user: found.user, isNew: found.isNew };
  }
}

function withParams(base: string, params: Record<string, string>) {
  const url = new URL(base);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  return url.toString();
}

/** Errors meant for the user keep their words; anything else stays generic. */
const messageOf = (error: unknown) =>
  error instanceof OAuthError
    ? error.message
    : 'Đăng nhập không thành công, hãy thử lại';

const escape = (s: string) =>
  s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function page(title: string, body: string) {
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>PicCap</title></head>
<body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#0B0B0F;color:#fff;font-family:system-ui,sans-serif;text-align:center;padding:24px">
<div><div style="font-size:48px">📸</div><h1 style="font-size:22px">${escape(title)}</h1><p style="color:#A1A1AE">${escape(body)}</p></div></body></html>`;
}
