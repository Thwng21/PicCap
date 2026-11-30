export interface User {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  /** Has PicCap Up right now (badge, animated frame). */
  up?: boolean;
  /** PicCap Up: the frame around their moments (see constants/frames). */
  upFrame?: string | null;
  /** When `upFrame` is 'custom': their own frame. */
  upFrameCustom?: FrameCustom | null;
}

/** A PicCap Up member's own frame: words running around it, in their colours. */
export interface FrameCustom {
  text: string;
  textColor: string;
  ringColor: string;
  emoji?: string;
  speed: 'slow' | 'normal' | 'fast';
}

export interface Me extends User {
  email: string;
  /** False for Google / Facebook accounts that never set one. */
  hasPassword?: boolean;
  twoFactor?: boolean;
  /** When PicCap Up ends (null: never had it). */
  planExpiresAt?: string | null;
  /** The free week of PicCap Up is still there to take. */
  trialAvailable?: boolean;
}

export interface ProfileStats {
  moments: number;
  friends: number;
  groups: number;
}

/** Sign-in with two-step on: the password was right, now the code. */
export interface SecondStep {
  mfaRequired: true;
  mfaToken: string;
}

/** How much of your past a new friend may see. */
export type ShareHistory = 'none' | 'week' | 'month' | 'three_months' | 'all';

export interface Friend extends User {
  /** From when your older moments are open to this friend (null: none). */
  mySharesFrom: string | null;
  /** From when theirs are open to you. */
  theirSharesFrom: string | null;
  friendsSince: string | null;
}

export type Relation = 'self' | 'friend' | 'incoming' | 'outgoing' | 'none';

export interface SearchResult extends User {
  relation: Relation;
  requestId: string | null;
}

export interface FriendRequest {
  id: string;
  user: User;
  createdAt: string;
}

export interface Reaction {
  id: string;
  emoji: string;
  createdAt: string;
  user: User;
}

export interface PlacedSticker {
  /** Which sticker (see lib/stickers). */
  id: string;
  /** Centre, as a fraction of the frame (0–1). */
  x: number;
  y: number;
  /** Width as a fraction of the frame. */
  scale: number;
  /** Radians. */
  rotation: number;
}

export interface MomentEffects {
  filterId?: string;
  stickers?: PlacedSticker[];
}

export type CaptionKind =
  | 'text'
  | 'date'
  | 'time'
  | 'location'
  | 'weather'
  | 'streak'
  | 'colors'
  /** Ready-made, worked out on the phone: Tết countdown, lunar date, moon, mood… */
  | 'special';
export type CaptionEffect = 'none' | 'rainbow' | 'bounce' | 'glow' | 'wave' | 'typewriter';

/** How a caption is shown: what it is, its icon, and its animation. */
export interface CaptionStyle {
  kind: CaptionKind;
  icon?: string;
  effect?: CaptionEffect;
  /** For 'colors': the photo's palette. */
  colors?: string[];
}

/** A song from the music search: a 30-second preview from Apple Music. */
export interface Song {
  id: string;
  title: string;
  artist: string;
  artworkUrl: string;
  previewUrl: string;
  durationMs?: number | null;
  /** Lyrics moments: where the 30-second preview sits in the song. */
  lyricsOffsetMs?: number;
}

/** One line of synced lyrics: when it starts in the full song. */
export interface LyricLine {
  timeMs: number;
  text: string;
}

export interface Moment {
  id: string;
  /** The photo, the video file, or for 'lyrics' the song's cover. */
  imageUrl: string;
  /**
   * 'lyrics': no photo, the song's lyrics run in the frame. 'voice': a voice recording
   * (imageUrl is the audio), played in the frame.
   */
  mediaType: 'photo' | 'video' | 'lyrics' | 'voice';
  /** Videos and voice recordings. */
  durationMs: number | null;
  /** Voice recordings: loudness bars, 0–1. */
  waveform?: number[] | null;
  /** Videos only: drawn over playback. */
  effects: MomentEffects | null;
  caption: string | null;
  captionStyle: CaptionStyle | null;
  /** Reactions that fit the photo, picked by AI after upload (null until then). */
  suggestedEmojis?: string[] | null;
  /** Plays while it's on screen. */
  music?: Song | null;
  /** Lyrics moments: the song's synced lyrics (null when none were found). */
  lyrics?: LyricLine[] | null;
  /** The first group it was posted into. */
  groupId: string | null;
  /** Every group it was posted into (one moment can go to several). */
  groupIds?: string[];
  createdAt: string;
  author: User;
  reactions: Reaction[];
}

/** PicCap Up: someone who has seen my moment, and what they reacted. */
export interface MomentViewer {
  user: User;
  viewedAt: string;
  emojis: string[];
}

export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

export interface GroupMember extends User {
  role: GroupRole;
  /** Up to when they've read the group's chat. */
  lastReadAt?: string | null;
}

export interface Group {
  id: string;
  name: string;
  emoji: string;
  createdAt: string;
  myRole: GroupRole;
  /** The chat is turned off: messages stay, nobody can send. */
  chatLocked?: boolean;
  members: GroupMember[];
}

/** admin (quản trị viên), deputy (phó nhóm: add/remove members, turn the chat off), member. */
export type GroupRole = 'admin' | 'deputy' | 'member';

/** Where a message lives: a chat with one friend, or a group's chat. */
export type ChatTarget = { kind: 'dm'; id: string } | { kind: 'group'; id: string };

export interface MessageReaction {
  emoji: string;
  userId: string;
}

export interface Message {
  id: string;
  senderId: string;
  receiverId: string | null;
  groupId: string | null;
  body: string;
  /** A voice message: the recording, its length and loudness bars. */
  audioUrl?: string | null;
  durationMs?: number | null;
  waveform?: number[] | null;
  /** A photo or video: its file, kind and height / width (the caption is the body). */
  mediaUrl?: string | null;
  mediaType?: 'photo' | 'video' | null;
  mediaAspect?: number | null;
  /** When the sender last changed the text. */
  editedAt?: string | null;
  readAt: string | null;
  createdAt: string;
  sender: User;
  /** The message this one answers. */
  replyTo: { id: string; body: string; senderId: string; senderName: string } | null;
  reactions: MessageReaction[];
  moment: {
    id: string;
    imageUrl: string;
    mediaType: Moment['mediaType'];
    caption: string | null;
  } | null;
  /** On this device only: shown before the server has it, or after sending failed. */
  status?: 'sending' | 'failed';
}

interface LastMessage {
  body: string;
  createdAt: string;
  fromMe: boolean;
  /** In groups: who wrote it. */
  senderName: string | null;
}

export type Conversation =
  | { kind: 'dm'; friend: User; lastMessage: LastMessage; unread: number }
  | {
      kind: 'group';
      group: { id: string; name: string; emoji: string; memberCount: number };
      lastMessage: LastMessage | null;
      unread: number;
    };

export type OAuthProvider = 'google' | 'facebook';

export interface AuthResult {
  accessToken: string;
  expiresIn: number;
  user: Me;
}

export interface CalendarDay {
  /** YYYY-MM-DD in the device's time zone. */
  date: string;
  count: number;
  coverUrl: string;
  coverType: Moment['mediaType'];
}
