/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as account from "../account.js";
import type * as admin from "../admin.js";
import type * as artifacts from "../artifacts.js";
import type * as boards from "../boards.js";
import type * as categories from "../categories.js";
import type * as chat from "../chat.js";
import type * as crons from "../crons.js";
import type * as feed from "../feed.js";
import type * as feedback from "../feedback.js";
import type * as folders from "../folders.js";
import type * as follows from "../follows.js";
import type * as http from "../http.js";
import type * as lib_auth from "../lib/auth.js";
import type * as lib_cards from "../lib/cards.js";
import type * as lib_colours from "../lib/colours.js";
import type * as lib_firstDates from "../lib/firstDates.js";
import type * as lib_folders from "../lib/folders.js";
import type * as lib_mix from "../lib/mix.js";
import type * as lib_relink from "../lib/relink.js";
import type * as lib_scoring from "../lib/scoring.js";
import type * as lib_validators from "../lib/validators.js";
import type * as lib_visitor from "../lib/visitor.js";
import type * as messages from "../messages.js";
import type * as notifications from "../notifications.js";
import type * as profiles from "../profiles.js";
import type * as relink from "../relink.js";
import type * as reports from "../reports.js";
import type * as reviews from "../reviews.js";
import type * as saves from "../saves.js";
import type * as search from "../search.js";
import type * as seed from "../seed.js";
import type * as share from "../share.js";
import type * as site from "../site.js";
import type * as taste from "../taste.js";
import type * as visits from "../visits.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  account: typeof account;
  admin: typeof admin;
  artifacts: typeof artifacts;
  boards: typeof boards;
  categories: typeof categories;
  chat: typeof chat;
  crons: typeof crons;
  feed: typeof feed;
  feedback: typeof feedback;
  folders: typeof folders;
  follows: typeof follows;
  http: typeof http;
  "lib/auth": typeof lib_auth;
  "lib/cards": typeof lib_cards;
  "lib/colours": typeof lib_colours;
  "lib/firstDates": typeof lib_firstDates;
  "lib/folders": typeof lib_folders;
  "lib/mix": typeof lib_mix;
  "lib/relink": typeof lib_relink;
  "lib/scoring": typeof lib_scoring;
  "lib/validators": typeof lib_validators;
  "lib/visitor": typeof lib_visitor;
  messages: typeof messages;
  notifications: typeof notifications;
  profiles: typeof profiles;
  relink: typeof relink;
  reports: typeof reports;
  reviews: typeof reviews;
  saves: typeof saves;
  search: typeof search;
  seed: typeof seed;
  share: typeof share;
  site: typeof site;
  taste: typeof taste;
  visits: typeof visits;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
