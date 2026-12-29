# Music Bookmark

Search albums, artists and songs, bookmark the ones you want to remember, rate them, and keep a listening diary.
Several accounts can share one install, each with its own bookmarks and diary. No API keys are needed.

Built spec-first: see [`specs/`](specs) (constitution, spec, plan, tasks).

**Stack:** FastAPI + SQLAlchemy + SQLite (backend), React Router in SPA mode + TypeScript (frontend).
Music data: [Deezer](https://developers.deezer.com/api) first, with [MusicBrainz](https://musicbrainz.org) and the
Cover Art Archive as the fallback when Deezer finds nothing or is down.

## Features

![My bookmarks: albums and songs with star ratings](docs/bookmarks.png)

- **Search** by album, artist or song, optionally narrowed to one artist ("Filter by artist"). Sort by popularity
  (artist and song searches), oldest or newest. Results are grouped by kind and the groups collapse.
- **Bookmarks** for albums and songs, in two collapsible groups. Click a card to open its detail popup.
- **Rating:** 1–5 stars, set in the popup.
- **Listen elsewhere:** the popup has icon links that search the artist and title on Deezer, Spotify, Apple Music
  and YouTube (plain search URLs, no accounts or keys).
- **Log and diary:** press **Log** in the popup to record that you listened on a given day, with an optional
  review. The **Diary** tab lists entries newest first, grouped by month. The same item can be logged many times.
  Each entry keeps the stars the bookmark had when it was logged.
- **Lists:** the **Lists** tab groups bookmarks under a name (press **Edit** to pick albums and songs). Each list
  has its own share link (`/lists/<token>`). Someone else who opens it, signed in, sees the list and can press
  **Accept**: that copies it into their account as their own list, adding any missing items to their bookmarks
  (without your ratings). Later changes on either side don't affect the other copy.
  Someone without an account goes through log in → sign up and lands back on the list. **Settings → Invite
  someone** sends that link (or just the signup page) by email or WhatsApp.
  **Delete** asks whether to delete only the list (its bookmarks stay) or everything (the list, its bookmarks and
  their diary entries).
- **Profile menu:** the button at the top right opens **Account**, **Settings** and **Log out**. Account changes
  your username or password (changing the password signs out your other devices). Settings has the theme (light
  or dark) and the language (English or Spanish), both saved in the browser, not in the account.

## Setup

You need [uv](https://docs.astral.sh/uv/), Node 20+ and [pnpm](https://pnpm.io/installation).

```sh
make install                                # git fetch (if a remote exists) + uv sync (backend) + pnpm install (frontend)
make clean install                          # optional: wipe old deps first and reinstall
cp backend/.env.example backend/.env        # optional, but see the note below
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

Or both in one terminal with `make run [BACKEND_PORT=8005]` (Ctrl+C stops both). The frontend stays on
http://localhost:5173 and proxies `/api` to whichever backend port you pick.

To open the dev setup from another device on your tailnet: `make tailscale BACKEND_PORT=5173`, then use the
`https://<machine>.<tailnet>.ts.net` URL it prints. For the daily-use setup, serve the backend port instead.

**Daily use** (one process, one port):

```sh
make serve [BACKEND_PORT=8005]              # builds the frontend, then serves it on http://localhost:8005
```

Then sign up and search. Use another backend port if you like; in development, start the frontend with the same `BACKEND_PORT` (`make run BACKEND_PORT=<port>` does this for you).

Deezer answers quickly. When the app falls back to MusicBrainz it allows about one request per second, so the app
queues its requests: search takes a second or two, and opening an album takes a few seconds (two requests).

## On your phone (Android)

The app installs as a PWA and uses the same server and data as the browser. There is no separate Android project.
Installing needs HTTPS, and [Tailscale](https://tailscale.com) provides it with no open ports:

1. Run the daily-use server above on the Mac.
2. Install Tailscale on the Mac and the phone, signed in to the same account.
3. On the Mac: `make tailscale [BACKEND_PORT=8005]`. It prints `https://<mac>.<tailnet>.ts.net`.
4. On the phone, open that URL in Chrome, log in, then menu → **Install app**.

The phone can reach the app only while the Mac is on and the server is running.

## Database migrations

The schema is managed with [Alembic](https://alembic.sqlalchemy.org) (`backend/migrations/`). The backend applies
pending migrations on every start, so there is nothing to run by hand. After changing `backend/app/models.py`:

```sh
cd backend
uv run alembic revision --autogenerate -m "describe the change"   # then read the new file in migrations/versions/
uv run alembic upgrade head                                       # optional: the app does this on start
```

A test fails if the models and the migrations drift apart.

## Tests

```sh
cd backend  && uv run pytest && uv run ruff check .
cd frontend && pnpm test && pnpm typecheck
```

Deezer and MusicBrainz are always faked in tests, so they need no network.
