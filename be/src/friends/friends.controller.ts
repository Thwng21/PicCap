import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { z } from 'zod';
import { FriendsService, SHARE_HISTORY } from './friends.service.js';

const uuid = z.uuid();
const share = z.enum(SHARE_HISTORY).default('none');
const sendRequestSchema = z.strictObject({
  username: z.string().trim().min(1).max(40),
  /** How much of my past the new friend may see once they accept. */
  shareHistory: share,
});
const acceptSchema = z
  .strictObject({ shareHistory: share })
  .default({ shareHistory: 'none' });
const sharingSchema = z.strictObject({ shareHistory: z.enum(SHARE_HISTORY) });

@Controller('friends')
export class FriendsController {
  constructor(private readonly friends: FriendsService) {}

  @Get()
  list(@CurrentUser('id') meId: string) {
    return this.friends.listFriends(meId);
  }

  @Get('requests')
  requests(@CurrentUser('id') meId: string) {
    return this.friends.requests(meId);
  }

  @Post('requests')
  send(
    @CurrentUser('id') meId: string,
    @Body({ schema: sendRequestSchema })
    body: z.infer<typeof sendRequestSchema>,
  ) {
    return this.friends.sendRequest(meId, body.username, body.shareHistory);
  }

  @Post('requests/:id/accept')
  @HttpCode(204)
  accept(
    @CurrentUser('id') meId: string,
    @Param('id', { schema: uuid }) id: string,
    @Body({ schema: acceptSchema }) body: z.infer<typeof acceptSchema>,
  ) {
    return this.friends.accept(meId, id, body.shareHistory);
  }

  @Delete('requests/:id')
  @HttpCode(204)
  removeRequest(
    @CurrentUser('id') meId: string,
    @Param('id', { schema: uuid }) id: string,
  ) {
    return this.friends.removeRequest(meId, id);
  }

  @Patch(':userId/sharing')
  setSharing(
    @CurrentUser('id') meId: string,
    @Param('userId', { schema: uuid }) userId: string,
    @Body({ schema: sharingSchema }) body: z.infer<typeof sharingSchema>,
  ) {
    return this.friends.setSharing(meId, userId, body.shareHistory);
  }

  @Delete(':userId')
  @HttpCode(204)
  unfriend(
    @CurrentUser('id') meId: string,
    @Param('userId', { schema: uuid }) userId: string,
  ) {
    return this.friends.unfriend(meId, userId);
  }
}
