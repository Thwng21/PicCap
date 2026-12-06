import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { codeEmail, type CodeEmailKind } from './templates.js';

const BREVO_URL = 'https://api.brevo.com/v3/smtp/email';

/**
 * Sends PicCap's emails through Brevo's HTTP API (free: 300 a day). HTTP rather than
 * SMTP, because hosts such as Render's free plan block outgoing SMTP ports.
 *
 * Without BREVO_API_KEY (local development) nothing is sent: the code is written to
 * the server log instead, so sign-up can still be tried.
 */
@Injectable()
export class Mailer {
  private readonly logger = new Logger(Mailer.name);
  private readonly apiKey: string | undefined;
  private readonly from: { email: string; name: string } | null;

  constructor(config: ConfigService) {
    this.apiKey = config.get<string>('BREVO_API_KEY')?.trim() || undefined;
    const email = config.get<string>('MAIL_FROM')?.trim();
    this.from = email
      ? {
          email,
          name: config.get<string>('MAIL_FROM_NAME')?.trim() || 'PicCap',
        }
      : null;
    if (!this.apiKey || !this.from)
      this.logger.warn(
        'BREVO_API_KEY / MAIL_FROM not set: emails are not sent, codes go to this log.',
      );
  }

  /** Mails a verification code; throws a message to show when it can't be sent. */
  async sendCode(to: string, code: string, kind: CodeEmailKind) {
    const mail = codeEmail(code, kind);
    if (!this.apiKey || !this.from) {
      this.logger.warn(`[no mail service] ${kind} code for ${to}: ${code}`);
      return;
    }
    let res: Response;
    try {
      res = await fetch(BREVO_URL, {
        method: 'POST',
        headers: {
          'api-key': this.apiKey,
          'content-type': 'application/json',
          accept: 'application/json',
        },
        body: JSON.stringify({
          sender: this.from,
          to: [{ email: to }],
          subject: mail.subject,
          htmlContent: mail.html,
          textContent: mail.text,
        }),
        signal: AbortSignal.timeout(15_000),
      });
    } catch (error) {
      this.logger.error(`Brevo unreachable: ${(error as Error).message}`);
      throw new ServiceUnavailableException(
        'Chưa gửi được email, hãy thử lại sau',
      );
    }
    if (!res.ok) {
      this.logger.error(
        `Brevo refused (${res.status}): ${(await res.text()).slice(0, 300)}`,
      );
      throw new ServiceUnavailableException(
        'Chưa gửi được email, hãy thử lại sau',
      );
    }
  }
}
