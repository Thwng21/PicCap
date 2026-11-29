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
import { GroupsService, MAX_GROUP_MEMBERS_UP } from './groups.service.js';

const uuid = z.uuid();
const name = z.string().trim().min(1).max(40);
const emoji = z.string().trim().min(1).max(16);

const createSchema = z.strictObject({
  name,
  emoji: emoji.optional(),
  memberIds: z.array(z.uuid()).max(MAX_GROUP_MEMBERS_UP),
});
const updateSchema = z.strictObject({
  name: name.optional(),
  emoji: emoji.optional(),
});
const addSchema = z.strictObject({
  userIds: z.array(z.uuid()).min(1).max(MAX_GROUP_MEMBERS_UP),
});

@Controller('groups')
export class GroupsController {
  constructor(private readonly groups: GroupsService) {}

  @Get()
  list(@CurrentUser('id') meId: string) {
    return this.groups.list(meId);
  }

  @Post()
  create(
    @CurrentUser('id') meId: string,
    @Body({ schema: createSchema }) body: z.infer<typeof createSchema>,
  ) {
    return this.groups.create(meId, body);
  }

  @Get(':id')
  get(
    @CurrentUser('id') meId: string,
    @Param('id', { schema: uuid }) id: string,
  ) {
    return this.groups.get(meId, id);
  }

  @Patch(':id')
  update(
    @CurrentUser('id') meId: string,
    @Param('id', { schema: uuid }) id: string,
    @Body({ schema: updateSchema }) body: z.infer<typeof updateSchema>,
  ) {
    return this.groups.update(meId, id, body);
  }

  @Post(':id/members')
  @HttpCode(200)
  add(
    @CurrentUser('id') meId: string,
    @Param('id', { schema: uuid }) id: string,
    @Body({ schema: addSchema }) body: z.infer<typeof addSchema>,
  ) {
    return this.groups.addMembers(meId, id, body.userIds);
  }

  /** Deletes the group for everyone (admins only). */
  @Delete(':id')
  @HttpCode(204)
  deleteGroup(
    @CurrentUser('id') meId: string,
    @Param('id', { schema: uuid }) id: string,
  ) {
    return this.groups.deleteGroup(meId, id);
  }

  /** Remove a member (admins), or yourself to leave. */
  @Delete(':id/members/:userId')
  @HttpCode(204)
  remove(
    @CurrentUser('id') meId: string,
    @Param('id', { schema: uuid }) id: string,
    @Param('userId', { schema: uuid }) userId: string,
  ) {
    return this.groups.removeMember(meId, id, userId);
  }
}
