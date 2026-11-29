import {
  Body,
  Controller,
  Get,
  NotFoundException,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { CurrentUser } from '@nestjs/authentication';
import { AuthTokens } from './auth-tokens.js';
import { z } from 'zod';
import { UsersRepository, type Me } from './users.repository.js';
import { FriendsService } from '../friends/friends.service.js';
import { ImageStorage, MAX_IMAGE_BYTES } from '../common/uploads.js';

const updateMeSchema = z.strictObject({
  displayName: z.string().trim().min(1).max(40),
});

@Controller()
export class UsersController {
  constructor(
    private readonly users: UsersRepository,
    private readonly friends: FriendsService,
    private readonly images: ImageStorage,
    private readonly tokens: AuthTokens,
  ) {}

  @Get('me')
  me(@CurrentUser() me: Me) {
    return me;
  }

  /**
   * A fresh token for the signed-in device. The app asks on every start, so a device
   * in use stays signed in for good; one left unused for 30 days has to sign in again.
   */
  @Post('me/token')
  async renewToken(@CurrentUser('id') meId: string) {
    const { accessToken, expiresIn } = await this.tokens.issue(meId, 'renew');
    return { accessToken, expiresIn };
  }

  @Patch('me')
  async updateMe(
    @CurrentUser('id') meId: string,
    @Body({ schema: updateMeSchema }) body: z.infer<typeof updateMeSchema>,
  ) {
    const updated = await this.users.update(meId, body);
    if (!updated) throw new NotFoundException();
    return updated;
  }

  @Post('me/avatar')
  @UseInterceptors(
    FileInterceptor('image', { limits: { fileSize: MAX_IMAGE_BYTES } }),
  )
  async uploadAvatar(
    @CurrentUser('id') meId: string,
    @UploadedFile() file: Express.Multer.File | undefined,
  ) {
    const before = await this.users.findById(meId);
    const avatarUrl = await this.images.save(file, 'avatars');
    const updated = await this.users.update(meId, { avatarUrl });
    if (!updated) throw new NotFoundException();
    // The old picture isn't used anywhere else.
    await this.images.remove(before?.avatarUrl);
    return updated;
  }

  /** Search by username or name; each result says how it relates to me. */
  @Get('users/search')
  async search(
    @CurrentUser('id') meId: string,
    @Query('q', { schema: z.string().trim().min(1).max(40) }) q: string,
  ) {
    const found = await this.users.search(
      meId,
      q.replace(/^@/, '').toLowerCase(),
    );
    return this.friends.withRelation(meId, found);
  }
}
