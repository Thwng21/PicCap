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
  /** Someone is typing in a chat (named from the receiver's point of view). */
  | {
      type: 'typing';
      chat: { kind: 'dm' | 'group'; id: string };
      userId: string;
      typing: boolean;
    }
  /** A friend request was sent, accepted, declined or cancelled, or a friend removed. */
  | { type: 'friends.changed' }
  | { type: 'group.updated'; group: unknown }
  | { type: 'group.left'; groupId: string }
  /** Every message in a chat was deleted (a group admin cleared it). */
  | { type: 'chat.cleared'; chat: { kind: 'dm' | 'group'; id: string } }
  // Video calls (see CallsService).
  | { type: 'call.ringing'; call: unknown }
  | { type: 'call.ended'; callId: string }
  | { type: 'call.answered'; callId: string }
  | {
      type: 'call.peers';
      callId: string;
      peers: unknown[];
      iceServers: unknown[];
    }
  | { type: 'call.joined'; callId: string; user: unknown }
  | { type: 'call.left'; callId: string; userId: string }
  | { type: 'call.signal'; callId: string; from: string; data: unknown }
  | { type: 'call.error'; callId: string; message: string };

/** What a client sent up its socket (only calls use this). */
export type ClientMessageHandler = (
  userId: string,
  socket: WebSocket,
  message: Record<string, unknown>,
) => void;
export type DisconnectHandler = (userId: string, socket: WebSocket) => void;

/** Open sockets per user, so services can push events to the people concerned. */
@Injectable()
export class RealtimeService {
  private readonly logger = new Logger(RealtimeService.name);
  private readonly sockets = new Map<string, Set<WebSocket>>();
  private readonly messageHandlers: ClientMessageHandler[] = [];
  private readonly disconnectHandlers: DisconnectHandler[] = [];

  /** Hears what clients send (registered by the features that take messages). */
  onClientMessage(handler: ClientMessageHandler) {
    this.messageHandlers.push(handler);
  }

  onDisconnect(handler: DisconnectHandler) {
    this.disconnectHandlers.push(handler);
  }

  /** Messages each socket sent in the current window (against flooding). */
  private readonly budget = new WeakMap<
    WebSocket,
    { start: number; count: number }
  >();

  /** From the gateway: one JSON message a client sent. */
  received(userId: string, socket: WebSocket, raw: string) {
    // At most 300 messages per 10 s per socket (a call's signalling is far below that).
    const now = Date.now();
    const b = this.budget.get(socket);
    if (!b || now - b.start > 10_000)
      this.budget.set(socket, { start: now, count: 1 });
    else if (++b.count > 300) {
      if (b.count === 301)
        this.logger.warn(`socket of ${userId} is flooding; closing it`);
      socket.close(4429, 'too many messages');
      return;
    }
    let message: unknown;
    try {
      message = JSON.parse(raw);
    } catch {
      return;
    }
    if (!message || typeof message !== 'object' || Array.isArray(message))
      return;
    for (const h of this.messageHandlers)
      h(userId, socket, message as Record<string, unknown>);
  }

  /** To one socket only (a call's own connection). */
  sendTo(socket: WebSocket, event: RealtimeEvent) {
    if (socket.readyState !== socket.OPEN) return;
    socket.send(
      JSON.stringify(event),
      (err) => err && this.logger.debug(`send failed: ${err.message}`),
    );
  }

  add(userId: string, socket: WebSocket) {
    const set = this.sockets.get(userId) ?? new Set();
    set.add(socket);
    this.sockets.set(userId, set);
  }

  remove(userId: string, socket: WebSocket) {
    for (const h of this.disconnectHandlers) h(userId, socket);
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
