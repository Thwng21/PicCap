import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { linkEmail, type EmailKind } from './templates.js';

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const SEND_URL = 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send';

interface GmailConfig {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
  /** The Gmail address that authorised sending (the From address). */
  from: string;
  fromName: string;
}

/** RFC 2047: a header value with Vietnamese letters, as UTF-8 base64. */
const encodeHeader = (value: string) =>
  `=?UTF-8?B?${Buffer.from(value, 'utf8').toString('base64')}?=`;

/** The email as a MIME message: plain text and HTML, both UTF-8. */
export function buildMime(input: {
  from: string;
  fromName: string;
  to: string;
  subject: string;
  text: string;
  html: string;
}) {
  const boundary = `piccap-${Date.now().toString(36)}`;
  const part = (type: string, body: string) =>
    [
      `--${boundary}`,
      `Content-Type: ${type}; charset=UTF-8`,
      'Content-Transfer-Encoding: base64',
      '',
      Buffer.from(body, 'utf8').toString('base64').replace(/.{76}/g, '$&\r\n'),
    ].join('\r\n');
  return [
    `From: ${encodeHeader(input.fromName)} <${input.from}>`,
    `To: <${input.to}>`,
    `Subject: ${encodeHeader(input.subject)}`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    '',
    part('text/plain', input.text),
    part('text/html', input.html),
    `--${boundary}--`,
    '',
  ].join('\r\n');
}

/**
 * Sends PicCap's emails from a Gmail account through the Gmail API: free, from a
 * real Gmail address (so it rarely lands in spam), and over HTTPS, which works on
 * hosts that block SMTP (Render's free plan does). `npm run gmail:token` gets the
 * refresh token once.
 *
 * Without the GMAIL_* settings (local development) nothing is sent: the
 * link is written to the server log instead, so sign-up can still be tried.
 */
@Injectable()
export class Mailer {
  private readonly logger = new Logger(Mailer.name);
  private readonly gmail: GmailConfig | null;
  private access: { token: string; expires: number } | null = null;

  constructor(config: ConfigService) {
    const get = (key: string) => config.get<string>(key)?.trim() || undefined;
    const clientId = get('GMAIL_CLIENT_ID');
    const clientSecret = get('GMAIL_CLIENT_SECRET');
    const refreshToken = get('GMAIL_REFRESH_TOKEN');
    const from = get('MAIL_FROM');
    this.gmail =
      clientId && clientSecret && refreshToken && from
        ? {
            clientId,
            clientSecret,
            refreshToken,
            from,
            fromName: get('MAIL_FROM_NAME') ?? 'PicCap',
          }
        : null;
    if (!this.gmail)
      this.logger.warn(
        'GMAIL_* / MAIL_FROM not set: emails are not sent, links go to this log.',
      );
  }

  /** A Gmail access token, reused until a minute before it runs out. */
  private async accessToken(gmail: GmailConfig) {
    if (this.access && this.access.expires > Date.now())
      return this.access.token;
    const res = await fetch(TOKEN_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: gmail.clientId,
        client_secret: gmail.clientSecret,
        refresh_token: gmail.refreshToken,
        grant_type: 'refresh_token',
      }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok)
      throw new Error(
        `token refused (${res.status}): ${(await res.text()).slice(0, 300)}`,
      );
    const body = (await res.json()) as {
      access_token: string;
      expires_in: number;
    };
    this.access = {
      token: body.access_token,
      expires: Date.now() + (body.expires_in - 60) * 1000,
    };
    return body.access_token;
  }

  /** Mails a confirmation link; throws a message to show when it can't be sent. */
  async sendLink(to: string, link: string, kind: EmailKind) {
    const mail = linkEmail(link, kind);
    const gmail = this.gmail;
    if (!gmail) {
      this.logger.warn(`[no mail service] ${kind} link for ${to}: ${link}`);
      return;
    }
    try {
      const raw = Buffer.from(
        buildMime({ ...mail, to, from: gmail.from, fromName: gmail.fromName }),
        'utf8',
      ).toString('base64url');
      const res = await fetch(SEND_URL, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${await this.accessToken(gmail)}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({ raw }),
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) {
        // A revoked or stale token: get a fresh one next time.
        if (res.status === 401) this.access = null;
        throw new Error(
          `send refused (${res.status}): ${(await res.text()).slice(0, 300)}`,
        );
      }
    } catch (error) {
      this.logger.error(`Gmail: ${(error as Error).message}`);
      throw new ServiceUnavailableException(
        'Chưa gửi được email, hãy thử lại sau',
      );
    }
  }
}
