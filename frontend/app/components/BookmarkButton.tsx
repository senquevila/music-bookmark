import { useFetcher } from "react-router";

import type { Album } from "../api";
import { useT } from "../i18n";

type Props = { album: Album; bookmarkId?: number | null };

const icon = (filled: boolean) => (
  <svg viewBox="0 0 24 24" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2"
    strokeLinejoin="round" aria-hidden="true">
    <path d="M6 3h12v18l-6-4-6 4z" />
  </svg>
);

/** Posts the album snapshot to the /bookmark resource route (AC4.1); clicking again removes it. */
export function BookmarkButton({ album, bookmarkId = null }: Props) {
  const t = useT();
  const fetcher = useFetcher<{ id?: number | null; error?: string }>();
  // The last successful toggle wins over the prop, which is stale until the page reloads.
  const id = fetcher.data && "id" in fetcher.data ? (fetcher.data.id ?? null) : bookmarkId;
  if (id !== null)
    return (
      <fetcher.Form method="post" action="/bookmark">
        <input type="hidden" name="id" value={id} />
        <button type="submit" aria-label={t("Remove bookmark")} title={t("Remove bookmark")}
          disabled={fetcher.state !== "idle"} className="icon-btn">
          {icon(true)}
        </button>
        {fetcher.data?.error && <p role="alert">{fetcher.data.error}</p>}
      </fetcher.Form>
    );
  return (
    <fetcher.Form method="post" action="/bookmark">
      <input type="hidden" name="album_name" value={album.name} />
      <input type="hidden" name="artist_name" value={album.artist} />
      <input type="hidden" name="song_name" value={album.song ?? ""} />
      <input type="hidden" name="release_date" value={album.release_date ?? ""} />
      <input type="hidden" name="cover_url" value={album.cover_url ?? ""} />
      <input type="hidden" name="mbid" value={album.mbid ?? ""} />
      <button
        type="submit"
        aria-label={t("Bookmark {name} by {artist}", { name: album.song || album.name, artist: album.artist })}
        disabled={fetcher.state !== "idle"}
        title={t("Bookmark")}
        className="icon-btn"
      >
        {icon(false)}
      </button>
      {fetcher.data?.error && <p role="alert">{fetcher.data.error}</p>}
    </fetcher.Form>
  );
}
