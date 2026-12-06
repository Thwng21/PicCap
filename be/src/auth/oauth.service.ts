import {
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, eq } from 'drizzle-orm';
import { isUniqueViolation, type Database } from '../db/database.js';
import { userIdentities, users } from '../db/schema.js';
import { UsersRepository, type Me } from '../users/users.repository.js';

export const PROVIDERS = ['google', 'facebook'] as const;
export type Provider = (typeof PROVIDERS)[number];

/** A sign-in the user should be told about in plain words. */
export class OAuthError extends Error {}

interface Profile {
  subject: string;
  email: string | null;
  name: string | null;
  picture: string | null;
}

interface Pending {
  provider: Provider;
  /** The app's deep link to come back to, e.g. exp://192.168.1.10:8081/--/oauth. */
  appRedirect: string;
  verifier: string;
  /**
   * SHA-256 (base64url) of a secret only the app that started this login holds. The
   * one-time code is only traded for a token with that secret, so a code that reaches
   * someone else (a crafted redirect to another Expo address) is useless to them.
   */
  appChallenge: string;
  expires: number;
}

const FB_GRAPH = 'https://graph.facebook.com/v21.0';
/** Between leaving for Google / Facebook and coming back. */
const LOGIN_TTL = 10 * 60_000;
/** Between coming back to the app and the app trading the code for a token. */
const CODE_TTL = 2 * 60_000;

const b64url = (buf: Buffer) => buf.toString('base64url');
const random = () => b64url(randomBytes(32));

/**
 * Sign in with Google or Facebook, for a mobile app that runs in Expo Go (so no native
 * SDKs): the app opens our `start` URL in a system browser sheet; we send it on to the
 * provider, take the code on our callback, find or create the user, then send the
 * browser back to the app's deep link with a one-time code the app trades for a token.
 *
 * Providers need an HTTPS callback, so `PUBLIC_URL` is the API's public address
 * (a tunnel like ngrok in development).
 */
@Injectable()
export class OAuthService {
  private readonly logger = new Logger(OAuthService.name);
  /** By `state`. In memory: one API process, and a restart only cancels logins in flight. */
  private readonly pending = new Map<string, Pending>();
  private readonly codes = new Map<
    string,
    { userId: string; isNew: boolean; appChallenge: string; expires: number }
  >();

  constructor(
    private readonly config: ConfigService,
    private readonly users: UsersRepository,
    @InjectDrizzle() private readonly db: Database,
  ) {}

  private get publicUrl() {
    return this.config.get<string>('PUBLIC_URL')?.replace(/\/$/, '');
  }

  private credentials(provider: Provider) {
    const [id, secret] =
      provider === 'google'
        ? ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET']
        : ['FACEBOOK_APP_ID', 'FACEBOOK_APP_SECRET'];
    const clientId = this.config.get<string>(id);
    const clientSecret = this.config.get<string>(secret);
    return clientId && clientSecret && this.publicUrl
      ? { clientId, clientSecret }
      : null;
  }

  private callbackUrl(provider: Provider) {
    return `${this.publicUrl}/auth/oauth/${provider}/callback`;
  }

  /** Which buttons the app may show, and where each one starts. */
  providers() {
    return Object.fromEntries(
      PROVIDERS.map((p) => [
        p,
        this.credentials(p) ? `${this.publicUrl}/auth/oauth/${p}/start` : null,
      ]),
    ) as Record<Provider, string | null>;
  }

  /**
   * Only the app may receive the code: Expo Go and app-scheme links, or a local
   * web build. Anything else could hand someone's sign-in to a site of an attacker's.
   */
  static isAppRedirect(value: string) {
    try {
      const url = new URL(value);
      if (['exp:', 'exps:', 'piccap:'].includes(url.protocol)) return true;
      if (!['http:', 'https:'].includes(url.protocol)) return false;
      if (['localhost', '127.0.0.1'].includes(url.hostname)) return true;
      // The deployed web app (WEB_URL), whose sign-in popup comes back to <WEB_URL>/oauth.
      const web = process.env.WEB_URL?.trim();
      return !!web && new URL(web).origin === url.origin;
    } catch {
      return false;
    }
  }

  /** The provider's sign-in page for a new login. */
  start(provider: Provider, appRedirect: string, appChallenge: string) {
    const creds = this.credentials(provider);
    if (!creds)
      throw new OAuthError(
        `Đăng nhập bằng ${label(provider)} chưa được bật trên máy chủ`,
      );
    this.sweep();
    const state = random();
    const verifier = random();
    this.pending.set(state, {
      provider,
      appRedirect,
      verifier,
      appChallenge,
      expires: Date.now() + LOGIN_TTL,
    });

    const challenge = b64url(createHash('sha256').update(verifier).digest());
    const params = new URLSearchParams({
      client_id: creds.clientId,
      redirect_uri: this.callbackUrl(provider),
      response_type: 'code',
      state,
      code_challenge: challenge,
      code_challenge_method: 'S256',
    });
    if (provider === 'google') {
      params.set('scope', 'openid email profile');
      params.set('prompt', 'select_account');
      return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
    }
    params.set('scope', 'email,public_profile');
    return `https://www.facebook.com/v21.0/dialog/oauth?${params}`;
  }

  /** The login started with this `state`, used up (each one works once). */
  takePending(state: string | undefined) {
    const p = state ? this.pending.get(state) : undefined;
    if (state) this.pending.delete(state);
    return p && p.expires > Date.now() ? p : null;
  }

  /** On the callback: who signed in, as a one-time code for the app. */
  async finish(login: Pending, code: string) {
    const profile = await this.profile(login.provider, code, login.verifier);
    const { user, isNew } = await this.resolveUser(login.provider, profile);
    const once = random();
    this.codes.set(once, {
      userId: user.id,
      isNew,
      appChallenge: login.appChallenge,
      expires: Date.now() + CODE_TTL,
    });
    return once;
  }

  /**
   * The app trades its one-time code, with the secret behind the challenge it started
   * with, for the user (it then issues a token).
   */
  async redeem(code: string, appVerifier: string) {
    const entry = this.codes.get(code);
    this.codes.delete(code);
    if (!entry || entry.expires < Date.now()) return null;
    const sent = Buffer.from(
      b64url(createHash('sha256').update(appVerifier).digest()),
    );
    const expected = Buffer.from(entry.appChallenge);
    if (sent.length !== expected.length || !timingSafeEqual(sent, expected))
      return null;
    const user = await this.users.findById(entry.userId);
    return user ? { user, isNew: entry.isNew } : null;
  }

  private sweep() {
    const now = Date.now();
    for (const [k, v] of this.pending)
      if (v.expires < now) this.pending.delete(k);
    for (const [k, v] of this.codes) if (v.expires < now) this.codes.delete(k);
  }

  private async profile(
    provider: Provider,
    code: string,
    verifier: string,
  ): Promise<Profile> {
    const creds = this.credentials(provider)!;
    const redirectUri = this.callbackUrl(provider);

    if (provider === 'google') {
      const token = await json(
        await fetch('https://oauth2.googleapis.com/token', {
          method: 'POST',
          headers: { 'content-type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            code,
            client_id: creds.clientId,
            client_secret: creds.clientSecret,
            redirect_uri: redirectUri,
            grant_type: 'authorization_code',
            code_verifier: verifier,
          }),
        }),
      );
      // Straight from Google over TLS with our secret, so the userinfo needs no further check.
      const info = await json(
        await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
          headers: { authorization: `Bearer ${token.access_token}` },
        }),
      );
      return {
        subject: String(info.sub),
        email:
          info.email && info.email_verified
            ? String(info.email).toLowerCase()
            : null,
        name: info.name ?? null,
        picture: info.picture ?? null,
      };
    }

    const token = await json(
      await fetch(
        `${FB_GRAPH}/oauth/access_token?${new URLSearchParams({
          client_id: creds.clientId,
          client_secret: creds.clientSecret,
          redirect_uri: redirectUri,
          code,
          code_verifier: verifier,
        })}`,
      ),
    );
    const info = await json(
      await fetch(
        `${FB_GRAPH}/me?${new URLSearchParams({
          fields: 'id,name,email,picture.width(256).height(256)',
          access_token: token.access_token,
          appsecret_proof: hmac(creds.clientSecret, token.access_token),
        })}`,
      ),
    );
    return {
      subject: String(info.id),
      email: info.email ? String(info.email).toLowerCase() : null,
      name: info.name ?? null,
      picture: info.picture?.data?.is_silhouette
        ? null
        : (info.picture?.data?.url ?? null),
    };
  }

  /**
   * The user behind this Google / Facebook account, made on first sign-in. An email
   * that already has a password account is not taken over: PicCap never checked who
   * owns it, so whoever registered it first could otherwise keep a way in.
   */
  private async resolveUser(
    provider: Provider,
    p: Profile,
  ): Promise<{ user: Me; isNew: boolean }> {
    const [linked] = await this.db
      .select({ userId: userIdentities.userId })
      .from(userIdentities)
      .where(
        and(
          eq(userIdentities.provider, provider),
          eq(userIdentities.subject, p.subject),
        ),
      )
      .limit(1);
    if (linked) {
      const user = await this.users.findById(linked.userId);
      if (user) return { user, isNew: false };
    }

    if (p.email && (await this.users.emailTaken(p.email)))
      throw new OAuthError(
        `Email ${p.email} đã có tài khoản PicCap. Hãy đăng nhập bằng email và mật khẩu.`,
      );

    const displayName = (p.name ?? p.email?.split('@')[0] ?? 'Bạn mới').slice(
      0,
      40,
    );
    for (let attempt = 0; attempt < 6; attempt++) {
      const username = await this.freeUsername(
        p.email?.split('@')[0] ?? p.name ?? provider,
      );
      try {
        const user = await this.db.transaction(async (tx) => {
          const [row] = await tx
            .insert(users)
            .values({
              // Facebook can withhold the email: a placeholder that can never receive mail.
              email: p.email ?? `${provider}.${p.subject}@users.piccap.invalid`,
              username,
              displayName,
              avatarUrl: p.picture,
              passwordHash: null,
            })
            .returning({ id: users.id });
          await tx.insert(userIdentities).values({
            provider,
            subject: p.subject,
            userId: row.id,
            email: p.email,
          });
          return row;
        });
        this.logger.log(`new ${provider} user @${username}`);
        return { user: (await this.users.findById(user.id))!, isNew: true };
      } catch (error) {
        // Someone took the username in between: try another.
        if (!isUniqueViolation(error)) throw error;
      }
    }
    throw new OAuthError('Không tạo được tài khoản, hãy thử lại');
  }

  /** "Thương Nguyễn" → "thuongnguyen", then with digits until nobody has it. */
  private async freeUsername(seed: string) {
    let base = seed
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/đ/gi, 'd')
      .toLowerCase()
      .replace(/[^a-z0-9_.]/g, '')
      .replace(/^[._]+|[._]+$/g, '')
      .slice(0, 15);
    if (base.length < 3) base = `piccap${base}`;
    if (!(await this.users.usernameTaken(base))) return base;
    for (let i = 0; i < 20; i++) {
      const candidate = `${base}${Math.floor(Math.random() * 10_000)}`;
      if (!(await this.users.usernameTaken(candidate))) return candidate;
    }
    return `${base.slice(0, 10)}${Date.now().toString(36)}`;
  }
}

export const label = (p: Provider) => (p === 'google' ? 'Google' : 'Facebook');

/** Facebook's appsecret_proof: proves the token is used by the app it was issued to. */
const hmac = (secret: string, value: string) =>
  createHmac('sha256', secret).update(value).digest('hex');

/** The JSON body, or an error with the provider's own message. */
async function json(res: Response) {
  const body = (await res.json().catch(() => ({}))) as Record<string, any>;
  if (!res.ok || body.error) {
    const message =
      body.error_description ??
      body.error?.message ??
      body.error ??
      `HTTP ${res.status}`;
    throw new Error(`OAuth: ${message}`);
  }
  return body;
}
