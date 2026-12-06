import Constants from 'expo-constants';
import { Platform } from 'react-native';

import { imagePart, videoPart } from './image-part';
import { tokenStorage } from './token-storage';
import type {
  AuthResult,
  CalendarDay,
  ChatTarget,
  Group,
  MessageReaction,
  CaptionStyle,
  Friend,
  FrameCustom,
  ShareHistory,
  Conversation,
  FriendRequest,
  Me,
  Message,
  MomentViewer,
  LyricLine,
  Moment,
  OAuthProvider,
  Song,
  MomentEffects,
  Page,
  ProfileStats,
  SecondStep,
  SearchResult,
  User,
} from './types';

/**
 * EXPO_PUBLIC_API_URL wins. Otherwise, in development, the API is assumed to run
 * on port 3000 of the machine serving the JS bundle (so a phone on the same Wi-Fi works).
 */
function resolveBaseUrl(): string {
  const fromEnv = process.env.EXPO_PUBLIC_API_URL;
  if (fromEnv) return fromEnv.replace(/\/$/, '');
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    return `${window.location.protocol}//${window.location.hostname}:3000`;
  }
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  return `http://${host ?? 'localhost'}:3000`;
}

export const API_URL = resolveBaseUrl();

/**
 * Turns a server path like /media/… into a full URL; anything with a scheme already
 * (https:, and local file:, blob:, data: before upload) is kept as it is.
 */
export const mediaUrl = (path: string | null | undefined) =>
  !path ? undefined : /^[a-z][a-z0-9+.-]*:/i.test(path) ? path : `${API_URL}${path}`;

let token: string | null = null;
let onUnauthorized: (() => void) | null = null;

export function setAuthToken(value: string | null) {
  token = value;
}

export const getAuthToken = () => token;

/** ws(s)://host:port/ws for the realtime socket. */
export const SOCKET_URL = `${API_URL.replace(/^http/, 'ws')}/ws`;

export function setUnauthorizedHandler(handler: (() => void) | null) {
  onUnauthorized = handler;
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  // Reloading this file while developing (or a cold start racing the first request)
  // empties the token in memory: take it back from the device.
  if (!token) token = (await tokenStorage.get().catch(() => null)) || null;
  const headers = new Headers(init.headers);
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (init.body && !(init.body instanceof FormData))
    headers.set('Content-Type', 'application/json');

  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, { ...init, headers });
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    if (__DEV__) console.warn(`API unreachable at ${API_URL}: ${detail}`);
    throw new ApiError(
      0,
      `Không kết nối được tới máy chủ (${API_URL}). Hãy chắc chắn backend đang chạy (npm run dev trong thư mục PicCap) và điện thoại dùng chung Wi‑Fi với máy tính.`,
    );
  }

  if (res.status === 401 && token) onUnauthorized?.();
  if (!res.ok) {
    let message = `Lỗi ${res.status}`;
    try {
      const body = await res.json();
      message = Array.isArray(body.message)
        ? body.message.map((m: { message?: string }) => m.message ?? String(m)).join(', ')
        : (body.message ?? message);
    } catch {}
    throw new ApiError(res.status, message);
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

const json = (body: unknown) => JSON.stringify(body);

/** A finished recording: the local file, how long it is, its loudness bars. */
export interface VoiceClip {
  uri: string;
  durationMs: number;
  waveform: number[];
}

async function voiceForm(voice: VoiceClip) {
  const form = new FormData();
  // The server tells the format from the bytes; the name is only a hint.
  form.append('audio', await videoPart(voice.uri), 'voice.m4a');
  form.append('durationMs', String(Math.round(voice.durationMs)));
  form.append('waveform', JSON.stringify(voice.waveform));
  return form;
}

async function appendImage(form: FormData, uri: string) {
  form.append('image', await imagePart(uri), 'photo.jpg');
}

/** The "Gặp gỡ" page, and the keywords to meet strangers by. */
export interface MeetConfig {
  pageUrl: string;
  /** People on the meet page now. */
  online: number;
  presets: string[];
  /** Keywords I made up. */
  mine: string[];
  maxOwn: number;
  /** Strangers I meet may see my 3 latest photos (friends always may). */
  showPhotos: boolean;
  /** Made-up keywords in use now, the most used first. */
  trending: { label: string; count: number }[];
}

export const api = {
  /** Signing up, step 1: mails a 6-digit code to the email (again: a new code). */
  register: (body: { email: string; username: string; displayName: string; password: string }) =>
    request<{ email: string }>('/auth/register', { method: 'POST', body: json(body) }),
  /** Signing up, step 2: the code from the email makes the account. */
  verifyRegister: (email: string, code: string) =>
    request<AuthResult>('/auth/register/verify', {
      method: 'POST',
      body: json({ email, code }),
    }),
  login: (identifier: string, password: string) =>
    request<AuthResult | SecondStep>('/auth/login', {
      method: 'POST',
      body: json({ identifier, password }),
    }),

  /** Where each social sign-in starts; null for one the server hasn't set up. */
  oauthProviders: () => request<Record<OAuthProvider, string | null>>('/auth/oauth/providers'),
  /** Trades the one-time code from the social sign-in redirect for a session. */
  oauthExchange: (code: string, verifier: string) =>
    request<(AuthResult & { isNew: boolean }) | SecondStep>('/auth/oauth/exchange', {
      method: 'POST',
      body: json({ code, verifier }),
    }),

  me: () => request<Me>('/me'),
  /** The code from the authenticator app (or a recovery code) after a right password. */
  loginSecondStep: (mfaToken: string, code: string) =>
    request<AuthResult>('/auth/login/second-step', {
      method: 'POST',
      body: json({ mfaToken, code }),
    }),
  profileStats: () => request<ProfileStats>('/me/stats'),
  /** Returns a fresh token for this device; every other device is signed out. */
  /** Mails the code that changing the password needs; returns the (masked) address. */
  sendPasswordCode: () => request<{ email: string }>('/me/password/code', { method: 'POST' }),
  changePassword: (newPassword: string, emailCode: string, currentPassword?: string) =>
    request<{ accessToken: string }>('/me/password', {
      method: 'POST',
      body: json({ newPassword, emailCode, ...(currentPassword ? { currentPassword } : {}) }),
    }),
  signOutOtherDevices: () =>
    request<{ accessToken: string }>('/me/sessions/revoke', { method: 'POST' }),
  startTwoFactor: () =>
    request<{ secret: string; otpauthUrl: string }>('/me/2fa/setup', { method: 'POST' }),
  confirmTwoFactor: (code: string) =>
    request<{ recoveryCodes: string[] }>('/me/2fa/enable', {
      method: 'POST',
      body: json({ code }),
    }),
  disableTwoFactor: (code: string) =>
    request<void>('/me/2fa/disable', { method: 'POST', body: json({ code }) }),
  renewRecoveryCodes: (code: string) =>
    request<{ recoveryCodes: string[] }>('/me/2fa/recovery-codes', {
      method: 'POST',
      body: json({ code }),
    }),
  startUpTrial: () => request<Me>('/me/up/trial', { method: 'POST' }),
  /** PicCap Up: the animated frame around your moments. */
  /** One of the ready-made frames, 'custom' (with your design) or 'none' (off). */
  setUpFrame: (frame: string, custom?: FrameCustom) =>
    request<Me>('/me/up/frame', { method: 'POST', body: json({ frame, custom }) }),
  deleteAccount: (input: { password?: string; code?: string }) =>
    request<void>('/me', { method: 'DELETE', body: json(input) }),
  /** A fresh token for this device (asked on every start, so it never runs out while used). */
  renewToken: () =>
    request<{ accessToken: string; expiresIn: number }>('/me/token', { method: 'POST' }),
  updateMe: (displayName: string) =>
    request<Me>('/me', { method: 'PATCH', body: json({ displayName }) }),
  uploadAvatar: async (uri: string) => {
    const form = new FormData();
    await appendImage(form, uri);
    return request<Me>('/me/avatar', { method: 'POST', body: form });
  },
  /** Rings a friend or a group for a video call. */
  startCall: (target: ChatTarget) =>
    request<{ id: string; pageUrl: string }>('/calls', {
      method: 'POST',
      body: json({ kind: target.kind, id: target.id }),
    }),
  /** Where call pages open (for answering). */
  callConfig: () => request<{ pageUrl: string }>('/calls/config'),
  /** Where the "Gặp gỡ" page opens, and how many people are on it now. */
  meetConfig: () => request<MeetConfig>('/meet/config'),
  setMeetSettings: (settings: { showPhotos: boolean }) =>
    request<{ showPhotos: boolean }>('/meet/settings', { method: 'PUT', body: json(settings) }),
  /** Replaces my own "Gặp gỡ" keywords (at most 2). */
  setMeetKeywords: (keywords: string[]) =>
    request<{ mine: string[] }>('/meet/keywords', { method: 'PUT', body: json({ keywords }) }),
  declineCall: (id: string) => request<void>(`/calls/${id}/decline`, { method: 'POST' }),
  /** My friend-invite link (a web page that opens the app on "add me"). */
  myInvite: () => request<{ url: string }>('/me/invite'),
  searchUsers: (q: string) => request<SearchResult[]>(`/users/search?q=${encodeURIComponent(q)}`),

  friends: () => request<Friend[]>('/friends'),
  friendRequests: () =>
    request<{ incoming: FriendRequest[]; outgoing: FriendRequest[] }>('/friends/requests'),
  sendFriendRequest: (username: string, shareHistory: ShareHistory = 'none') =>
    request<{ id: string; status: 'pending' | 'accepted'; user: User }>('/friends/requests', {
      method: 'POST',
      body: json({ username, shareHistory }),
    }),
  acceptFriendRequest: (id: string, shareHistory: ShareHistory = 'none') =>
    request<void>(`/friends/requests/${id}/accept`, {
      method: 'POST',
      body: json({ shareHistory }),
    }),
  setSharing: (userId: string, shareHistory: ShareHistory) =>
    request<{ sharesFrom: string | null }>(`/friends/${userId}/sharing`, {
      method: 'PATCH',
      body: json({ shareHistory }),
    }),
  removeFriendRequest: (id: string) =>
    request<void>(`/friends/requests/${id}`, { method: 'DELETE' }),
  unfriend: (userId: string) => request<void>(`/friends/${userId}`, { method: 'DELETE' }),

  /** `recipientIds` and `groupIds` both empty = all friends. One moment for all of them. */
  createMoment: async (
    uri: string,
    caption: string,
    recipientIds: string[],
    {
      video,
      captionStyle,
      groupIds = [],
      music,
    }: {
      video?: { durationMs: number; effects: MomentEffects; pieces?: string[] };
      captionStyle?: CaptionStyle;
      /** Groups to post into, together with `recipientIds`. */
      groupIds?: string[];
      /** A song that plays while friends look at it. */
      music?: Song | null;
    } = {},
  ) => {
    const form = new FormData();
    if (video) {
      // Every piece of the recording (one per camera flip); the server joins them.
      for (const [i, piece] of (video.pieces?.length ? video.pieces : [uri]).entries())
        form.append('segments', await videoPart(piece), `part-${i}.mov`);
    } else await appendImage(form, uri);
    if (caption.trim()) form.append('caption', caption.trim());
    if (groupIds.length) form.append('groupIds', groupIds.join(','));
    if (recipientIds.length) form.append('recipientIds', recipientIds.join(','));
    if (music) {
      const { id, title, artist, artworkUrl, previewUrl } = music;
      form.append('music', JSON.stringify({ id, title, artist, artworkUrl, previewUrl }));
    }
    if (caption.trim() && captionStyle) form.append('captionStyle', JSON.stringify(captionStyle));
    if (video) {
      form.append('durationMs', String(Math.round(video.durationMs)));
      form.append('effects', JSON.stringify(video.effects));
    }
    return request<Moment>('/moments', { method: 'POST', body: form });
  },
  moments: (
    opts: {
      authorId?: string;
      groupId?: string;
      before?: string;
      since?: string;
      limit?: number;
    } = {},
  ) => {
    const params = new URLSearchParams();
    if (opts.authorId) params.set('authorId', opts.authorId);
    if (opts.groupId) params.set('groupId', opts.groupId);
    if (opts.before) params.set('before', opts.before);
    if (opts.since) params.set('since', opts.since);
    params.set('limit', String(opts.limit ?? 20));
    return request<Page<Moment>>(`/moments?${params}`);
  },
  /** Days with moments between `since` and `before`, grouped in the device's time zone. */
  calendar: (opts: { since: string; before: string; authorId?: string; groupId?: string }) => {
    const params = new URLSearchParams({
      since: opts.since,
      before: opts.before,
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone ?? 'UTC',
    });
    if (opts.authorId) params.set('authorId', opts.authorId);
    if (opts.groupId) params.set('groupId', opts.groupId);
    return request<CalendarDay[]>(`/moments/calendar?${params}`);
  },
  react: (momentId: string, emoji: string) =>
    request<{ id: string; emoji: string; createdAt: string }>(`/moments/${momentId}/reactions`, {
      method: 'POST',
      body: json({ emoji }),
    }),
  deleteMoment: (id: string) => request<void>(`/moments/${id}`, { method: 'DELETE' }),

  /** What's most played in Vietnam right now. */
  topMusic: () => request<Song[]>('/music/top'),
  /** The song's synced lyrics, or null when there are none. */
  lyrics: (song: Song) => {
    const params = new URLSearchParams({ title: song.title, artist: song.artist });
    if (song.durationMs) params.set('durationMs', String(song.durationMs));
    // The server answers an empty body when it has nothing.
    return request<{ id: number; lines: LyricLine[] } | null>(`/music/lyrics?${params}`).catch(
      (e) => {
        if (e instanceof ApiError) throw e;
        return null;
      },
    );
  },
  /**
   * Where the 30-second preview sits in the song, found by the server listening to it
   * (a few seconds the first time for a song). `offsetMs` null: it couldn't tell.
   */
  syncLyrics: (previewUrl: string, lyricsId: number) =>
    request<{ offsetMs: number | null }>('/music/sync', {
      method: 'POST',
      body: json({ previewUrl, lyricsId }),
    }),
  /** A moment with no photo: the song, its name as the caption, its lyrics in the frame. */
  createLyricsMoment: (input: {
    music: Song;
    lyricsId?: number;
    lyricsOffsetMs?: number;
    recipientIds: string[];
    groupIds: string[];
  }) => {
    const { id, title, artist, artworkUrl, previewUrl } = input.music;
    return request<Moment>('/moments/lyrics', {
      method: 'POST',
      body: json({ ...input, music: { id, title, artist, artworkUrl, previewUrl } }),
    });
  },
  /** I've looked at this moment (its author sees it with PicCap Up). */
  recordView: (id: string) => request<void>(`/moments/${id}/views`, { method: 'POST' }),
  /** PicCap Up: who has seen my moment. */
  momentViewers: (id: string) => request<MomentViewer[]>(`/moments/${id}/viewers`),
  /** A voice recording (up to a minute) posted as a moment, with an optional caption. */
  createVoiceMoment: async (
    voice: VoiceClip,
    caption: string,
    recipientIds: string[],
    { captionStyle, groupIds = [] }: { captionStyle?: CaptionStyle; groupIds?: string[] } = {},
  ) => {
    const form = await voiceForm(voice);
    if (caption.trim()) form.append('caption', caption.trim());
    if (caption.trim() && captionStyle) form.append('captionStyle', JSON.stringify(captionStyle));
    if (groupIds.length) form.append('groupIds', groupIds.join(','));
    if (recipientIds.length) form.append('recipientIds', recipientIds.join(','));
    return request<Moment>('/moments/voice', { method: 'POST', body: form });
  },
  searchMusic: (q: string) => request<Song[]>(`/music/search?q=${encodeURIComponent(q)}`),

  conversations: () => request<Conversation[]>('/conversations'),
  /** A chat's messages, newest first: with a friend, or a group's. */
  messages: (target: ChatTarget, before?: string) =>
    request<Page<Message>>(
      `${chatPath(target)}${before ? `?before=${encodeURIComponent(before)}` : ''}`,
    ),
  /** Changes the text of my message (within a minute of sending it). */
  editMessage: (id: string, body: string) =>
    request<Message>(`/messages/${id}`, { method: 'PATCH', body: json({ body }) }),
  /** Deletes my message for everyone in the chat. */
  deleteMessage: (id: string) => request<void>(`/messages/${id}`, { method: 'DELETE' }),
  /** A voice message (up to a minute). */
  sendVoiceMessage: async (target: ChatTarget, voice: VoiceClip, replyToId?: string) => {
    const form = await voiceForm(voice);
    if (replyToId) form.append('replyToId', replyToId);
    return request<Message>(
      target.kind === 'dm' ? `/conversations/${target.id}/voice` : `/groups/${target.id}/voice`,
      { method: 'POST', body: form },
    );
  },
  /** A photo or video in a chat, with an optional caption. */
  sendMediaMessage: async (
    target: ChatTarget,
    media: {
      uri: string;
      kind: 'photo' | 'video';
      aspect?: number | null;
      durationMs?: number | null;
      caption?: string;
      replyToId?: string;
    },
  ) => {
    const form = new FormData();
    form.append(
      'media',
      await (media.kind === 'video' ? videoPart(media.uri) : imagePart(media.uri)),
      media.kind === 'video' ? 'video.mp4' : 'photo.jpg',
    );
    if (media.caption?.trim()) form.append('caption', media.caption.trim());
    if (media.replyToId) form.append('replyToId', media.replyToId);
    if (media.aspect) form.append('aspect', String(media.aspect));
    if (media.durationMs) form.append('durationMs', String(Math.round(media.durationMs)));
    return request<Message>(
      target.kind === 'dm' ? `/conversations/${target.id}/media` : `/groups/${target.id}/media`,
      { method: 'POST', body: form },
    );
  },
  sendMessage: (
    target: ChatTarget,
    body: string,
    opts: { momentId?: string; replyToId?: string } = {},
  ) => request<Message>(chatPath(target), { method: 'POST', body: json({ body, ...opts }) }),
  /** Everything in the chat is read (a message came in while it was open). */
  markChatRead: (target: ChatTarget) =>
    request<void>(
      target.kind === 'dm' ? `/conversations/${target.id}/read` : `/groups/${target.id}/read`,
      { method: 'POST' },
    ),
  /** My emoji on a message; the same one again takes it back. */
  reactToMessage: (messageId: string, emoji: string) =>
    request<{ messageId: string; reactions: MessageReaction[] }>(
      `/messages/${messageId}/reactions`,
      { method: 'POST', body: json({ emoji }) },
    ),

  groups: () => request<Group[]>('/groups'),
  group: (id: string) => request<Group>(`/groups/${id}`),
  createGroup: (input: { name: string; emoji?: string; memberIds: string[] }) =>
    request<Group>('/groups', { method: 'POST', body: json(input) }),
  updateGroup: (id: string, changes: { name?: string; emoji?: string }) =>
    request<Group>(`/groups/${id}`, { method: 'PATCH', body: json(changes) }),
  addGroupMembers: (id: string, userIds: string[]) =>
    request<Group>(`/groups/${id}/members`, { method: 'POST', body: json({ userIds }) }),
  /** Deletes the group for everyone (admins only). */
  deleteGroup: (id: string) => request<void>(`/groups/${id}`, { method: 'DELETE' }),
  /** Deletes every message of the group's chat (admins only). */
  clearGroupChat: (id: string) => request<void>(`/groups/${id}/messages`, { method: 'DELETE' }),
  /** The admin makes someone a deputy (phó nhóm), or a member again. */
  setGroupRole: (id: string, userId: string, role: 'deputy' | 'member') =>
    request<Group>(`/groups/${id}/members/${userId}`, { method: 'PATCH', body: json({ role }) }),
  /** Admins and deputies turn the group's chat off (read only) or back on. */
  setGroupChatLocked: (id: string, locked: boolean) =>
    request<Group>(`/groups/${id}/chat`, { method: 'PATCH', body: json({ locked }) }),
  /** Removes someone (admins: anyone; deputies: members), or yourself to leave. */
  removeGroupMember: (id: string, userId: string) =>
    request<void>(`/groups/${id}/members/${userId}`, { method: 'DELETE' }),
};

const chatPath = (t: ChatTarget) =>
  t.kind === 'dm' ? `/conversations/${t.id}/messages` : `/groups/${t.id}/messages`;
