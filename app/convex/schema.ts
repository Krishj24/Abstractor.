import { defineSchema, defineTable } from "convex/server"
import { v } from "convex/values"
import {
  artifactStatus,
  board,
  feedbackTopic,
  cover,
  folderColor,
  links,
  moods,
  profileStatus,
  reportReason,
  notificationKind,
  reportStatus,
  role,
  siteTheme,
} from "./lib/validators"

// The whole Abstrctor data model (spec.md › Data model). Single tenant.
// Day strings are UTC "YYYY-MM-DD". Timestamps are ms since epoch.

export default defineSchema({
  /** Gallery-wide settings chosen in Admin. At most one row; none means the defaults. */
  siteSettings: defineTable({
    theme: siteTheme,
  }),

  /**
   * Who opened the site, one row per browser per day (signed in or not). Only the owner reads it
   * (admin.traffic). `deviceId` is a random id the browser made up, never anything personal.
   */
  siteVisits: defineTable({
    deviceId: v.string(),
    day: v.string(),
    /** Set once that browser was signed in that day, so a member on two devices is one person. */
    profileId: v.optional(v.id("profiles")),
  })
    .index("by_deviceId_and_day", ["deviceId", "day"])
    .index("by_day", ["day"]),

  /** A person. Created on first sign-in from the WorkOS identity. */
  profiles: defineTable({
    tokenIdentifier: v.string(), // ctx.auth identity.tokenIdentifier
    workosId: v.string(), // identity.subject (WorkOS user id)
    /** The pair above from before a WorkOS environment move, kept so it can be undone. */
    legacyTokenIdentifier: v.optional(v.string()),
    legacyWorkosId: v.optional(v.string()),
    handle: v.string(), // unique, URL-safe (/u/:handle)
    name: v.string(),
    email: v.optional(v.string()),
    avatarUrl: v.optional(v.string()),
    /** Set when avatarUrl points at an uploaded file (so a replaced upload can be deleted). */
    avatarStorageId: v.optional(v.id("_storage")),
    hue: v.number(), // avatar tint for the generated fallback avatar
    bio: v.string(),
    links,
    role,
    status: profileStatus,
    /** Colour moods, synced from the browser. Absent until someone sets one. */
    moods: v.optional(moods),
    /** Where they first came from (a share link's ?ref=, or the referring site), set at sign-up. */
    ref: v.optional(v.string()),
    /** One of the first creators, hand-picked by the owner. Shown as a badge; capped (admin.ts). */
    founding: v.optional(v.boolean()),
  })
    .index("by_tokenIdentifier", ["tokenIdentifier"])
    .index("by_founding", ["founding"])
    .index("by_handle", ["handle"])
    .index("by_email", ["email"])
    .index("by_status", ["status"])
    .index("by_role", ["role"])
    .searchIndex("search_name", {
      searchField: "name",
      filterFields: ["status"],
    }),

  /** Owner-managed list. `slug` matches the prototype's CategoryId. */
  categories: defineTable({
    name: v.string(),
    slug: v.string(),
    color: folderColor,
    sortOrder: v.number(),
    /** Neighbouring categories, for the feed's "in between" slice and Drift. */
    neighbours: v.array(v.id("categories")),
  })
    .index("by_sortOrder", ["sortOrder"])
    .index("by_slug", ["slug"]),

  artifacts: defineTable({
    creatorId: v.id("profiles"),
    url: v.string(),
    title: v.string(),
    pitch: v.string(),
    categoryId: v.id("categories"),
    /** Uploaded cover image, if any. Read via ctx.storage.getUrl. */
    coverStorageId: v.optional(v.id("_storage")),
    /** Tiny copy of the cover (a couple hundred px) for the landing ring; falls back to the cover. */
    thumbStorageId: v.optional(v.id("_storage")),
    /** Generated cover art (also gives the uploaded image its aspect). */
    cover,
    embeddable: v.boolean(),
    /** Why the last check said no: the site's headers forbid framing, or it couldn't be reached. */
    blockReason: v.optional(
      v.union(v.literal("xfo"), v.literal("csp"), v.literal("unreachable"))
    ),
    /** The creator's choice. "tab" opens it in its own tab even if it could be framed. */
    launchMode: v.optional(v.union(v.literal("embed"), v.literal("tab"))),
    /** "Try this first" / demo login, shown on the launch card. */
    tryNote: v.optional(v.string()),
    /** When the embed check last ran (rate-limits the creator's re-check). */
    checkedAt: v.optional(v.number()),
    status: artifactStatus,
    /** Hidden by 5 distinct reporters (not by the owner). */
    autoHidden: v.boolean(),
    /** Hidden because its creator was banned; restored to live on unban. */
    hiddenByBan: v.optional(v.boolean()),
    postedAt: v.number(),
    updatedAt: v.number(),
    deletedAt: v.optional(v.number()),
    // Denormalised counters.
    reviewCount: v.number(),
    starSum: v.number(),
    openReportCount: v.number(), // distinct open reporters
  })
    .index("by_status_and_postedAt", ["status", "postedAt"])
    .index("by_categoryId_and_status_and_postedAt", [
      "categoryId",
      "status",
      "postedAt",
    ])
    .index("by_creatorId_and_status", ["creatorId", "status"])
    .index("by_status_and_autoHidden", ["status", "autoHidden"])
    .searchIndex("search_title", {
      searchField: "title",
      filterFields: ["status", "categoryId"],
    }),

  /** One row per visitor per artifact per day. Creators' own visits are never recorded. */
  visits: defineTable({
    artifactId: v.id("artifacts"),
    categoryId: v.id("categories"), // denormalised for per-category boards
    /** "p:<profileId>" for a signed-in person, "d:<deviceId>" for a signed-out device. */
    visitorKey: v.string(),
    day: v.string(),
    timeSpentMs: v.number(),
    /** Seen this artifact on an earlier day. */
    returning: v.boolean(),
    /** Actually launched it that day (used it in the frame, or clicked through to its own tab). */
    opened: v.optional(v.boolean()),
  })
    .index("by_artifactId_and_visitorKey_and_day", [
      "artifactId",
      "visitorKey",
      "day",
    ])
    .index("by_artifactId_and_day", ["artifactId", "day"])
    .index("by_day", ["day"])
    .index("by_visitorKey_and_day", ["visitorKey", "day"]),

  /** At most one per person per artifact (editable). */
  reviews: defineTable({
    artifactId: v.id("artifacts"),
    reviewerId: v.id("profiles"),
    stars: v.number(), // 1–5
    note: v.string(),
    updatedAt: v.number(),
    /** Its writer is banned: left out of the artifact's totals until they're unbanned. */
    excluded: v.optional(v.boolean()),
  })
    .index("by_artifactId_and_reviewerId", ["artifactId", "reviewerId"])
    .index("by_artifactId_and_updatedAt", ["artifactId", "updatedAt"])
    .index("by_reviewerId", ["reviewerId"])
    .index("by_updatedAt", ["updatedAt"]),

  reports: defineTable({
    artifactId: v.id("artifacts"),
    reporterId: v.id("profiles"),
    reason: reportReason,
    status: reportStatus,
    resolvedAt: v.optional(v.number()),
    resolvedBy: v.optional(v.id("profiles")),
  })
    .index("by_status", ["status"])
    .index("by_artifactId_and_status", ["artifactId", "status"])
    .index("by_artifactId_and_reporterId", ["artifactId", "reporterId"])
    .index("by_reporterId_and_status", ["reporterId", "status"]),

  /** One row per upload link a member asked for in the last hour (rate limit). */
  uploadGrants: defineTable({
    profileId: v.id("profiles"),
  }).index("by_profileId", ["profileId"]),

  /**
   * Private notes left on the Contact page. Only the owner can read them (admin.feedbackList);
   * nothing else queries this table, and it never shows up anywhere public.
   */
  feedback: defineTable({
    authorId: v.id("profiles"),
    topic: feedbackTopic,
    message: v.string(),
    /** Has the owner opened it in Admin. */
    read: v.boolean(),
  })
    .index("by_read", ["read"])
    .index("by_authorId", ["authorId"]),

  /** Plain per-category taste score for a person or a signed-out device. */
  tasteScores: defineTable({
    /** "p:<profileId>" or "d:<deviceId>" (same keys as visits.visitorKey). */
    ownerKey: v.string(),
    categoryId: v.id("categories"),
    score: v.number(),
  }).index("by_ownerKey_and_categoryId", ["ownerKey", "categoryId"]),

  /** Private to the owner. Every person has one undeletable "Saved" folder (isDefault). */
  folders: defineTable({
    ownerId: v.id("profiles"),
    name: v.string(),
    color: folderColor,
    isDefault: v.boolean(),
    updatedAt: v.number(),
  })
    .index("by_ownerId_and_updatedAt", ["ownerId", "updatedAt"])
    .index("by_ownerId_and_isDefault", ["ownerId", "isDefault"]),

  saves: defineTable({
    folderId: v.id("folders"),
    artifactId: v.id("artifacts"),
    ownerId: v.id("profiles"),
    savedAt: v.number(),
  })
    .index("by_folderId_and_savedAt", ["folderId", "savedAt"])
    .index("by_folderId_and_artifactId", ["folderId", "artifactId"])
    .index("by_ownerId_and_artifactId", ["ownerId", "artifactId"])
    // Scoring (Phase 5): distinct (ownerId, artifactId) saves in a savedAt window.
    .index("by_artifactId_and_savedAt", ["artifactId", "savedAt"])
    .index("by_savedAt", ["savedAt"]),

  /** When a removed save or review was first made (see lib/firstDates.ts). */
  firstDates: defineTable({
    profileId: v.id("profiles"),
    artifactId: v.id("artifacts"),
    kind: v.union(v.literal("save"), v.literal("review")),
    at: v.number(),
  }).index("by_profileId_and_artifactId_and_kind", ["profileId", "artifactId", "kind"]),

  /** Daily board ranks, one row per ranked entry, for "movement since last period". */
  boardSnapshots: defineTable({
    board,
    /** null = overall board. */
    categoryId: v.union(v.id("categories"), v.null()),
    day: v.string(),
    rank: v.number(),
    score: v.number(),
    /** Set for rising/weekly/monthly boards. */
    artifactId: v.optional(v.id("artifacts")),
    /** Set for the creators board. */
    creatorId: v.optional(v.id("profiles")),
    /** Creators board: how many of their live artifacts (in the category) were counted. */
    artifactCount: v.optional(v.number()),
  })
    .index("by_board_and_categoryId_and_day_and_rank", [
      "board",
      "categoryId",
      "day",
      "rank",
    ])
    .index("by_day", ["day"])
    .index("by_artifactId_and_day", ["artifactId", "day"])
    .index("by_creatorId_and_day", ["creatorId", "day"]),

  /** One row per UTC day the boards were (re)computed; the latest is what the boards show. */
  boardRuns: defineTable({
    day: v.string(),
    finishedAt: v.number(),
  }).index("by_day", ["day"]),

  /** followerId follows followeeId. A mutual pair is a "connection". */
  follows: defineTable({
    followerId: v.id("profiles"),
    followeeId: v.id("profiles"),
  })
    .index("by_followerId_and_followeeId", ["followerId", "followeeId"])
    .index("by_followeeId", ["followeeId"]),

  /** LEGACY (passphrase-based chat, replaced by chatDevices/chatThreads/chatMessages). Unused; safe to drop once empty. */
  /**
   * Each person's chat key pair. The public key is shared; the private key only ever leaves
   * the browser wrapped (encrypted) with a passphrase the server never sees.
   */
  chatKeys: defineTable({
    profileId: v.id("profiles"),
    /** ECDH P-256 public key, raw, base64. */
    publicKey: v.string(),
    /** Private key (PKCS8) encrypted with AES-GCM under a PBKDF2 key from the passphrase. */
    wrappedKey: v.string(),
    salt: v.string(),
    iv: v.string(),
    iterations: v.number(),
    updatedAt: v.number(),
  }).index("by_profileId", ["profileId"]),

  /** One chat thread per pair of connected people. userA is the lower id string. */
  conversations: defineTable({
    userA: v.id("profiles"),
    userB: v.id("profiles"),
    lastMessageAt: v.number(),
    lastSenderId: v.id("profiles"),
    /** The latest message, still encrypted, so each side can decrypt its own inbox preview. */
    lastCiphertext: v.string(),
    lastIv: v.string(),
    lastSenderPub: v.string(),
    lastRecipientPub: v.string(),
    /** Last time each side opened the thread (for unread counts). */
    readAtA: v.number(),
    readAtB: v.number(),
  })
    .index("by_userA_and_userB", ["userA", "userB"])
    .index("by_userA_and_lastMessageAt", ["userA", "lastMessageAt"])
    .index("by_userB_and_lastMessageAt", ["userB", "lastMessageAt"]),

  /**
   * An end-to-end encrypted message. The note and any shared artifact are inside
   * `ciphertext`; the server only sees who talked to whom, and when.
   */
  messages: defineTable({
    conversationId: v.id("conversations"),
    senderId: v.id("profiles"),
    ciphertext: v.string(),
    iv: v.string(),
    senderPub: v.string(),
    recipientPub: v.string(),
  }).index("by_conversationId", ["conversationId"]),

  /**
   * One row per browser/device that can read chat. The private key is generated in the
   * browser and never leaves it; only the public key is stored here.
   */
  chatDevices: defineTable({
    profileId: v.id("profiles"),
    deviceId: v.string(),
    /** ECDH P-256 public key, raw, base64. */
    publicKey: v.string(),
    lastSeenAt: v.number(),
    /** The backup key (see chatBackups): never pruned, and restored on a new browser. */
    recovery: v.optional(v.boolean()),
  })
    .index("by_profileId", ["profileId"])
    .index("by_profileId_and_deviceId", ["profileId", "deviceId"]),

  /**
   * A person's chat backup: a recovery key whose private half is wrapped (encrypted) with a
   * passphrase in the browser. The server holds only the wrapped copy, so it can't open it.
   * The matching public key is a chatDevices row with `recovery: true`, so every message
   * sent after the backup is turned on is sealed to it too, and a new browser can restore it.
   */
  chatBackups: defineTable({
    profileId: v.id("profiles"),
    deviceId: v.string(),
    publicKey: v.string(),
    /** PKCS8 private key, AES-GCM sealed under a PBKDF2 key from the passphrase. */
    wrappedKey: v.string(),
    salt: v.string(),
    iv: v.string(),
    iterations: v.number(),
    updatedAt: v.number(),
  }).index("by_profileId", ["profileId"]),

  /** One chat thread per pair of connected people. userA is the lower id string. */
  chatThreads: defineTable({
    userA: v.id("profiles"),
    userB: v.id("profiles"),
    lastMessageAt: v.number(),
    lastSenderId: v.id("profiles"),
    /** Set right after the first message is stored. */
    lastMessageId: v.optional(v.id("chatMessages")),
    /** Last time each side opened the thread (for unread counts). */
    readAtA: v.number(),
    readAtB: v.number(),
  })
    .index("by_userA_and_userB", ["userA", "userB"])
    .index("by_userA_and_lastMessageAt", ["userA", "lastMessageAt"])
    .index("by_userB_and_lastMessageAt", ["userB", "lastMessageAt"]),

  /**
   * An end-to-end encrypted message. The note and any shared artifact are inside
   * `ciphertext`, sealed with a one-off content key; that key is wrapped once per device of
   * the sender and the recipient (`envelopes`). The server sees only who messaged whom, when.
   */
  chatMessages: defineTable({
    threadId: v.id("chatThreads"),
    senderId: v.id("profiles"),
    senderPub: v.string(),
    iv: v.string(),
    ciphertext: v.string(),
    envelopes: v.array(
      v.object({
        deviceId: v.string(),
        iv: v.string(),
        key: v.string(),
        /** Set when the key was re-wrapped later (for the backup key) by a device with this public key. */
        fromPub: v.optional(v.string()),
      })
    ),
  })
    .index("by_threadId", ["threadId"])
    // For the per-person send rate limit.
    .index("by_senderId", ["senderId"]),

  /**
   * What a member sees under the bell: someone followed them, sent them a message, or shared an
   * artifact with them. Message notices from one person are folded into one row (`count`) until
   * they're read. Never holds message text: chat is end-to-end encrypted.
   */
  notifications: defineTable({
    recipientId: v.id("profiles"),
    actorId: v.id("profiles"),
    kind: notificationKind,
    /** Set for "share": the live artifact that was shared. */
    artifactId: v.optional(v.id("artifacts")),
    /** How many messages are folded into this row (always 1 for follow/share). */
    count: v.number(),
    read: v.boolean(),
    /** When the latest thing folded into this row happened. Orders the list. */
    updatedAt: v.number(),
  })
    .index("by_recipientId_and_updatedAt", ["recipientId", "updatedAt"])
    .index("by_recipientId_and_read", ["recipientId", "read"])
    .index("by_recipientId_and_actorId_and_kind", [
      "recipientId",
      "actorId",
      "kind",
    ]),
})
