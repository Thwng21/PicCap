import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AppState } from 'react-native';

import { api } from './api';
import { useAuth } from './auth';
import { useRealtime } from './realtime';
import type { ChatTarget, Conversation, Message } from './types';

/** `dm:<friendId>` or `group:<groupId>`. */
export const chatKey = (t: ChatTarget) => `${t.kind}:${t.id}`;
export const conversationKey = (c: Conversation) =>
  c.kind === 'dm' ? `dm:${c.friend.id}` : `group:${c.group.id}`;
const messageKey = (m: Message, meId: string) =>
  m.groupId ? `group:${m.groupId}` : `dm:${m.senderId === meId ? m.receiverId : m.senderId}`;

interface UnreadState {
  /** Unread messages in one chat. */
  of: (key: string) => number;
  total: number;
  /** The chat on screen: it never counts up, and opening it clears it at once. */
  setOpenChat: (key: string | null) => void;
  /** Asks the server again (on focus; the socket keeps it current in between). */
  refresh: () => void;
}

const UnreadContext = createContext<UnreadState | null>(null);

/**
 * Unread counts for every chat, kept on the device: a new message counts up the moment
 * it arrives, and opening a chat clears it the moment it opens, without waiting for the
 * server to answer. The home badge, the sidebar and the chat list all read from here.
 */
export function UnreadProvider({ children }: { children: ReactNode }) {
  const meId = useAuth().user?.id;
  const [counts, setCounts] = useState<Record<string, number>>({});
  const open = useRef<string | null>(null);

  const refresh = useCallback(() => {
    api
      .conversations()
      .then((list) => {
        const next: Record<string, number> = {};
        for (const c of list) next[conversationKey(c)] = c.unread;
        // What's on screen is read, whatever the server had a moment ago.
        if (open.current) next[open.current] = 0;
        setCounts(next);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    refresh();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && refresh());
    return () => sub.remove();
  }, [refresh]);

  useRealtime((event) => {
    if (!meId) return;
    if (event.type === 'message.created' && event.message.senderId !== meId) {
      const key = messageKey(event.message, meId);
      if (key === open.current) return;
      setCounts((c) => ({ ...c, [key]: (c[key] ?? 0) + 1 }));
    } else if (event.type === 'chat.read' && event.by === meId) {
      // Read on another screen or device.
      const key = chatKey(event.chat);
      setCounts((c) => (c[key] ? { ...c, [key]: 0 } : c));
    } else if (event.type === 'message.deleted') {
      // It may have been one I hadn't read: ask again.
      refresh();
    } else if (event.type === 'chat.cleared') {
      const key = chatKey(event.chat);
      setCounts((c) => (c[key] ? { ...c, [key]: 0 } : c));
    } else if (event.type === 'group.left') {
      const key = `group:${event.groupId}`;
      setCounts((c) => {
        const { [key]: _gone, ...rest } = c;
        return rest;
      });
    }
  });

  const setOpenChat = useCallback((key: string | null) => {
    open.current = key;
    if (key) setCounts((c) => (c[key] ? { ...c, [key]: 0 } : c));
  }, []);

  const value = useMemo<UnreadState>(() => {
    let total = 0;
    for (const n of Object.values(counts)) total += n;
    return { of: (key) => counts[key] ?? 0, total, setOpenChat, refresh };
  }, [counts, setOpenChat, refresh]);

  return <UnreadContext value={value}>{children}</UnreadContext>;
}

export function useUnread() {
  const ctx = use(UnreadContext);
  if (!ctx) throw new Error('useUnread must be used inside <UnreadProvider>');
  return ctx;
}
