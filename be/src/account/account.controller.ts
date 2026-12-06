import { Body, Controller, Delete, Get, HttpCode, Post } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';
import { AccountService } from './account.service.js';
import { FRAME_CHOICES } from './up-frames.js';

const code = z.string().trim().min(6).max(20);

const codeSchema = z.strictObject({ code });
const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Màu không hợp lệ');
const frameSchema = z.strictObject({
  /** One of the ready-made frames, 'custom' (their own) or 'none' (off). */
  frame: z.enum(FRAME_CHOICES),
  custom: z
    .strictObject({
      text: z.string().trim().min(1, 'Hãy nhập nội dung').max(40),
      textColor: hex,
      ringColor: hex,
      emoji: z.string().trim().max(8).optional(),
      speed: z.enum(['slow', 'normal', 'fast']),
    })
    .optional(),
});
const deleteSchema = z.strictObject({
  password: z.string().max(200).optional(),
  code: code.optional(),
});

/** The signed-in user's account settings. */
// Each of these checks the password or a 2-step code: slowed against guessing.
@Throttle({ default: { limit: 20, ttl: 60_000 } })
@Controller('me')
export class AccountController {
  constructor(private readonly account: AccountService) {}

  @Get('stats')
  stats(@CurrentUser('id') meId: string) {
    return this.account.stats(meId);
  }

  /**
   * Mails a link to the page that sets a new password: changing the password (or
   * setting one, for a Google / Facebook account) goes through the inbox.
   */
  // Sends an email: kept slow.
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  @Post('password/link')
  @HttpCode(202)
  sendPasswordLink(@CurrentUser('id') meId: string) {
    return this.account.sendPasswordLink(meId);
  }

  @Post('sessions/revoke')
  @HttpCode(200)
  signOutOthers(@CurrentUser('id') meId: string) {
    return this.account.signOutOthers(meId);
  }

  @Post('2fa/setup')
  @HttpCode(200)
  startTwoFactor(@CurrentUser('id') meId: string) {
    return this.account.startTwoFactor(meId);
  }

  @Post('2fa/enable')
  @HttpCode(200)
  confirmTwoFactor(
    @CurrentUser('id') meId: string,
    @Body({ schema: codeSchema }) body: z.infer<typeof codeSchema>,
  ) {
    return this.account.confirmTwoFactor(meId, body.code);
  }

  @Post('2fa/disable')
  @HttpCode(204)
  disableTwoFactor(
    @CurrentUser('id') meId: string,
    @Body({ schema: codeSchema }) body: z.infer<typeof codeSchema>,
  ) {
    return this.account.disableTwoFactor(meId, body.code);
  }

  @Post('2fa/recovery-codes')
  @HttpCode(200)
  renewRecoveryCodes(
    @CurrentUser('id') meId: string,
    @Body({ schema: codeSchema }) body: z.infer<typeof codeSchema>,
  ) {
    return this.account.renewRecoveryCodes(meId, body.code);
  }

  @Post('up/trial')
  @HttpCode(200)
  startTrial(@CurrentUser('id') meId: string) {
    return this.account.startTrial(meId);
  }

  /** PicCap Up: which animated frame goes around their moments. */
  @Post('up/frame')
  @HttpCode(200)
  setUpFrame(
    @CurrentUser('id') meId: string,
    @Body({ schema: frameSchema }) body: z.infer<typeof frameSchema>,
  ) {
    return this.account.setUpFrame(meId, body.frame, body.custom);
  }

  @Delete()
  @HttpCode(204)
  deleteAccount(
    @CurrentUser('id') meId: string,
    @Body({ schema: deleteSchema }) body: z.infer<typeof deleteSchema>,
  ) {
    return this.account.deleteAccount(meId, body.password, body.code);
  }
}
