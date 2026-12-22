# Music Bookmark

Search albums, artists and songs, bookmark the ones you want to remember, rate them, and keep a listening diary.
Several accounts can share one install, each with its own bookmarks and diary. No API keys are needed.

Built spec-first: see [`specs/`](specs) (constitution, spec, plan, tasks).

**Stack:** FastAPI + SQLAlchemy + SQLite (backend), React Router in SPA mode + TypeScript (frontend).
Music data: [Deezer](https://developers.deezer.com/api) first, with [MusicBrainz](https://musicbrainz.org) and the
Cover Art Archive as the fallback when Deezer finds nothing or is down.

## Features

- **Search** by album, artist or song, optionally narrowed to one artist ("Filter by artist"). Sort by popularity
  (artist and song searches), oldest or newest. Results are grouped by kind and the groups collapse.
- **Bookmarks** for albums and songs, in two collapsible groups. Click a card to open its detail popup.
- **Rating:** 1–5 stars, set in the popup.
- **Listen elsewhere:** the popup has icon links that search the artist and title on Deezer, Spotify, Apple Music
  and YouTube (plain search URLs, no accounts or keys).
- **Log and diary:** press **Log** in the popup to record that you listened on a given day, with an optional
  review. The **Diary** tab lists entries newest first, grouped by month. The same item can be logged many times.
  Each entry keeps the stars the bookmark had when it was logged.

## Setup

You need [uv](https://docs.astral.sh/uv/), Node 20+ and [pnpm](https://pnpm.io/installation).

```sh
cd backend
uv sync
cp .env.example .env     # optional, but see the note below
cd ../frontend && pnpm install
```

> **Set `MUSICBRAINZ_CONTACT` in `backend/.env`** to your email or a URL. MusicBrainz asks every client to identify
> itself, and anonymous clients share a small request budget, so you will see frequent slowdowns and "MusicBrainz
> isn't responding" errors without it. The contact is sent only to MusicBrainz, in the `User-Agent`.

## Running

**Development** (two terminals; Vite proxies `/api` to the backend, so cookies just work):

```sh
cd backend  && uv run fastapi dev --port 8005   # http://localhost:8005
cd frontend && pnpm dev                          # http://localhost:5173  ← open this one
```

**Daily use** (one process, one port):

```sh
cd frontend && pnpm build
cd ../backend && uv run fastapi run --port 8005    # http://localhost:8005
```

Then sign up and search. Use another port if you like, but match `BACKEND_URL` in `frontend/vite.config.ts`.

Deezer answers quickly. When the app falls back to MusicBrainz it allows about one request per second, so the app
queues its requests: search takes a second or two, and opening an album takes a few seconds (two requests).

## Tests

```sh
cd backend  && uv run pytest && uv run ruff check .
cd frontend && pnpm test && pnpm typecheck
```

Deezer and MusicBrainz are always faked in tests, so they need no network.

## Upgrading an existing database

Tables and columns added since the first release (`vote`, `song_name`, `release_date`, the `log_entries` table) are
created when the backend starts, so an old `music_bookmark.db` keeps working. There are no migrations beyond that.

## Upgrading from the Last.fm version

Last.fm now requires a paid Pro subscription for its read API, so the app moved to MusicBrainz (see
`specs/constitution.md`, amendments). Accounts and bookmarks are kept. Saved Last.fm keys are no longer used;
they stay in an unused column of your database file (`backend/music_bookmark.db`), which is harmless. To remove
them, delete that file and sign up again.

## Manual check (NFR1–3)

Done before a release. Result of 2026-12-06, run with a scripted headless Chromium against the built app and the real MusicBrainz (no contact set):

- [x] Search: 30 results in about 1.9 s. Album detail (11 tracks): about 1.3 s.
- [x] 375 px: one column, no sideways scrolling. 1280 px: a 4-column grid. Missing covers show the placeholder.
- [x] Keyboard only (no mouse): sign up → search → bookmark → open album → remove all work, and the focused control has a visible outline.
- [ ] Still to do by a person: a quick look on a real phone, and a screen-reader pass if you use one.
