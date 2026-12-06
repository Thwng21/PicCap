import {
  Body,
  Controller,
  HttpCode,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import { Throttle } from '@nestjs/throttler';
import { AccountService } from '../account/account.service.js';
import { AuthTokens } from '../users/auth-tokens.js';
import { z } from 'zod';
import { CredentialsService } from './credentials.service.js';

const registerSchema = z.strictObject({
  email: z.email().trim().toLowerCase(),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(
      /^[a-z0-9_.]{3,20}$/,
      'Username 3-20 ký tự: chữ thường, số, "_" hoặc "."',
    ),
  displayName: z.string().trim().min(1).max(40),
  password: z.string().min(8).max(200),
});

const tokenSchema = z.strictObject({
  token: z.string().trim().min(20).max(200),
});

const resetSchema = z.strictObject({
  token: z.string().trim().min(20).max(200),
  password: z.string().min(8, 'Mật khẩu cần ít nhất 8 ký tự').max(200),
});

const secondStepSchema = z.strictObject({
  mfaToken: z.string().min(10).max(2_000),
  code: z.string().trim().min(6).max(20),
});

const loginSchema = z.strictObject({
  /** Email or username. */
  identifier: z.string().trim().toLowerCase().min(1).max(200),
  password: z.string().min(1).max(200),
});

@Public()
@Controller('auth')
export class AuthController {
  constructor(
    private readonly credentials: CredentialsService,
    private readonly tokens: AuthTokens,
    private readonly account: AccountService,
  ) {}

  /**
   * Signing up, step 1: mails a link to the email. Sending again (same body) makes
   * a new link, at most once a minute.
   */
  // Each call sends an email: kept slow.
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('register')
  @HttpCode(202)
  async register(
    @Body({ schema: registerSchema }) body: z.infer<typeof registerSchema>,
  ) {
    await this.credentials.startRegister(body);
    return { email: body.email };
  }

  /** Signing up, step 2: the link from the email makes the account and signs in. */
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('register/verify')
  @HttpCode(200)
  async verifyRegister(
    @Body({ schema: tokenSchema }) body: z.infer<typeof tokenSchema>,
  ) {
    const user = await this.credentials.completeRegister(body.token);
    const { accessToken, expiresIn } = await this.tokens.issue(
      user.id,
      'password',
    );
    return { accessToken, expiresIn, user };
  }

  /** The page a "change password" email opens: sets the new password. */
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('password/reset')
  @HttpCode(204)
  async resetPassword(
    @Body({ schema: resetSchema }) body: z.infer<typeof resetSchema>,
  ) {
    await this.credentials.resetPassword(body.token, body.password);
  }

  // Against password and code guessing.
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('login')
  @HttpCode(200)
  async login(
    @Body({ schema: loginSchema }) body: z.infer<typeof loginSchema>,
  ) {
    const user = await this.credentials.verify(body.identifier, body.password);
    if (!user) throw new UnauthorizedException('Sai tài khoản hoặc mật khẩu');
    // With two-step on, the password alone gets a short ticket for the code step.
    if (user.twoFactor)
      return {
        mfaRequired: true,
        mfaToken: await this.tokens.startSecondStep(user.id),
      };
    const { accessToken, expiresIn } = await this.tokens.issue(
      user.id,
      'password',
    );
    return { accessToken, expiresIn, user };
  }

  /** The code from the authenticator app (or a recovery code) after a right password. */
  // Against password and code guessing.
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('login/second-step')
  @HttpCode(200)
  async secondStep(
    @Body({ schema: secondStepSchema }) body: z.infer<typeof secondStepSchema>,
  ) {
    const { userId, jti } = await this.tokens.checkSecondStep(body.mfaToken);
    if (!(await this.account.checkSecondFactor(userId, body.code)))
      throw new UnauthorizedException('Mã xác thực không đúng');
    this.tokens.spend(jti);
    const [{ accessToken, expiresIn }, user] = await Promise.all([
      this.tokens.issue(userId, 'mfa'),
      this.credentials.findUser(userId),
    ]);
    return { accessToken, expiresIn, user };
  }
}
