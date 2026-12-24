import { api, type Bookmark, formError, lastSearch } from "../api";
import type { Route } from "./+types/bookmark";

// Resource route: BookmarkButton posts here from the search and album pages.
export async function clientAction({ request }: Route.ClientActionArgs) {
  const form = await request.formData();
  try {
    const id = form.get("id");
    if (id) {
      await api(`/bookmarks/${id}`, { method: "DELETE" });
      lastSearch.key = undefined;
      return { id: null };
    }
    const saved = await api<Bookmark>("/bookmarks", {
      method: "POST",
      json: {
        album_name: form.get("album_name"),
        artist_name: form.get("artist_name"),
        song_name: form.get("song_name") || null,
        release_date: form.get("release_date") || null,
        cover_url: form.get("cover_url") || null,
        mbid: form.get("mbid") || null,
      },
    });
    lastSearch.key = undefined;
    return { id: saved.id };
  } catch (error) {
    return formError(error);
  }
}
