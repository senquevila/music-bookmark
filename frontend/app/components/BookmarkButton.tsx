import { useFetcher } from "react-router";

import type { Album } from "../api";

type Props = { album: Album; bookmarkId?: number | null };

/** Posts the album snapshot to the /bookmark resource route (AC4.1). */
export function BookmarkButton({ album, bookmarkId = null }: Props) {
  const fetcher = useFetcher<{ id?: number; error?: string }>();
  const saved = bookmarkId !== null || fetcher.data?.id !== undefined;
  if (saved) return <span className="badge">Bookmarked</span>;
  return (
    <fetcher.Form method="post" action="/bookmark">
      <input type="hidden" name="album_name" value={album.name} />
      <input type="hidden" name="artist_name" value={album.artist} />
      <input type="hidden" name="cover_url" value={album.cover_url ?? ""} />
      <input type="hidden" name="mbid" value={album.mbid ?? ""} />
      <button
        type="submit"
        aria-label={`Bookmark ${album.name} by ${album.artist}`}
        disabled={fetcher.state !== "idle"}
      >
        Bookmark
      </button>
      {fetcher.data?.error && <p role="alert">{fetcher.data.error}</p>}
    </fetcher.Form>
  );
}
