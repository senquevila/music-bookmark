import { useState } from "react";
import { Form, Link, useLoaderData, useNavigation } from "react-router";
import type { ShouldRevalidateFunctionArgs } from "react-router";

import { api, ApiError, type Album } from "../api";
import { BookmarkButton } from "../components/BookmarkButton";
import { Cover } from "../components/Cover";
import type { Route } from "./+types/search";

export async function clientLoader({ request }: Route.ClientLoaderArgs) {
  const params = new URL(request.url).searchParams;
  const q = (params.get("q") ?? "").trim();
  const by = params.get("by") === "artist" ? "artist" : "album";
  if (!q) return { q, by, results: null, error: null };
  try {
    const results = await api<Album[]>(`/albums/search?q=${encodeURIComponent(q)}&by=${by}`);
    return { q, by, results, error: null };
  } catch (error) {
    // A MusicBrainz hiccup shouldn't break the page (AC2.5); redirects and others still propagate.
    if (error instanceof ApiError) return { q, by, results: null, error: error.message };
    throw error;
  }
}

// Bookmarking must not re-run the MusicBrainz search.
export function shouldRevalidate({ formMethod, defaultShouldRevalidate }: ShouldRevalidateFunctionArgs) {
  const isMutation = formMethod !== undefined && formMethod.toUpperCase() !== "GET";
  return isMutation ? false : defaultShouldRevalidate;
}

export default function Search() {
  const { q, by, results, error } = useLoaderData<typeof clientLoader>();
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
      {!searching && results && results.length > 0 && (
        <ul className="grid">
          {results.map((album) => (
            <li key={`${album.artist}/${album.name}`} className="card">
              <Cover url={album.cover_url} album={album.name} artist={album.artist} />
              <Link to={`/album?mbid=${album.mbid}`}>
                {album.name}
              </Link>
              <span>{album.artist}</span>
              <BookmarkButton album={album} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
