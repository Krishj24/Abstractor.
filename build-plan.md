# Abstractor — build plan

Stack: Vite + React (prototype UI, unchanged look) · Convex (DB + functions) · WorkOS AuthKit · deployed on Vercel.
Single tenant. Public reads, sign-in required for actions (submit, save, review, report). Open self-signup.

## Phase 0 — Setup
- [x] Git repo at root, prototype baseline commit
- [x] WorkOS: dev redirect URI `http://localhost:5173/callback`, CORS origin `http://localhost:5173`
- [x] Install `convex`, `@convex-dev/workos`, `@workos-inc/authkit-react`
- [x] Convex login + dev deployment linked (`npx convex dev`)

## Phase 1 — Foundation: auth, schema, profiles, categories
- [x] `convex/schema.ts` for the full data model (profiles, categories, artifacts, visits, reviews, reports, tasteScores, folders, saves, boardSnapshots)
- [x] `convex/auth.config.ts` for WorkOS JWTs; `WORKOS_CLIENT_ID` set on Convex
- [x] `AuthKitProvider` → `ConvexProviderWithAuthKit` in `main.tsx`; `/callback` route
- [x] Shared auth helpers (`getViewer`, `requireMember`, `requireOwner`), banned users blocked
- [x] Profile auto-created on first sign-in (handle, name, avatar from WorkOS); owner = `OWNER_EMAIL` Convex env
- [x] Categories seeded (the spec's starting list is config, not demo data) via idempotent internal mutation
- [x] Session component reads the real viewer; sign-in dialog launches AuthKit; app-wide error boundary → Sonner
- [x] Remove prototype map (`/screens`, Index.tsx) and demo variant routes

## Phase 2 — Artifacts, profiles, artifact page
- [x] Submit / edit / delete artifact (owner of artifact only), cover upload to Convex storage
- [x] Embeddability check action (X-Frame-Options / CSP frame-ancestors) → `embeddable`
- [x] Artifact page: live frame or "Open ↗", creator, category; creator edit/delete
- [x] Creator profile: bio, links, artifacts grid (own hidden artifacts visible to self)

## Phase 3 — Feed, visits, taste, search, Drift
- [x] Device id for signed-out visitors; visit recording (once per visitor/artifact/day, returning flag, time spent; creators' own ignored)
- [x] Taste scores per person/device; merge device → person on sign-in
- [x] Home feed 60/30/10 mix, reshuffle, newer/less-seen lean, category folders, search (titles + creator names)
- [x] Drift slider using the same mix, category-locked when filtered
- [x] Empty state "Nothing here yet. Be the first to post."

## Phase 4 — Folders and saves
- [x] Default "Saved" folder per person (undeletable, unrenamable)
- [x] Folders list, folder page (rename, recolour, delete → orphans move to Saved), save picker

## Phase 5 — Reviews, reports, scoring, leaderboards
- [x] Reviews (1 per person per artifact, editable, not on own artifact); average only from 3 reviews
- [x] Reports; 5 distinct reporters auto-hide
- [x] Scoring per window; Rising / Weekly / Monthly / Creators boards, overall + per category, movement vs previous period
- [x] Daily cron snapshots board ranks for movement; "too little activity" state
- [x] Profile shows Creators-board rank overall + strongest category

## Phase 6 — Settings and Admin
- [x] Settings: profile edit; email/password changes via WorkOS (Convex actions)
- [x] Admin (owner only, server-enforced): reports queue, categories add/rename/reorder, people ban/unban, hidden artifacts restore

## Phase 7 — Sweep
- [x] Delete `src/mock-data.ts`
- [x] Every exported Convex function checked for auth / intended public read
- [x] Empty states, error paths, no raw errors
- [x] `npm run build` passes; WorkOS doctor clean
- [ ] Vercel: code ready (app/vercel.json, app/.env.example); still to do: create project, set env vars, prod redirect URI, WorkOS custom auth domain

## Owner bootstrap (after everything)
- [ ] Ask for owner email, set `OWNER_EMAIL` on dev Convex, send WorkOS invitation
