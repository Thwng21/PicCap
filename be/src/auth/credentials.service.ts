import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import { EmailCodes } from '../mail/email-codes.js';
import { UsersRepository } from '../users/users.repository.js';

@Injectable()
export class CredentialsService {
  constructor(
    private readonly users: UsersRepository,
    private readonly passwordHasher: PasswordHasher,
    private readonly codes: EmailCodes,
  ) {}

  /**
   * Step 1 of signing up: checks the username and email are free, then mails a code
   * to the email. The account is only made once that code comes back (`completeRegister`).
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
    await this.codes.send(input.email, 'register', {
      username: input.username,
      displayName: input.displayName,
      passwordHash: await this.passwordHasher.hash(input.password),
    });
  }

  /** Step 2: the code from the email makes the account. */
  async completeRegister(email: string, code: string) {
    const { signup } = await this.codes.consume(email, 'register', code);
    if (!signup)
      throw new BadRequestException('Mã đã hết hạn, hãy đăng ký lại');
    // Someone may have taken the username meanwhile: create() says so.
    return this.users.create({ email, ...signup });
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
