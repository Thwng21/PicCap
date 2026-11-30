import { Module } from '@nestjs/common';
import { UsersController } from './users.controller.js';
import { InviteController } from './invite.controller.js';
import { UsersRepository } from './users.repository.js';
import { AuthTokens } from './auth-tokens.js';
import { FriendsModule } from '../friends/friends.module.js';
import { UploadsModule } from '../common/uploads.module.js';

@Module({
  imports: [FriendsModule, UploadsModule],
  controllers: [UsersController, InviteController],
  providers: [UsersRepository, AuthTokens],
  exports: [UsersRepository, AuthTokens],
})
export class UsersModule {}
