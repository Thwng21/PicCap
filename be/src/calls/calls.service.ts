import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import type { WebSocket } from 'ws';
import { FriendsService } from '../friends/friends.service.js';
import { GroupsService } from '../groups/groups.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import { UsersRepository } from '../users/users.repository.js';

/** Nobody picked up: the call stops ringing. */
export const RING_MS = 45_000;
/** Everyone sends to everyone (no media server), so a call stays small. */
export const MAX_IN_CALL = 6;

export type CallTarget = { kind: 'dm' | 'group'; id: string };

interface Call {
  id: string;
  target: CallTarget;
  callerId: string;
  /** Who may join: the caller and the friend, or the group's members. */
  invited: Set<string>;
  /** In the call now: each person's call page socket. */
  sockets: Map<string, WebSocket>;
  /** Someone besides the caller has joined. */
  answered: boolean;
  ring: NodeJS.Timeout | null;
}

/**
 * Video calls, one to one or in a group. The server only rings people and passes the
 * WebRTC offers, answers and network candidates between them; the video goes straight
 * from phone to phone. Calls live in memory: a restart ends them.
 *
 * The call page talks over the realtime socket: `call.join`, `call.leave` and
 * `call.signal` up; `call.peers`, `call.joined`, `call.left`, `call.signal` and
 * `call.ended` down.
 */
@Injectable()
export class CallsService implements OnModuleInit, OnModuleDestroy {
  private readonly calls = new Map<string, Call>();

  constructor(
    private readonly realtime: RealtimeService,
    private readonly friends: FriendsService,
    private readonly groups: GroupsService,
    private readonly users: UsersRepository,
    private readonly config: ConfigService,
  ) {}

  onModuleInit() {
    this.realtime.onClientMessage((userId, socket, message) =>
      this.onMessage(userId, socket, message),
    );
    this.realtime.onDisconnect((userId, socket) => {
      for (const call of this.calls.values())
        if (call.sockets.get(userId) === socket) this.leave(call, userId);
    });
  }

  onModuleDestroy() {
    for (const call of this.calls.values())
      if (call.ring) clearTimeout(call.ring);
  }

  /** STUN always; TURN too when configured (needed behind strict mobile networks). */
  iceServers() {
    const servers: {
      urls: string | string[];
      username?: string;
      credential?: string;
    }[] = [
      {
        urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'],
      },
    ];
    const turn = this.config.get<string>('TURN_URL');
    if (turn)
      servers.push({
        urls: turn.split(',').map((u) => u.trim()),
        username: this.config.get<string>('TURN_USERNAME'),
        credential: this.config.get<string>('TURN_CREDENTIAL'),
      });
    return servers;
  }

  /** Starts ringing the friend, or every other member of the group. */
  async start(meId: string, target: CallTarget) {
    let invited: string[];
    let groupName: string | null = null;
    if (target.kind === 'dm') {
      if (target.id === meId)
        throw new BadRequestException('Không thể tự gọi mình');
      if (!(await this.friends.areFriends(meId, target.id)))
        throw new ForbiddenException('Chỉ gọi được cho bạn bè');
      invited = [meId, target.id];
    } else {
      await this.groups.requireMember(meId, target.id);
      invited = await this.groups.memberIds(target.id);
      groupName = (await this.groups.get(meId, target.id)).name;
    }
    const caller = (await this.users.findManyByIds([meId]))[0];
    const call: Call = {
      id: randomUUID(),
      target,
      callerId: meId,
      invited: new Set(invited),
      sockets: new Map(),
      answered: false,
      ring: null,
    };
    call.ring = setTimeout(() => {
      call.ring = null;
      // Nobody picked up: stop ringing. A group call that someone answered goes on.
      if (!call.answered) this.end(call);
    }, RING_MS);
    this.calls.set(call.id, call);
    this.realtime.emit(
      invited.filter((id) => id !== meId),
      {
        type: 'call.ringing',
        call: { id: call.id, target, caller, groupName },
      },
    );
    return { id: call.id };
  }

  /** "Từ chối": one to one, the call ends; in a group, only my phone stops ringing. */
  decline(meId: string, callId: string) {
    const call = this.calls.get(callId);
    if (!call || !call.invited.has(meId))
      throw new NotFoundException('Cuộc gọi đã kết thúc');
    if (call.target.kind === 'dm') this.end(call);
    else this.realtime.emit([meId], { type: 'call.ended', callId });
  }

  private onMessage(
    userId: string,
    socket: WebSocket,
    m: Record<string, unknown>,
  ) {
    if (typeof m.type !== 'string' || !m.type.startsWith('call.')) return;
    const callId = typeof m.callId === 'string' ? m.callId : '';
    const call = this.calls.get(callId);
    if (!call || !call.invited.has(userId)) {
      this.realtime.sendTo(socket, { type: 'call.ended', callId });
      return;
    }
    switch (m.type) {
      case 'call.join':
        void this.join(call, userId, socket);
        break;
      case 'call.leave':
        if (call.sockets.get(userId) === socket) this.leave(call, userId);
        break;
      case 'call.signal': {
        // Only between two people in this call, from the socket that joined it.
        const to = typeof m.to === 'string' ? m.to : '';
        const peer = call.sockets.get(to);
        if (call.sockets.get(userId) !== socket || !peer) return;
        this.realtime.sendTo(peer, {
          type: 'call.signal',
          callId,
          from: userId,
          data: m.data,
        });
        break;
      }
    }
  }

  private async join(call: Call, userId: string, socket: WebSocket) {
    const old = call.sockets.get(userId);
    if (old && old !== socket) this.leave(call, userId); // Joined again from another page.
    if (call.sockets.size >= MAX_IN_CALL) {
      this.realtime.sendTo(socket, {
        type: 'call.error',
        callId: call.id,
        message: `Cuộc gọi đã đủ ${MAX_IN_CALL} người`,
      });
      return;
    }
    const others = [...call.sockets.keys()];
    call.sockets.set(userId, socket);
    if (userId !== call.callerId) {
      call.answered = true;
      // Picked up here: my other phones stop ringing.
      this.realtime.emit([userId], { type: 'call.answered', callId: call.id });
    }
    const [me, ...peers] = await this.users
      .findManyByIds([userId, ...others])
      .then((list) => {
        const byId = new Map(list.map((u) => [u.id, u]));
        return [userId, ...others].map((id) => byId.get(id) ?? { id });
      });
    // The newcomer calls everyone already here; they wait for its offers.
    this.realtime.sendTo(socket, {
      type: 'call.peers',
      callId: call.id,
      peers,
      iceServers: this.iceServers(),
    });
    for (const id of others) {
      const s = call.sockets.get(id);
      if (s)
        this.realtime.sendTo(s, {
          type: 'call.joined',
          callId: call.id,
          user: me,
        });
    }
  }

  private leave(call: Call, userId: string) {
    if (!call.sockets.delete(userId)) return;
    for (const s of call.sockets.values())
      this.realtime.sendTo(s, { type: 'call.left', callId: call.id, userId });
    // One to one: either hanging up ends it. A group: when the last one leaves, or
    // the caller leaves before anyone answered.
    if (
      call.target.kind === 'dm' ||
      call.sockets.size === 0 ||
      (!call.answered && userId === call.callerId)
    )
      this.end(call);
  }

  private end(call: Call) {
    if (!this.calls.delete(call.id)) return;
    if (call.ring) clearTimeout(call.ring);
    const event = { type: 'call.ended' as const, callId: call.id };
    // Every phone still ringing, and every call page still open.
    this.realtime.emit(call.invited, event);
    for (const s of call.sockets.values()) this.realtime.sendTo(s, event);
  }
}
