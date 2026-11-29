import { Injectable } from '@nestjs/common';
import {
  AuthenticationRegistry,
  JwtBearerProvider,
  type JwtClaims,
} from '@nestjs/authentication';
import { UsersRepository, type Me } from '../users/users.repository.js';

declare module '@nestjs/authentication' {
  interface AuthenticationTypes {
    user: Me;
    refreshTokens: false;
  }
}

@Injectable()
export class JwtAuth extends JwtBearerProvider<Me> {
  constructor(
    private readonly users: UsersRepository,
    registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerProvider(this);
  }

  /**
   * Loads the user on every request, so a deleted account stops working at once, and
   * so does a token older than the account's last "sign out everywhere".
   */
  async validate({ sub, tv }: JwtClaims) {
    if (!sub) return null;
    const found = await this.users.findForToken(sub);
    if (!found) return null;
    // Tokens from before versions existed count as version 0.
    if ((typeof tv === 'number' ? tv : 0) !== found.tokenVersion) return null;
    return found.user;
  }
}
