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
export type Album = { name: string; artist: string; cover_url: string; mbid: string; kind?: string; release_date?: string; song?: string };
export type AlbumInfo = Album & {
  tracks: { name: string; duration: number | null }[];
  bookmark_id: number | null;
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
  created_at: string;
};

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
  if (code === "not_authenticated") throw redirect("/login");
  throw new ApiError(response.status, code, t(body.message ?? "Something went wrong."));
}

/** Turns an ApiError into `{error}` for a form to show; anything else (redirects) keeps going. */
export function formError(error: unknown): { error: string } {
  if (error instanceof ApiError) return { error: error.message };
  throw error;
}
