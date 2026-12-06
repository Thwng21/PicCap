import { Module } from '@nestjs/common';
import { FriendsModule } from '../friends/friends.module.js';
import { UploadsModule } from '../common/uploads.module.js';
import { MailModule } from '../mail/mail.module.js';
import { UsersModule } from '../users/users.module.js';
import { AccountController } from './account.controller.js';
import { AccountService } from './account.service.js';

@Module({
  imports: [UsersModule, FriendsModule, UploadsModule, MailModule],
  controllers: [AccountController],
  providers: [AccountService],
  exports: [AccountService],
})
export class AccountModule {}
