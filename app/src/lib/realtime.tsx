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
} from './types';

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
  | { type: 'group.updated'; group: Group }
  | { type: 'group.left'; groupId: string }
  /** A group admin deleted every message of this chat. */
  | { type: 'chat.cleared'; chat: ChatTarget };

type Listener = (event: RealtimeEvent) => void;

const RealtimeContext = createContext<Set<Listener> | null>(null);

/**
 * One socket per signed-in session. It reconnects with backoff when the network drops
 * and right away when the app comes back to the foreground.
 */
export function RealtimeProvider({ children }: { children: ReactNode }) {
  const [listeners] = useState(() => new Set<Listener>());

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

  return <RealtimeContext value={listeners}>{children}</RealtimeContext>;
}

/** Calls `handler` for every realtime event while the component is mounted. */
export function useRealtime(handler: Listener) {
  const listeners = use(RealtimeContext);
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
