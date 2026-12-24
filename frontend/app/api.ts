import { redirect } from "react-router";

import { t } from "./i18n";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

export type Me = { username: string };
export type Album = { name: string; artist: string; cover_url: string; mbid: string; kind?: string; release_date?: string; song?: string; bookmark_id?: number | null };
/** Last search results, so switching between oldest/newest re-sorts them instead of calling the API.
 * Cleared on bookmarking and on leaving the search page, so bookmark_id never goes stale. */
export const lastSearch: { key?: string; results?: Album[] } = {};
export type AlbumInfo = Album & {
  tracks: { name: string; duration: number | null }[];
};
export type Bookmark = {
  id: number;
  album_name: string;
  artist_name: string;
  song_name: string | null;
  release_date: string | null;
  cover_url: string | null;
  mbid: string | null;
  vote: number;
  pinned: boolean;
  created_at: string;
};

export type List = { id: number; name: string; token: string; items: Bookmark[] };
export type SharedList = { name: string; owner: string; mine: boolean; items: Omit<Bookmark, "id" | "vote" | "pinned" | "created_at">[] };

export type DiaryEntry = { id: number; logged_on: string; review: string | null; tags: string[]; liked: boolean; vote: number; bookmark: Bookmark };

type Options = { method?: string; json?: unknown };

/**
 * Typed fetch for our own backend. Used from route loaders and actions, so the two session
 * problem can simply be thrown as a redirect: no session → /login. Any other error is thrown as
 * an ApiError with a message that is safe to show.
 */
export async function api<T = void>(path: string, { method = "GET", json }: Options = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: json === undefined ? undefined : { "Content-Type": "application/json" },
      body: json === undefined ? undefined : JSON.stringify(json),
    });
  } catch {
    throw new ApiError(0, "network", t("Can't reach the server. Check your connection and try again."));
  }
  if (response.status === 204) return undefined as T;
  const body = await response.json().catch(() => ({}));
  if (response.ok) return body as T;

  const code: string = body.code ?? "error";
  if (code === "not_authenticated") {
    const here = window.location.pathname + window.location.search; // come back here (e.g. a shared list) after logging in
    throw redirect(here.length > 1 && !here.startsWith("/login") ? `/login?next=${encodeURIComponent(here)}` : "/login");
  }
  throw new ApiError(response.status, code, t(body.message ?? "Something went wrong."));
}

/** Where to go after logging in or signing up: `?next=`, if it's one of our own paths. */
export function nextPath(request: Request): string {
  const next = new URL(request.url).searchParams.get("next") ?? "";
  return /^\/(?![/\\])/.test(next) ? next : "/"; // not "//evil" or "/\evil"
}

/** Turns an ApiError into `{error}` for a form to show; anything else (redirects) keeps going. */
export function formError(error: unknown): { error: string } {
  if (error instanceof ApiError) return { error: error.message };
  throw error;
}
