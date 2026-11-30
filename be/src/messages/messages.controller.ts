import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import {
  MAX_AUDIO_BYTES,
  MAX_VIDEO_BYTES,
  MAX_VOICE_MS,
} from '../common/uploads.js';
import { waveformField } from '../common/waveform.js';
import { CurrentUser } from '@nestjs/authentication';
import { z } from 'zod';
import { MessagesService } from './messages.service.js';

const uuid = z.uuid();

const threadQuerySchema = z.object({
  before: z.iso
    .datetime()
    .transform((s) => new Date(s))
    .optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

const sendSchema = z.strictObject({
  body: z.string().trim().min(1).max(1000),
  momentId: z.uuid().optional(),
  /** Answer this message (quoted above the new one). */
  replyToId: z.uuid().optional(),
});

const editSchema = z.strictObject({ body: z.string().trim().min(1).max(1000) });

const reactSchema = z.strictObject({ emoji: z.string().trim().min(1).max(16) });

/** Multipart text fields beside the "audio" file. */
const voiceSchema = z.object({
  durationMs: z.coerce.number().int().min(300).max(MAX_VOICE_MS),
  waveform: waveformField,
  replyToId: z.uuid().optional(),
});

/** Multipart text fields beside the "media" file (a photo or a video). */
const mediaSchema = z.object({
  caption: z.string().trim().max(1000).optional(),
  replyToId: z.uuid().optional(),
  /** Height / width. */
  aspect: z.coerce.number().min(0.1).max(10).optional(),
  /** Videos: their length. */
  durationMs: z.coerce
    .number()
    .int()
    .min(0)
    .max(10 * 60_000)
    .optional(),
});

const mediaUpload = FileFieldsInterceptor([{ name: 'media', maxCount: 1 }], {
  limits: { fileSize: MAX_VIDEO_BYTES },
});

const voiceUpload = FileFieldsInterceptor([{ name: 'audio', maxCount: 1 }], {
  limits: { fileSize: MAX_AUDIO_BYTES },
});

@Controller()
export class MessagesController {
  constructor(private readonly messages: MessagesService) {}

  /** Direct and group chats, most recent first. */
  @Get('conversations')
  list(@CurrentUser('id') meId: string) {
    return this.messages.conversations(meId);
  }

  @Get('conversations/:friendId/messages')
  thread(
    @CurrentUser('id') meId: string,
    @Param('friendId', { schema: uuid }) friendId: string,
    @Query({ schema: threadQuerySchema })
    query: z.infer<typeof threadQuerySchema>,
  ) {
    return this.messages.thread(meId, { kind: 'dm', friendId }, query);
  }

  @Post('conversations/:friendId/messages')
  send(
    @CurrentUser('id') meId: string,
    @Param('friendId', { schema: uuid }) friendId: string,
    @Body({ schema: sendSchema }) body: z.infer<typeof sendSchema>,
  ) {
    return this.messages.send(meId, { kind: 'dm', friendId }, body);
  }

  /** A voice message (up to a minute) to a friend. */
  @Post('conversations/:friendId/voice')
  @UseInterceptors(voiceUpload)
  sendVoice(
    @CurrentUser('id') meId: string,
    @Param('friendId', { schema: uuid }) friendId: string,
    @UploadedFiles() files: { audio?: Express.Multer.File[] },
    @Body({ schema: voiceSchema }) body: z.infer<typeof voiceSchema>,
  ) {
    return this.messages.sendVoice(
      meId,
      { kind: 'dm', friendId },
      files?.audio?.[0],
      body,
    );
  }

  /** A voice message (up to a minute) to a group. */
  @Post('groups/:groupId/voice')
  @UseInterceptors(voiceUpload)
  sendVoiceToGroup(
    @CurrentUser('id') meId: string,
    @Param('groupId', { schema: uuid }) groupId: string,
    @UploadedFiles() files: { audio?: Express.Multer.File[] },
    @Body({ schema: voiceSchema }) body: z.infer<typeof voiceSchema>,
  ) {
    return this.messages.sendVoice(
      meId,
      { kind: 'group', groupId },
      files?.audio?.[0],
      body,
    );
  }

  /** A photo or video (with an optional caption) to a friend. */
  @Post('conversations/:friendId/media')
  @UseInterceptors(mediaUpload)
  sendMedia(
    @CurrentUser('id') meId: string,
    @Param('friendId', { schema: uuid }) friendId: string,
    @UploadedFiles() files: { media?: Express.Multer.File[] },
    @Body({ schema: mediaSchema }) body: z.infer<typeof mediaSchema>,
  ) {
    return this.messages.sendMedia(
      meId,
      { kind: 'dm', friendId },
      files?.media?.[0],
      body,
    );
  }

  /** A photo or video (with an optional caption) to a group. */
  @Post('groups/:groupId/media')
  @UseInterceptors(mediaUpload)
  sendMediaToGroup(
    @CurrentUser('id') meId: string,
    @Param('groupId', { schema: uuid }) groupId: string,
    @UploadedFiles() files: { media?: Express.Multer.File[] },
    @Body({ schema: mediaSchema }) body: z.infer<typeof mediaSchema>,
  ) {
    return this.messages.sendMedia(
      meId,
      { kind: 'group', groupId },
      files?.media?.[0],
      body,
    );
  }

  @Get('groups/:groupId/messages')
  groupThread(
    @CurrentUser('id') meId: string,
    @Param('groupId', { schema: uuid }) groupId: string,
    @Query({ schema: threadQuerySchema })
    query: z.infer<typeof threadQuerySchema>,
  ) {
    return this.messages.thread(meId, { kind: 'group', groupId }, query);
  }

  @Post('groups/:groupId/messages')
  sendToGroup(
    @CurrentUser('id') meId: string,
    @Param('groupId', { schema: uuid }) groupId: string,
    @Body({ schema: sendSchema }) body: z.infer<typeof sendSchema>,
  ) {
    return this.messages.send(meId, { kind: 'group', groupId }, body);
  }

  /** Everything in this chat is read (a message arrived while it was open). */
  @Post('conversations/:friendId/read')
  @HttpCode(204)
  read(
    @CurrentUser('id') meId: string,
    @Param('friendId', { schema: uuid }) friendId: string,
  ) {
    return this.messages.markRead(meId, { kind: 'dm', friendId });
  }

  /** Clears the group's chat for everyone (admins only). */
  @Delete('groups/:groupId/messages')
  @HttpCode(204)
  clearGroupChat(
    @CurrentUser('id') meId: string,
    @Param('groupId', { schema: uuid }) groupId: string,
  ) {
    return this.messages.clearGroupChat(meId, groupId);
  }

  @Post('groups/:groupId/read')
  @HttpCode(204)
  readGroup(
    @CurrentUser('id') meId: string,
    @Param('groupId', { schema: uuid }) groupId: string,
  ) {
    return this.messages.markRead(meId, { kind: 'group', groupId });
  }

  /** Changes the text of my message (within a minute of sending it). */
  @Patch('messages/:id')
  editMessage(
    @CurrentUser('id') meId: string,
    @Param('id', { schema: uuid }) id: string,
    @Body({ schema: editSchema }) body: z.infer<typeof editSchema>,
  ) {
    return this.messages.edit(meId, id, body.body);
  }

  /** Deletes my message for everyone in the chat (a voice message's recording too). */
  @Delete('messages/:id')
  @HttpCode(204)
  deleteMessage(
    @CurrentUser('id') meId: string,
    @Param('id', { schema: uuid }) id: string,
  ) {
    return this.messages.remove(meId, id);
  }

  /** Puts my emoji on a message, swaps it, or (same emoji again) takes it back. */
  @Post('messages/:id/reactions')
  @HttpCode(200)
  react(
    @CurrentUser('id') meId: string,
    @Param('id', { schema: uuid }) id: string,
    @Body({ schema: reactSchema }) body: z.infer<typeof reactSchema>,
  ) {
    return this.messages.react(meId, id, body.emoji);
  }
}
