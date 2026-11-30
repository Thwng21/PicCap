import { Logger, type OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtVerifier } from '@nestjs/authentication';
import { WebSocketGateway, type OnGatewayConnection } from '@nestjs/websockets';
import type { IncomingMessage } from 'node:http';
import type { WebSocket } from 'ws';
import { UsersRepository } from '../users/users.repository.js';
import { RealtimeService } from './realtime.service.js';

const PING_MS = 25_000;

/**
 * `ws://<host>/ws?token=<access token>` (or an `Authorization: Bearer` header).
 * The server pushes new moments, reactions and messages; clients send up only
 * video-call signalling (see CallsService).
 */
@WebSocketGateway({ path: '/ws' })
export class RealtimeGateway implements OnGatewayConnection, OnModuleDestroy {
  private readonly logger = new Logger(RealtimeGateway.name);
  private readonly verifier: JwtVerifier;
  private readonly pings = new Set<NodeJS.Timeout>();

  constructor(
    config: ConfigService,
    private readonly users: UsersRepository,
    private readonly realtime: RealtimeService,
  ) {
    this.verifier = new JwtVerifier({
      key: config.getOrThrow<string>('JWT_SECRET'),
    });
  }

  async handleConnection(client: WebSocket, request: IncomingMessage) {
    // Nest drops this promise, so nothing here may reject.
    try {
      const url = new URL(request.url ?? '/', 'http://localhost');
      const header = request.headers.authorization;
      const token =
        url.searchParams.get('token') ??
        (header?.startsWith('Bearer ') ? header.slice(7) : null);
      if (!token) return client.close(4401, 'missing token');

      const { sub } = await this.verifier.verify(token);
      const user = sub ? await this.users.findById(sub) : null;
      if (!user) return client.close(4401, 'invalid token');

      this.realtime.add(user.id, client);
      // Only small control messages (video-call signalling) come up the socket.
      client.on('message', (data, isBinary) => {
        if (isBinary) return;
        const raw = Buffer.isBuffer(data)
          ? data.toString('utf8')
          : String(data);
        if (raw.length <= 64_000) this.realtime.received(user.id, client, raw);
      });
      const ping = setInterval(() => client.ping(), PING_MS);
      this.pings.add(ping);
      client.on('close', () => {
        clearInterval(ping);
        this.pings.delete(ping);
        this.realtime.remove(user.id, client);
      });
      client.send(JSON.stringify({ type: 'ready' }));
    } catch (error) {
      this.logger.debug(`rejected socket: ${(error as Error).message}`);
      client.close(4401, 'invalid token');
    }
  }

  onModuleDestroy() {
    for (const p of this.pings) clearInterval(p);
  }
}
