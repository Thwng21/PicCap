import {
  type AnyPgColumn,
  boolean,
  index,
  integer,
  real,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

export interface MomentEffects {
  filterId?: string;
  stickers?: {
    id: string;
    /** Centre, as a fraction of the frame (0–1). */
    x: number;
    y: number;
    /** Width as a fraction of the frame. */
    scale: number;
    /** Radians. */
    rotation: number;
  }[];
}

/** A PicCap Up member's own frame. */
export interface UpFrameCustom {
  /** Runs around the frame, e.g. their name or a line they like. */
  text: string;
  textColor: string;
  ringColor: string;
  /** Between repeats of the text. */
  emoji?: string;
  speed: 'slow' | 'normal' | 'fast';
}

/** A song played over a moment: a 30-second preview from Apple Music. */
export interface MomentMusic {
  id: string;
  title: string;
  artist: string;
  artworkUrl: string;
  previewUrl: string;
  /**
   * Lyrics moments: where the 30-second preview sits in the song. Apple doesn't say,
   * so the poster sets it by tapping the line being sung.
   */
  lyricsOffsetMs?: number;
}

/** One line of synced lyrics: when it starts in the full song, and its words. */
export interface LyricLine {
  timeMs: number;
  text: string;
}

/** How a caption is shown: what it is, its icon, and its animation. */
export interface CaptionStyle {
  kind:
    | 'text'
    | 'date'
    | 'time'
    | 'location'
    | 'weather'
    | 'streak'
    | 'colors'
    | 'special';
  /** An emoji shown before the text. */
  icon?: string;
  effect?: 'none' | 'rainbow' | 'bounce' | 'glow' | 'wave' | 'typewriter';
  /** For 'colors': the photo's palette, as #rrggbb. */
  colors?: string[];
}

const createdAt = () =>
  timestamp('created_at', { withTimezone: true }).notNull().defaultNow();

export const users = pgTable('users', {
  id: uuid().primaryKey().defaultRandom(),
  email: text().notNull().unique(),
  username: text().notNull().unique(),
  displayName: text('display_name').notNull(),
  /** Null for accounts made by signing in with Google or Facebook. */
  passwordHash: text('password_hash'),
  avatarUrl: text('avatar_url'),
  /** Bumped to sign out every device: tokens carry the version they were made with. */
  tokenVersion: integer('token_version').notNull().default(0),
  /** Two-step sign-in: the authenticator app's secret, encrypted (null: off). */
  totpSecret: text('totp_secret'),
  /** A secret being set up, until its first code is confirmed. */
  totpPendingSecret: text('totp_pending_secret'),
  /** One-time codes for when the phone is lost, stored hashed. */
  recoveryCodes: jsonb('recovery_codes').$type<string[]>(),
  /** PicCap Up: 'up' while `planExpiresAt` is in the future. */
  plan: text({ enum: ['free', 'up'] })
    .notNull()
    .default('free'),
  planExpiresAt: timestamp('plan_expires_at', { withTimezone: true }),
  /**
   * PicCap Up: the animated frame around their moments — one of UP_FRAMES, 'custom'
   * (their own, see upFrameCustom) or 'none' (turned off).
   */
  upFrame: text('up_frame'),
  /** Their own frame: the words running around it and its colours. */
  upFrameCustom: jsonb('up_frame_custom').$type<UpFrameCustom>(),
  /** The free week of Up can be had once. */
  trialUsedAt: timestamp('trial_used_at', { withTimezone: true }),
  /** "Gặp gỡ": keywords they made up (at most 2), to meet strangers who made the same. */
  meetKeywords: jsonb('meet_keywords').$type<string[]>().notNull().default([]),
  /** "Gặp gỡ": strangers they meet may see their 3 latest photos (friends always may). */
  meetShowPhotos: boolean('meet_show_photos').notNull().default(false),
  createdAt: createdAt(),
});

/**
 * One row per pair of users. `pairKey` is the two ids sorted and joined, so the
 * database itself refuses a second request between the same two people.
 */
/** A group of friends sharing moments and chatting together. */
export const groups = pgTable('groups', {
  id: uuid().primaryKey().defaultRandom(),
  name: text().notNull(),
  emoji: text().notNull().default('👥'),
  /** Chat turned off by an admin or deputy: the messages stay, nobody can send. */
  chatLocked: boolean('chat_locked').notNull().default(false),
  createdBy: uuid('created_by').references(() => users.id, {
    onDelete: 'set null',
  }),
  createdAt: createdAt(),
});

export const groupMembers = pgTable(
  'group_members',
  {
    groupId: uuid('group_id')
      .notNull()
      .references(() => groups.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** admin: everything; deputy (phó nhóm): add and remove members, turn the chat off. */
    role: text({ enum: ['admin', 'deputy', 'member'] })
      .notNull()
      .default('member'),
    /** Until when this member has read the group chat (for the unread count). */
    lastReadAt: timestamp('last_read_at', { withTimezone: true }),
    joinedAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.groupId, t.userId] }),
    index('group_members_user_idx').on(t.userId),
  ],
);

export const friendships = pgTable(
  'friendships',
  {
    id: uuid().primaryKey().defaultRandom(),
    pairKey: text('pair_key').notNull(),
    requesterId: uuid('requester_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    addresseeId: uuid('addressee_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    status: text({ enum: ['pending', 'accepted'] })
      .notNull()
      .default('pending'),
    /**
     * How far back each side lets the other see their moments from before they
     * became friends (null: none of them). Set when sending / accepting the request.
     */
    requesterSharesFrom: timestamp('requester_shares_from', {
      withTimezone: true,
    }),
    addresseeSharesFrom: timestamp('addressee_shares_from', {
      withTimezone: true,
    }),
    acceptedAt: timestamp('accepted_at', { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('friendships_pair_key_idx').on(t.pairKey),
    index('friendships_requester_idx').on(t.requesterId),
    index('friendships_addressee_idx').on(t.addresseeId),
  ],
);

export const moments = pgTable(
  'moments',
  {
    id: uuid().primaryKey().defaultRandom(),
    authorId: uuid('author_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** The photo, or the video file for a video moment. */
    imageUrl: text('image_url').notNull(),
    /**
     * 'lyrics': no photo, the song's lyrics run in the frame (imageUrl is its cover).
     * 'voice': a voice recording (imageUrl is the audio file), played in the frame.
     */
    mediaType: text('media_type', {
      enum: ['photo', 'video', 'lyrics', 'voice'],
    })
      .notNull()
      .default('photo'),
    /** Videos and voice recordings. */
    durationMs: integer('duration_ms'),
    /** Voice recordings: how loud it is along the way (0–1), drawn as bars. */
    waveform: jsonb().$type<number[]>(),
    /**
     * For videos: the filter and stickers picked while recording, drawn over the
     * video on playback (photos have them baked into the image).
     */
    effects: jsonb().$type<MomentEffects>(),
    /**
     * 'all': sent to every friend at the time. Only those can be opened to friends
     * made later, through history sharing; hand-picked moments stay with their recipients.
     */
    audience: text({ enum: ['all', 'selected'] })
      .notNull()
      .default('all'),
    caption: text(),
    captionStyle: jsonb('caption_style').$type<CaptionStyle>(),
    /**
     * Reactions that fit what's in the photo, picked by a vision model after upload
     * (null until then, or when it isn't configured).
     */
    suggestedEmojis: jsonb('suggested_emojis').$type<string[]>(),
    /** The song that plays while friends look at it. */
    music: jsonb().$type<MomentMusic>(),
    /** Lyrics moments: the song's synced lyrics. */
    lyrics: jsonb().$type<LyricLine[]>(),
    /** The first group it was posted to (all of them are in moment_groups). */
    groupId: uuid('group_id').references(() => groups.id, {
      onDelete: 'set null',
    }),
    createdAt: createdAt(),
  },
  (t) => [
    index('moments_author_created_idx').on(t.authorId, t.createdAt),
    index('moments_group_created_idx').on(t.groupId, t.createdAt),
  ],
);

/**
 * The groups a moment was posted into (one moment can go to several groups and friends
 * at once). Every member, including ones who join later, sees it. `moments.group_id`
 * keeps the first of them.
 */
export const momentGroups = pgTable(
  'moment_groups',
  {
    momentId: uuid('moment_id')
      .notNull()
      .references(() => moments.id, { onDelete: 'cascade' }),
    groupId: uuid('group_id')
      .notNull()
      .references(() => groups.id, { onDelete: 'cascade' }),
  },
  (t) => [
    primaryKey({ columns: [t.momentId, t.groupId] }),
    index('moment_groups_group_idx').on(t.groupId),
  ],
);

/** Who a moment was sent to (the author always sees their own). */
export const momentRecipients = pgTable(
  'moment_recipients',
  {
    momentId: uuid('moment_id')
      .notNull()
      .references(() => moments.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
  },
  (t) => [
    primaryKey({ columns: [t.momentId, t.userId] }),
    index('moment_recipients_user_idx').on(t.userId),
  ],
);

export const reactions = pgTable(
  'reactions',
  {
    id: uuid().primaryKey().defaultRandom(),
    momentId: uuid('moment_id')
      .notNull()
      .references(() => moments.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    emoji: text().notNull(),
    createdAt: createdAt(),
  },
  (t) => [index('reactions_moment_idx').on(t.momentId)],
);

/** Who has looked at a moment, and when first (shown to its author with PicCap Up). */
export const momentViews = pgTable(
  'moment_views',
  {
    momentId: uuid('moment_id')
      .notNull()
      .references(() => moments.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    viewedAt: timestamp('viewed_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.momentId, t.userId] })],
);

export const messages = pgTable(
  'messages',
  {
    id: uuid().primaryKey().defaultRandom(),
    senderId: uuid('sender_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** A direct message has a receiver; a group message has a group instead. */
    receiverId: uuid('receiver_id').references(() => users.id, {
      onDelete: 'cascade',
    }),
    groupId: uuid('group_id').references(() => groups.id, {
      onDelete: 'cascade',
    }),
    /** The message this one answers, quoted above it. */
    replyToId: uuid('reply_to_id').references((): AnyPgColumn => messages.id, {
      onDelete: 'set null',
    }),
    /** A reply to a moment carries it, like Locket's "reply" on a photo. */
    momentId: uuid('moment_id').references(() => moments.id, {
      onDelete: 'set null',
    }),
    body: text().notNull(),
    /** A voice message: the recording, its length, and its loudness bars (0–1). */
    audioUrl: text('audio_url'),
    durationMs: integer('duration_ms'),
    waveform: jsonb().$type<number[]>(),
    /** A photo or video sent in the chat (its caption, if any, is the body). */
    mediaUrl: text('media_url'),
    mediaType: text('media_type', { enum: ['photo', 'video'] }),
    /** Height / width, so the chat can size it before it loads. */
    mediaAspect: real('media_aspect'),
    /** When the sender last changed the text (null: never). */
    editedAt: timestamp('edited_at', { withTimezone: true }),
    readAt: timestamp('read_at', { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    index('messages_sender_receiver_idx').on(
      t.senderId,
      t.receiverId,
      t.createdAt,
    ),
    index('messages_receiver_idx').on(t.receiverId, t.createdAt),
    index('messages_group_idx').on(t.groupId, t.createdAt),
  ],
);

/** One emoji per person per message; choosing it again takes it back. */
export const messageReactions = pgTable(
  'message_reactions',
  {
    messageId: uuid('message_id')
      .notNull()
      .references(() => messages.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    emoji: text().notNull(),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.messageId, t.userId] })],
);

/**
 * A Google or Facebook account that signs in as a user. Linked by the provider's
 * stable id (`subject`), never by email.
 */
export const userIdentities = pgTable(
  'user_identities',
  {
    provider: text({ enum: ['google', 'facebook'] }).notNull(),
    subject: text().notNull(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    email: text(),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.provider, t.subject] }),
    index('user_identities_user_idx').on(t.userId),
  ],
);

/**
 * A 6-digit code mailed to confirm an email address: before an account is made
 * (`register`, holding the sign-up until then) or before a password changes
 * (`password`). One live code per email and purpose; a new one replaces it.
 */
export const emailCodes = pgTable(
  'email_codes',
  {
    id: uuid().primaryKey().defaultRandom(),
    email: text().notNull(),
    purpose: text({ enum: ['register', 'password'] }).notNull(),
    /** HMAC of the code: the code itself is only ever in the email. */
    codeHash: text('code_hash').notNull(),
    /** For `register`: the sign-up, with the password already hashed. */
    signup: jsonb().$type<{
      username: string;
      displayName: string;
      passwordHash: string;
    }>(),
    /** Wrong guesses so far: the code is dropped after a few. */
    attempts: integer().notNull().default(0),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('email_codes_email_purpose_idx').on(t.email, t.purpose)],
);

export type UserRow = typeof users.$inferSelect;
