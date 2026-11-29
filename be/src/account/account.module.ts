import { Module } from '@nestjs/common';
import { FriendsModule } from '../friends/friends.module.js';
import { UploadsModule } from '../common/uploads.module.js';
import { UsersModule } from '../users/users.module.js';
import { AccountController } from './account.controller.js';
import { AccountService } from './account.service.js';

@Module({
  imports: [UsersModule, FriendsModule, UploadsModule],
  controllers: [AccountController],
  providers: [AccountService],
  exports: [AccountService],
})
export class AccountModule {}
