import { useState } from "react";
import { Form, Link, useLoaderData, useNavigation } from "react-router";
import type { ShouldRevalidateFunctionArgs } from "react-router";

import { api, ApiError, type Album } from "../api";
import { BookmarkButton } from "../components/BookmarkButton";
import { Cover } from "../components/Cover";
import type { Route } from "./+types/search";

const GROUPS = [
  ["studio", "Studio albums"],
  ["compilation", "Compilations"],
  ["other", "Live, soundtracks & other"],
] as const;

export async function clientLoader({ request }: Route.ClientLoaderArgs) {
  const params = new URL(request.url).searchParams;
  const q = (params.get("q") ?? "").trim();
  const by = params.get("by") === "artist" ? "artist" : "album";
  const sort = params.get("sort") === "date" ? "date" : params.get("sort") === "newest" ? "newest" : "popular";
  if (!q) return { q, by, sort, results: null, error: null };
  try {
    const results = await api<Album[]>(`/albums/search?q=${encodeURIComponent(q)}&by=${by}&sort=${sort}`);
    return { q, by, sort, results, error: null };
  } catch (error) {
    // A MusicBrainz hiccup shouldn't break the page (AC2.5); redirects and others still propagate.
    if (error instanceof ApiError) return { q, by, sort, results: null, error: error.message };
    throw error;
  }
}

// Bookmarking must not re-run the MusicBrainz search.
export function shouldRevalidate({ formMethod, defaultShouldRevalidate }: ShouldRevalidateFunctionArgs) {
  const isMutation = formMethod !== undefined && formMethod.toUpperCase() !== "GET";
  return isMutation ? false : defaultShouldRevalidate;
}

export default function Search() {
  const { q, by, sort, results, error } = useLoaderData<typeof clientLoader>();
  const [text, setText] = useState(q);
  const searching = useNavigation().state === "loading";
  return (
    <>
      <h1>Search albums</h1>
      <Form method="get" role="search">
        <div style={{ display: "flex", gap: "0.5rem", alignItems: "end", flexWrap: "wrap", marginBottom: "0.75rem" }}>
          <label style={{ margin: 0 }}>
            Search by
            <select name="by" defaultValue={by} style={{ display: "block", padding: "0.5rem", font: "inherit" }}>
              <option value="album">Album</option>
              <option value="artist">Artist or group</option>
            </select>
          </label>
          <label style={{ margin: 0 }}>
            Sort by
            <select name="sort" defaultValue={sort} style={{ display: "block", padding: "0.5rem", font: "inherit" }}>
              <option value="popular">Most popular (artist search)</option>
              <option value="date">Oldest first</option>
              <option value="newest">Newest first</option>
            </select>
          </label>
          <label style={{ margin: 0, flex: 1, minWidth: "12rem" }}>
            Album name
            <input name="q" type="search" style={{ maxWidth: "none" }} value={text} onChange={(e) => setText(e.target.value)} />
          </label>
          <button type="submit" disabled={!text.trim()}>
            Search
          </button>
        </div>
      </Form>
      <div aria-live="polite">
        {searching && <div className="spinner" role="status" aria-label="Searching" />}
        {!searching && error && <p role="alert">{error}</p>}
        {!searching && results?.length === 0 && <p>No albums found for “{q}”.</p>}
      </div>
      {!searching &&
        GROUPS.map(([kind, title]) => {
          const albums = results?.filter((a) => (a.kind ?? "studio") === kind) ?? [];
          return (
            albums.length > 0 && (
              <section key={kind}>
                <h2>{title}</h2>
                <ul className="grid">
                  {albums.map((album) => (
                    <li key={album.mbid} className="card">
                      <Cover url={album.cover_url} album={album.name} artist={album.artist} />
                      <Link to={`/album?mbid=${album.mbid}`}>
                        {album.name}
                        {album.release_date && ` (${album.release_date.slice(0, 4)})`}
                      </Link>
                      <span>{album.artist}</span>
                      <BookmarkButton album={album} />
                    </li>
                  ))}
                </ul>
              </section>
            )
          );
        })}
    </>
  );
}
