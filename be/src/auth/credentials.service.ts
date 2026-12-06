import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import { EmailLinks } from '../mail/email-links.js';
import { UsersRepository } from '../users/users.repository.js';

@Injectable()
export class CredentialsService {
  constructor(
    private readonly users: UsersRepository,
    private readonly passwordHasher: PasswordHasher,
    private readonly links: EmailLinks,
  ) {}

  /**
   * Step 1 of signing up: checks the username and email are free, then mails a link
   * to the email. The account is only made once that link is opened (`completeRegister`).
   */
  async startRegister(input: {
    email: string;
    username: string;
    displayName: string;
    password: string;
  }) {
    const [byEmail, byUsername] = await Promise.all([
      this.users.emailTaken(input.email),
      this.users.usernameTaken(input.username),
    ]);
    if (byEmail) throw new ConflictException('Email này đã được sử dụng');
    if (byUsername) throw new ConflictException('Username này đã được sử dụng');
    await this.links.send(input.email, 'register', {
      username: input.username,
      displayName: input.displayName,
      passwordHash: await this.passwordHasher.hash(input.password),
    });
  }

  /** Step 2: the link from the email makes the account. */
  async completeRegister(token: string) {
    const { email, signup } = await this.links.consume(token, 'register');
    if (!signup)
      throw new BadRequestException('Liên kết không hợp lệ, hãy đăng ký lại');
    // Someone may have taken the username meanwhile: create() says so.
    return this.users.create({ email, ...signup });
  }

  /**
   * The link from a "change password" email sets a new one. Every device is signed
   * out (sign in again with the new password, and the two-step code if it's on).
   */
  async resetPassword(token: string, password: string) {
    const { email } = await this.links.consume(token, 'password');
    const user = await this.users.findCredentials(email);
    if (!user) throw new BadRequestException('Tài khoản này không còn tồn tại');
    await this.users.updateSecurity(user.user.id, {
      passwordHash: await this.passwordHasher.hash(password),
      bumpTokenVersion: true,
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
