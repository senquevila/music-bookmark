import { Form, Link, useLoaderData } from "react-router";

import { api, type Bookmark } from "../api";
import { Cover } from "../components/Cover";
import type { Route } from "./+types/bookmarks";

const year = (date: string | null) => (date ? ` (${date.slice(0, 4)})` : "");

// Never calls MusicBrainz (AC5.4).
export async function clientLoader() {
  return api<Bookmark[]>("/bookmarks");
}

export async function clientAction({ request }: Route.ClientActionArgs) {
  const form = await request.formData();
  await api(`/bookmarks/${form.get("id")}`, { method: "DELETE" });
  return null;
}

export default function Bookmarks() {
  const bookmarks = useLoaderData<typeof clientLoader>();
  return (
    <>
      <h1>My bookmarks</h1>
      {bookmarks.length === 0 ? (
        <p>
          No bookmarks yet. <Link to="/">Search for an album</Link> to add one.
        </p>
      ) : (
        [
          ["Albums", bookmarks.filter((b) => !b.song_name)],
          ["Songs", bookmarks.filter((b) => b.song_name)],
        ].map(
          ([title, items]) =>
            items.length > 0 && (
              <section key={title as string}>
                <h2>{title as string}</h2>
                <ul className="grid">
                  {(items as Bookmark[]).map((b) => (
                    <li key={b.id} className="card">
                      <Cover url={b.cover_url} album={b.album_name} artist={b.artist_name} />
                      <strong>{b.song_name || `${b.album_name}${year(b.release_date)}`}</strong>
                      {b.song_name && <span>{`${b.album_name}${year(b.release_date)}`}</span>}
                      <span>{b.artist_name}</span>
                      <time dateTime={b.created_at}>{new Date(b.created_at).toLocaleDateString()}</time>
                      <Form method="post">
                        <input type="hidden" name="id" value={b.id} />
                        <button type="submit" aria-label={`Remove ${b.song_name || b.album_name}`}>
                          Remove
                        </button>
                      </Form>
                    </li>
                  ))}
                </ul>
              </section>
            ),
        )
      )}
    </>
  );
}
