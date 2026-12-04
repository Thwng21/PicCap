import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CurrentUser, Public } from '@nestjs/authentication';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { CALL_PAGE, CALL_PAGE_CSP } from './call-page.js';
import { CallsService } from './calls.service.js';

const startSchema = z.strictObject({
  kind: z.enum(['dm', 'group']),
  id: z.uuid(),
});

@Controller()
export class CallsController {
  constructor(
    private readonly calls: CallsService,
    private readonly config: ConfigService,
  ) {}

  /** The call page's address: PUBLIC_URL (HTTPS, which the camera needs), else this host. */
  private pageUrl(req: Request) {
    const base =
      this.config.get<string>('PUBLIC_URL')?.replace(/\/$/, '') ||
      `${req.protocol}://${req.get('host')}`;
    return `${base}/call`;
  }

  /** Rings the friend or the group; the caller then opens the call page. */
  // Ringing people is noisy: a few calls a minute at most.
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('calls')
  async start(
    @CurrentUser('id') meId: string,
    @Body({ schema: startSchema }) body: z.infer<typeof startSchema>,
    @Req() req: Request,
  ) {
    const { id } = await this.calls.start(meId, body);
    return { id, pageUrl: this.pageUrl(req) };
  }

  /** Where to open a call (for answering one). */
  @Get('calls/config')
  callConfig(@Req() req: Request) {
    return { pageUrl: this.pageUrl(req) };
  }

  @Post('calls/:id/decline')
  @HttpCode(204)
  decline(
    @CurrentUser('id') meId: string,
    @Param('id', { schema: z.uuid() }) id: string,
  ) {
    this.calls.decline(meId, id);
  }

  /** The call screen itself (no secrets in it: the token comes in the fragment). */
  @Public()
  @Get('call')
  @Header('Content-Type', 'text/html; charset=utf-8')
  @Header('Cache-Control', 'no-store')
  // People's names stay out of search engines.
  @Header('X-Robots-Tag', 'noindex, nofollow')
  @Header('Referrer-Policy', 'no-referrer')
  @Header('Content-Security-Policy', CALL_PAGE_CSP)
  @Header('Permissions-Policy', 'camera=(self), microphone=(self)')
  page(@Res({ passthrough: true }) res: Response) {
    // helmet's SAMEORIGIN would block the web app's iframe (the CSP decides instead).
    res.removeHeader('X-Frame-Options');
    return CALL_PAGE;
  }
}
