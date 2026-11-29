import { Injectable, Logger } from '@nestjs/common';
import type { WebSocket } from 'ws';

export type RealtimeEvent =
  | { type: 'moment.created'; moment: unknown }
  | { type: 'moment.deleted'; momentId: string }
  | {
      type: 'moment.updated';
      momentId: string;
      changes: Record<string, unknown>;
    }
  | { type: 'reaction.created'; momentId: string; reaction: unknown }
  | { type: 'moment.viewed'; momentId: string; viewer: unknown }
  | { type: 'message.created'; message: unknown }
  | { type: 'message.updated'; message: unknown }
  | { type: 'message.deleted'; messageId: string }
  | { type: 'message.reactions'; messageId: string; reactions: unknown }
  | {
      type: 'chat.read';
      /** The chat, named from the receiver's point of view. */
      chat: { kind: 'dm' | 'group'; id: string };
      by: string;
      at: string;
    }
  | { type: 'group.updated'; group: unknown }
  | { type: 'group.left'; groupId: string }
  /** Every message in a chat was deleted (a group admin cleared it). */
  | { type: 'chat.cleared'; chat: { kind: 'dm' | 'group'; id: string } };

/** Open sockets per user, so services can push events to the people concerned. */
@Injectable()
export class RealtimeService {
  private readonly logger = new Logger(RealtimeService.name);
  private readonly sockets = new Map<string, Set<WebSocket>>();

  add(userId: string, socket: WebSocket) {
    const set = this.sockets.get(userId) ?? new Set();
    set.add(socket);
    this.sockets.set(userId, set);
  }

  remove(userId: string, socket: WebSocket) {
    const set = this.sockets.get(userId);
    if (!set) return;
    set.delete(socket);
    if (set.size === 0) this.sockets.delete(userId);
  }

  /** Best effort: a user who is offline simply catches up on the next fetch. */
  emit(userIds: Iterable<string>, event: RealtimeEvent) {
    const data = JSON.stringify(event);
    for (const id of new Set(userIds)) {
      for (const socket of this.sockets.get(id) ?? []) {
        if (socket.readyState !== socket.OPEN) continue;
        socket.send(
          data,
          (err) => err && this.logger.debug(`send failed: ${err.message}`),
        );
      }
    }
  }
}
