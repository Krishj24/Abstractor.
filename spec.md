# Abstractor — spec

## The business

Abstractor is a gallery where programmers, developers and vibe coders show off the things they've built — anything from a gloriously useless toy to a daily tool like GeoCmx (geo-cmx.vercel.app), a geopolitics-to-commodities briefing its maker actually uses. It's run by one person (the owner), open to anyone, and has no team behind it. Visitors drift through artifacts Pinterest-style, try them live, review the ones they like, and watch the leaderboards to see what's rising.

The app fits this shape because Abstractor never hosts anything: every artifact already lives at its own URL. Abstractor only points at it, frames it, and measures who comes back. That keeps it a gallery and not a hosting platform, and it keeps a one-person operation possible.

## The core flow

```
 creator signs in
        │
        ▼
 submits artifact ──► LIVE immediately (no approval queue)
 (link, title, pitch,        │
  cover, category)           ▼
                    visitors drift onto it (feed / Drift / search / boards)
                             │
                     open it, use it live, come back another day
                             │
                     save it into one of their folders
                     some leave a review (1–5★ + short note)
                             │
                             ▼
              visits + returns + saves + reviews ──► score
                             │
         ┌───────────────────┼─────────────────────┐
         ▼                   ▼                     ▼
      Rising            Weekly / Monthly        Creators board
  (new & growing)    (score in the window)   (sum of their artifacts)
         └──── each board overall and per category ────┘

   at any point: Report ──► owner's queue ──► dismiss / hide / ban
```

**Abstractor does everything from "here's a link to my thing" to "it's ranked #3 in Finance this week". It never hosts code or files, has no following or notifications, and has no comment threads.**

## Data model

```
Person ──< Artifact ──< Review
   │           │
   │           ├──< Visit
   │           └──< Report
   ├──< TasteScore (per category; also kept per device for signed-out visitors)
   └──< Folder ──< Save >── Artifact
Category ──< Artifact
```

| Record | Fields that carry logic |
|---|---|
| **Person** | name, avatar, one-line bio, links (GitHub, X, site), role (member / owner), status: `active → banned` |
| **Artifact** | creator, live URL, title, one-line pitch, cover image, category (exactly one), embeddable (yes/no, decides frame vs "Open ↗"), posted date, status: `live ⇄ hidden`, `live → deleted`, `hidden → deleted` |
| **Category** | name, sort order. The owner manages the list. Starts with: Daily tools · Office tools · Fun tools · Finance & markets · Dev tools · AI & agents · Games · Toys & experiments · Visual & generative art · Data & dashboards · Learning & explainers |
| **Visit** | artifact, visitor (person or device), day, time spent, returning? (seen this artifact on an earlier day) |
| **Review** | artifact, reviewer, stars 1–5, short note, at most one per person per artifact (editable) |
| **Report** | artifact, reporter, reason (broken link / spam / harmful or offensive / stolen work), status: `open → dismissed` or `open → actioned` |
| **TasteScore** | person or device, category, score |
| **Folder** | owner, name, colour (from the same palette as categories), default? (every person has one "Saved" folder that can't be deleted or renamed). Private to its owner. |
| **Save** | folder, artifact, date. An artifact can sit in several of one person's folders. Deleting a folder moves anything saved only there into "Saved". |

**Scoring.** An artifact's score in a window counts **returning visitors** most, then **reviews**, then **first-time visitors**. As a starting point, one return visit is worth 10 first-time visits, and a 5★ review is worth 2 return visits (stars push up or down: 5★ adds the most, 1★ subtracts). A **save** counts like a return visit, once per person per artifact, however many folders it lands in. Each visitor counts once per artifact per day. The weighting is deliberate: a toy with thousands of one-off visitors should not outrank a tool people come back to.
- **Rising**: posted in the last 30 days, ranked by how fast the score is growing.
- **Weekly / Monthly**: score earned in the last 7 or 30 days only, not all-time.
- **Creators**: sum of a creator's artifact scores in the same window.
- Every board can be viewed overall or by category.

Choices that are easy to get wrong:
- **Creators' own visits and reviews count for nothing**, a visitor counts once a day, and the average rating only shows from 3 reviews up. Together these stop one person, or a friend, from gaming the boards.
- **Boards are windowed, not all-time.** Old hits fall off, which keeps browsing fresh.
- **Taste is a plain score per category, not a recommendation engine.** Opening an artifact adds a little, real time spent, return visits and good reviews add more, and quick bounces take a little away. Newcomers start even. Signed-out visitors' scores are saved per device and carry over when they sign up.
- **5 reports from different people auto-hide an artifact** until the owner reviews it. **Deleting** an artifact removes it from every board, along with its reviews.

## Screens

#### Home feed (the heart of the app)
A Pinterest-style endless grid of artifact covers. For someone with a taste history it's about 60% their top categories, 30% neighbouring categories, and 10% a wildcard from a category they've never opened. A newcomer gets an even shuffled mix. It reshuffles every visit and leans toward newer and less-seen artifacts. Above the grid, every category is a colourful folder with a few covers poking out; picking one narrows the grid. Every card has a bookmark to save it. Search covers artifact titles and creator names. No ranking appears here.

The whole app should feel like a playful studio, not a company dashboard: a single board with a magazine-style top bar, no sidebar, big mixed-weight headlines, hand-written notes, and colour carried by the artifacts and folders.

#### My folders
The signed-in person's own folders of saves, shown as chunky coloured folders with the saved covers sticking out. A "New folder" tile asks for a name and a colour. Private: nobody else can see them, and they don't appear on the creator profile.

#### Folder
One folder's saves as a grid. Change its colour, rename or delete it ("Saved" can't be renamed or deleted), and start Drift from here. An empty folder sends you off to Drift or the gallery.

#### Save picker
From the bookmark on any card or the artifact page: tick the folders it belongs in, or type a name to make a new folder on the spot. Saving without picking puts it in "Saved".

#### Drift
A full-screen slider, started from the Drift button on any screen. It begins near the current artifact or category and drifts further out with each swipe, using the same taste mix. With a category filter on, it stays inside that category. Each slide shows the artifact live where possible.

#### Artifact page
The live artifact in a large frame, or a big "Open ↗" if the site blocks embedding. Below it: title, pitch, creator (linked), category, review summary (the average shows from 3 reviews up) and the reviews. Signed-in visitors can leave or edit their review and report the artifact. The creator sees edit and delete here. No comment threads and no replies to reviews.

#### Leaderboards
Tabs for **Rising · Weekly · Monthly · Creators**, each switchable between overall and one category. Each row shows the rank, cover or avatar, name, and movement since the last period.

#### Creator profile
Name, avatar, bio, links, their **Creators board rank** (overall and in their strongest category) and a grid of their artifacts. No follow button.

#### Submit / edit artifact
Link, title, one-line pitch, cover image and one category. The artifact goes live on save. Abstractor checks whether the link can be embedded and sets frame vs "Open ↗" from that.

#### Signed-out view
Everything above is browsable without an account, and taste builds per device. Submitting, saving, reviewing and reporting prompt the visitor to sign in.

#### Empty states
Before the owner has seeded the gallery, the feed shows "Nothing here yet. Be the first to post." A board with too little activity in its window says so rather than showing a list of zeros.

#### Settings
The signed-in user's own account, reachable from the user menu. Available to every role.
- **Profile**: name, avatar, bio, links. Editable.
- **Credentials**: change email and change password, both through the auth provider. A new email must be confirmed, and a password change asks for the current one.
- Team and moderation are **not** here. Settings covers only "my own account".

#### Admin (owner only)
- **Reports queue**: open reports grouped by artifact, with dismiss / hide artifact / ban creator. Auto-hidden artifacts appear at the top.
- **Categories**: add, rename and reorder.
- **People**: list, ban and unban.
- **Hidden artifacts**: review and restore.

## Roles

| | Visitor (signed out) | Member | Owner |
|---|---|---|---|
| Browse feed, Drift, boards, profiles | ✅ | ✅ | ✅ |
| Taste-shaped feed | ✅ (per device) | ✅ | ✅ |
| Submit, edit or delete own artifacts | ❌ | ✅ | ✅ |
| Review others' artifacts | ❌ | ✅ | ✅ |
| Report an artifact | ❌ | ✅ | ✅ |
| Save to own folders, manage own folders | ❌ | ✅ | ✅ |
| See own hidden artifacts | ❌ | ✅ | ✅ |
| Reports queue, hide, ban | ❌ | ❌ | ✅ |
| Manage categories | ❌ | ❌ | ✅ |

## Later

- Hosting or uploading code and files on Abstractor itself
- Following creators, notifications, activity feeds
- Comment threads and replies to reviews
- "Built with" tags (React, Claude, Three.js …)
- Machine-learning or "people like you also liked" recommendations
- A featured / staff picks slot
- Automated broken-link checking
- Appeals for hidden artifacts or bans
- Upvotes or likes separate from reviews
- Sharing a folder publicly, or browsing other people's folders
- Collaborative folders
