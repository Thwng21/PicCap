import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  Put,
  Req,
  Res,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CurrentUser, Public } from '@nestjs/authentication';
import { z } from 'zod';
import type { Request, Response } from 'express';
import {
  MAX_KEYWORD_LENGTH,
  MAX_OWN_KEYWORDS,
  PRESET_KEYWORDS,
} from './keywords.js';
import { MEET_PAGE, MEET_PAGE_CSP } from './meet-page.js';
import { UsersRepository } from '../users/users.repository.js';

const settingsSchema = z.strictObject({ showPhotos: z.boolean() });

const keywordsSchema = z.strictObject({
  // The service checks the limit itself (presets don't count toward it).
  keywords: z.array(z.string().max(MAX_KEYWORD_LENGTH * 2)).max(10),
});
import { MeetService } from './meet.service.js';
import { MeetProfileService } from './meet-profile.service.js';

@Controller('meet')
export class MeetController {
  constructor(
    private readonly meet: MeetService,
    private readonly config: ConfigService,
    private readonly users: UsersRepository,
    private readonly profiles: MeetProfileService,
  ) {}

  /**
   * Where to open the meet page (PUBLIC_URL: HTTPS, which the camera needs), who is on
   * it, and the keywords: the presets, my own, and the made-up ones in use now.
   */
  @Get('config')
  async meetConfig(@CurrentUser('id') meId: string, @Req() req: Request) {
    const base =
      this.config.get<string>('PUBLIC_URL')?.replace(/\/$/, '') ||
      `${req.protocol}://${req.get('host')}`;
    return {
      pageUrl: `${base}/meet`,
      online: this.meet.online,
      presets: PRESET_KEYWORDS,
      mine: await this.users.meetKeywords(meId),
      showPhotos: await this.users.meetShowPhotos(meId),
      maxOwn: MAX_OWN_KEYWORDS,
      trending: this.meet.trending(),
    };
  }

  /** Whether strangers I meet may see my 3 latest photos. */
  @Put('settings')
  async setSettings(
    @CurrentUser('id') meId: string,
    @Body({ schema: settingsSchema }) body: z.infer<typeof settingsSchema>,
  ) {
    await this.users.setMeetShowPhotos(meId, body.showPhotos);
    return body;
  }

  /** The profile sheet: the latest photos of the person I'm matched with (or a friend). */
  @Get('profile/:id')
  profile(
    @CurrentUser('id') meId: string,
    @Param('id', { schema: z.uuid() }) id: string,
  ) {
    return this.profiles.profile(meId, id);
  }

  /** Replaces my own keywords (at most MAX_OWN_KEYWORDS). */
  @Put('keywords')
  async setKeywords(
    @CurrentUser('id') meId: string,
    @Body({ schema: keywordsSchema }) body: z.infer<typeof keywordsSchema>,
  ) {
    return { mine: await this.meet.setOwnKeywords(meId, body.keywords) };
  }

  /** The meet screen itself (no secrets in it: the token comes in the fragment). */
  @Public()
  @Get()
  @Header('Content-Type', 'text/html; charset=utf-8')
  @Header('Cache-Control', 'no-store')
  @Header('X-Robots-Tag', 'noindex, nofollow')
  @Header('Referrer-Policy', 'no-referrer')
  @Header('Content-Security-Policy', MEET_PAGE_CSP)
  @Header('Permissions-Policy', 'camera=(self), microphone=(self)')
  page(@Res({ passthrough: true }) res: Response) {
    // helmet's SAMEORIGIN would block the web app's iframe (the CSP decides instead).
    res.removeHeader('X-Frame-Options');
    return MEET_PAGE;
  }
}
