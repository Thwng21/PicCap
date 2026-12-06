import { createContext, use, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { SOCKET_URL, getAuthToken } from './api';
import type {
  MomentViewer,
  ChatTarget,
  Group,
  Message,
  MessageReaction,
  Moment,
  Reaction,
  User,
} from './types';

export interface IncomingCall {
  id: string;
  target: ChatTarget;
  caller: User;
  /** For a group call. */
  groupName: string | null;
}

export type RealtimeEvent =
  | { type: 'ready' }
  | { type: 'moment.created'; moment: Moment }
  | { type: 'moment.deleted'; momentId: string }
  | { type: 'moment.updated'; momentId: string; changes: Partial<Moment> }
  | { type: 'reaction.created'; momentId: string; reaction: Reaction }
  | { type: 'moment.viewed'; momentId: string; viewer: Omit<MomentViewer, 'emojis'> }
  | { type: 'message.created'; message: Message }
  | { type: 'message.updated'; message: Message }
  | { type: 'message.deleted'; messageId: string }
  | { type: 'message.reactions'; messageId: string; reactions: MessageReaction[] }
  | {
      type: 'chat.read';
      /** The chat as I see it: in a DM, the friend's id. */
      chat: ChatTarget;
      /** Who read it: me (on another screen) or the friend. */
      by: string;
      at: string;
    }
  /** A friend request was sent, accepted, declined or cancelled, or a friend removed. */
  | { type: 'friends.changed' }
  | { type: 'group.updated'; group: Group }
  | { type: 'group.left'; groupId: string }
  /** A group admin deleted every message of this chat. */
  | { type: 'chat.cleared'; chat: ChatTarget }
  /** Someone is calling me (a friend, or a call in one of my groups). */
  | { type: 'call.ringing'; call: IncomingCall }
  /** It stopped: hung up, declined, or nobody picked up. */
  | { type: 'call.ended'; callId: string }
  /** I picked it up on another device. */
  | { type: 'call.answered'; callId: string }
  /** Someone started or stopped typing in a chat (a DM is named by the friend). */
  | { type: 'typing'; chat: ChatTarget; userId: string; typing: boolean };

type Listener = (event: RealtimeEvent) => void;

type Realtime = {
  listeners: Set<Listener>;
  /** Sends a small message up the socket (dropped while it's not connected). */
  send: (message: Record<string, unknown>) => void;
};

const RealtimeContext = createContext<Realtime | null>(null);

/**
 * One socket per signed-in session. It reconnects with backoff when the network drops
 * and right away when the app comes back to the foreground.
 */
export function RealtimeProvider({ children }: { children: ReactNode }) {
  const [listeners] = useState(() => new Set<Listener>());
  const socketRef = useRef<WebSocket | null>(null);
  const [send] = useState(() => (message: Record<string, unknown>) => {
    const ws = socketRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(message));
  });
  const [value] = useState<Realtime>(() => ({ listeners, send }));

  useEffect(() => {
    let socket: WebSocket | null = null;
    let retry: ReturnType<typeof setTimeout> | null = null;
    let attempts = 0;
    let stopped = false;

    const connect = () => {
      const token = getAuthToken();
      if (stopped || !token || socket) return;
      const ws = new WebSocket(`${SOCKET_URL}?token=${encodeURIComponent(token)}`);
      socket = ws;
      socketRef.current = ws;
      ws.onopen = () => {
        attempts = 0;
      };
      ws.onmessage = (e) => {
        try {
          const event = JSON.parse(String(e.data)) as RealtimeEvent;
          for (const l of listeners) l(event);
        } catch {}
      };
      ws.onclose = (e) => {
        socket = null;
        if (socketRef.current === ws) socketRef.current = null;
        // 4401: the token was refused; signing in again opens a new provider.
        if (stopped || e.code === 4401) return;
        const delay = Math.min(30_000, 1000 * 2 ** attempts++);
        retry = setTimeout(connect, delay);
      };
    };

    connect();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && !socket) {
        if (retry) clearTimeout(retry);
        attempts = 0;
        connect();
      }
    });

    return () => {
      stopped = true;
      sub.remove();
      if (retry) clearTimeout(retry);
      socket?.close();
    };
  }, [listeners]);

  return <RealtimeContext value={value}>{children}</RealtimeContext>;
}

/** Sends a small message up the realtime socket (typing, call signalling). */
export function useRealtimeSend() {
  return use(RealtimeContext)?.send ?? noop;
}
const noop = () => {};

/** Calls `handler` for every realtime event while the component is mounted. */
export function useRealtime(handler: Listener) {
  const listeners = use(RealtimeContext)?.listeners;
  const latest = useRef(handler);
  useEffect(() => {
    latest.current = handler;
  });
  useEffect(() => {
    if (!listeners) return;
    const l: Listener = (e) => latest.current(e);
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  }, [listeners]);
}
