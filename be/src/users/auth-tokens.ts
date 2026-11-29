import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtSigner, JwtVerifier, TokenService } from '@nestjs/authentication';
import { UsersRepository } from './users.repository.js';

/** Tries at a 2-step code per sign-in before it has to start over. */
const MAX_CODE_TRIES = 5;

/**
 * Access tokens that carry the account's token version (`tv`): bumping the version
 * (password changed, "sign out everywhere") makes every older token stop working.
 * Also the short "second step" token of a sign-in with two-step verification.
 */
@Injectable()
export class AuthTokens {
  private readonly stepSigner: JwtSigner;
  private readonly stepVerifier: JwtVerifier;
  /** Code tries per pending sign-in (by its jti). */
  private readonly tries = new Map<string, number>();

  constructor(
    config: ConfigService,
    private readonly tokens: TokenService,
    private readonly users: UsersRepository,
  ) {
    // Its own key: a second-step token can never be used as an access token.
    const key = `${config.getOrThrow<string>('JWT_SECRET')}:second-step`;
    this.stepSigner = new JwtSigner({ key, ttl: '5m' });
    this.stepVerifier = new JwtVerifier({ key });
  }

  async issue(userId: string, method: string) {
    const security = await this.users.findSecurity(userId);
    if (!security) throw new UnauthorizedException();
    return this.tokens.issue(userId, {
      method,
      claims: { tv: security.tokenVersion },
    });
  }

  /** For a password (or Google / Facebook) that was right, when a code is still needed. */
  startSecondStep(userId: string) {
    return this.stepSigner.sign({ sub: userId, purpose: 'second-step' });
  }

  /** The user a second-step token is for; refused once it's expired or tried too often. */
  async checkSecondStep(token: string) {
    let claims;
    try {
      claims = await this.stepVerifier.verify(token);
    } catch {
      throw new UnauthorizedException(
        'Phiên xác thực đã hết hạn, hãy đăng nhập lại',
      );
    }
    if (claims.purpose !== 'second-step' || !claims.sub || !claims.jti)
      throw new UnauthorizedException();
    const tries = (this.tries.get(claims.jti) ?? 0) + 1;
    if (tries > MAX_CODE_TRIES)
      throw new UnauthorizedException(
        'Nhập sai quá nhiều lần, hãy đăng nhập lại',
      );
    this.tries.set(claims.jti, tries);
    if (this.tries.size > 10_000) this.tries.clear();
    return { userId: claims.sub, jti: claims.jti };
  }

  /** The code was right: this second-step token is spent. */
  spend(jti: string) {
    this.tries.set(jti, MAX_CODE_TRIES + 1);
  }
}
