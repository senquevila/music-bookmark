import { useEffect, useState } from "react";
import type { ShouldRevalidateFunctionArgs } from "react-router";
import { Form, Link, useLoaderData, useNavigation } from "react-router";

import { type Album, ApiError, api, lastSearch } from "../api";
import { BookmarkButton } from "../components/BookmarkButton";
import { Cover } from "../components/Cover";
import { useT } from "../i18n";
import type { Route } from "./+types/search";

// Same order the backend uses: undated albums last either way.
const byDate = (albums: Album[], newest: boolean) =>
  [...albums].sort((a, b) => {
    const [x, y] = [a.release_date || (newest ? "" : "9999"), b.release_date || (newest ? "" : "9999")];
    return newest ? y.localeCompare(x) : x.localeCompare(y);
  });

const year = (date?: string) => (date ? ` (${date.slice(0, 4)})` : "");

const GROUPS = [
  ["studio", "Studio albums"],
  ["compilation", "Compilations"],
  ["other", "Live, soundtracks & other"],
] as const;

export async function clientLoader({ request }: Route.ClientLoaderArgs) {
  const params = new URL(request.url).searchParams;
  const q = (params.get("q") ?? "").trim();
  const by = ["artist", "song"].includes(params.get("by") ?? "") ? (params.get("by") as "artist" | "song") : "album";
  // Popularity isn't available for album search, so it falls back to date there.
  const wanted = params.get("sort");
  const sort = wanted === "newest" ? "newest" : wanted === "date" || by === "album" ? "date" : "popular";
  const artist = by === "artist" ? "" : (params.get("artist") ?? "").trim();
  if (!q) return { q, by, sort, artist, results: null, error: null };
  // The backend returns the same albums for every sort, so date orders can be done here.
  const key = JSON.stringify([q, by, artist]);
  if (sort !== "popular" && lastSearch.key === key && lastSearch.results)
    return { q, by, sort, artist, results: byDate(lastSearch.results, sort === "newest"), error: null };
  try {
    const results = await api<Album[]>(`/albums/search?q=${encodeURIComponent(q)}&by=${by}&sort=${sort}${artist ? `&artist=${encodeURIComponent(artist)}` : ""}`);
    Object.assign(lastSearch, { key, results });
    return { q, by, sort, artist, results, error: null };
  } catch (error) {
    // A MusicBrainz hiccup shouldn't break the page (AC2.5); redirects and others still propagate.
    if (error instanceof ApiError) return { q, by, sort, artist, results: null, error: error.message };
    throw error;
  }
}

// Bookmarking must not re-run the MusicBrainz search.
export function shouldRevalidate({ formMethod, defaultShouldRevalidate }: ShouldRevalidateFunctionArgs) {
  const isMutation = formMethod !== undefined && formMethod.toUpperCase() !== "GET";
  return isMutation ? false : defaultShouldRevalidate;
}

export default function Search() {
  const t = useT();
  const { q, by, sort, artist, results, error } = useLoaderData<typeof clientLoader>();
  const [text, setText] = useState(q);
  const [artistText, setArtistText] = useState(artist);
  const [useArtist, setUseArtist] = useState(artist !== "");
  const [pickedBy, setPickedBy] = useState(by);
  const [pickedSort, setPickedSort] = useState(sort);
  const canPopular = pickedBy !== "album";
  const searching = useNavigation().state === "loading";
  useEffect(() => () => { lastSearch.key = undefined; }, []); // other pages may change bookmarks
  // Re-run the search when a select changes; onSubmit below skips it while the query is empty.
  const resubmit = (e: React.ChangeEvent<HTMLSelectElement>) => e.currentTarget.form?.requestSubmit();
  return (
    <>
      <h1>{t("Search albums")}</h1>
      <Form method="get" role="search" onSubmit={(e) => !text.trim() && e.preventDefault()}>
        <div style={{ display: "flex", gap: "0.5rem", alignItems: "start", flexWrap: "wrap", marginBottom: "0.75rem" }}>
          <label style={{ margin: 0 }}>
            {t("Search by")}
            <select name="by" value={pickedBy} onChange={(e) => { setPickedBy(e.target.value as typeof by); resubmit(e); }} style={{ display: "block", padding: "0.5rem", font: "inherit", minWidth: "12rem" }}>
              <option value="album">{t("Album")}</option>
              <option value="artist">{t("Artist or group")}</option>
              <option value="song">{t("Song")}</option>
            </select>
          </label>
          <label style={{ margin: 0 }}>
            {t("Sort by")}
            <select name="sort" value={canPopular || pickedSort !== "popular" ? pickedSort : "date"} onChange={(e) => { setPickedSort(e.target.value as typeof sort); resubmit(e); }} style={{ display: "block", padding: "0.5rem", font: "inherit", minWidth: "12rem" }}>
              {canPopular && <option value="popular">{t("Most popular")}</option>}
              <option value="date">{t("Oldest first")}</option>
              <option value="newest">{t("Newest first")}</option>
            </select>
          </label>
          <div style={{ flex: 1, minWidth: "12rem" }}>
            <label style={{ margin: 0 }}>
              {t("Search for")}
              <input name="q" type="search" style={{ maxWidth: "none" }} value={text} onFocus={() => setText("")} onChange={(e) => setText(e.target.value)} />
            </label>
            {pickedBy !== "artist" && (
              <label style={{ margin: "0.4rem 0 0", display: "flex", gap: "0.3rem", alignItems: "center", fontSize: "0.85rem" }}>
                <input type="checkbox" checked={useArtist} onChange={(e) => { setUseArtist(e.target.checked); if (!e.target.checked) setArtistText(""); }} style={{ width: "0.9rem", height: "0.9rem", padding: 0 }} />
                {t("Filter by artist")}
              </label>
            )}
          </div>
          {pickedBy !== "artist" && useArtist && (
            <label style={{ margin: 0, minWidth: "10rem" }}>
              {t("Artist")}
              <input name="artist" value={artistText} onFocus={() => setArtistText("")} onChange={(e) => setArtistText(e.target.value)} />
            </label>
          )}
        </div>
        <button type="submit" hidden /> {/* two text fields: Enter only submits if a submit button exists */}
      </Form>
      <hr />
      <div aria-live="polite">
        {searching && <div className="spinner" role="status" aria-label={t("Searching")} />}
        {!searching && error && <p role="alert">{error}</p>}
        {!searching && results?.length === 0 && <p>{t("No albums found for “{q}”.", { q })}</p>}
      </div>
      {!searching &&
        GROUPS.map(([kind, title]) => {
          const albums = results?.filter((a) => (a.kind ?? "studio") === kind) ?? [];
          return (
            albums.length > 0 && (
              <details open key={kind}>
                <summary><h2>{t(title)} ({albums.length})</h2></summary>
                <ul className="grid">
                  {albums.map((album) => (
                    <li key={`${album.mbid}/${album.song}`} className="card">
                      <Cover url={album.cover_url} album={album.name} artist={album.artist} />
                      <Link to={`/album?mbid=${album.mbid}`}>
                        {album.song || `${album.name}${year(album.release_date)}`}
                      </Link>
                      {album.song && <span>{`${album.name}${year(album.release_date)}`}</span>}
                      <span>{album.artist}</span>
                      <BookmarkButton album={album} bookmarkId={album.bookmark_id} />
                    </li>
                  ))}
                </ul>
              </details>
            )
          );
        })}
    </>
  );
}
