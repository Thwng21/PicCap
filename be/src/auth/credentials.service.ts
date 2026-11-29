import { Injectable } from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import { UsersRepository } from '../users/users.repository.js';

@Injectable()
export class CredentialsService {
  constructor(
    private readonly users: UsersRepository,
    private readonly passwordHasher: PasswordHasher,
  ) {}

  async register(input: {
    email: string;
    username: string;
    displayName: string;
    password: string;
  }) {
    const { password, ...rest } = input;
    return this.users.create({
      ...rest,
      passwordHash: await this.passwordHasher.hash(password),
    });
  }

  findUser(id: string) {
    return this.users.findById(id);
  }

  /** The user, or null when the identifier or the password is wrong. */
  async verify(identifier: string, password: string) {
    const found = await this.users.findCredentials(identifier);
    // With no account, verify() still checks a dummy hash: timing doesn't reveal who exists.
    const valid = await this.passwordHasher.verify(
      password,
      found?.passwordHash ?? undefined,
    );
    // Accounts made with Google or Facebook have no password to sign in with.
    if (!valid || !found?.passwordHash) return null;
    if (this.passwordHasher.needsRehash(found.passwordHash)) {
      await this.users.updatePasswordHash(
        found.user.id,
        await this.passwordHasher.hash(password),
      );
    }
    return found.user;
  }
}
