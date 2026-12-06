import { Module } from '@nestjs/common';
import { UsersModule } from '../users/users.module.js';
import { AccountModule } from '../account/account.module.js';
import { MailModule } from '../mail/mail.module.js';
import { AuthController } from './auth.controller.js';
import { CredentialsService } from './credentials.service.js';
import { JwtAuth } from './jwt-auth.provider.js';
import { OAuthController } from './oauth.controller.js';
import { OAuthService } from './oauth.service.js';

@Module({
  imports: [UsersModule, AccountModule, MailModule],
  controllers: [AuthController, OAuthController],
  providers: [CredentialsService, JwtAuth, OAuthService],
})
export class AuthModule {}
