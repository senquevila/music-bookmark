import { Form, Link, useLoaderData } from "react-router";

import { api, type Bookmark } from "../api";
import { Cover } from "../components/Cover";
import type { Route } from "./+types/bookmarks";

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
        <ul className="grid">
          {bookmarks.map((b) => (
            <li key={b.id} className="card">
              <Cover url={b.cover_url} album={b.album_name} artist={b.artist_name} />
              <strong>{b.album_name}</strong>
              <span>{b.artist_name}</span>
              <time dateTime={b.created_at}>{new Date(b.created_at).toLocaleDateString()}</time>
              <Form method="post">
                <input type="hidden" name="id" value={b.id} />
                <button type="submit" aria-label={`Remove ${b.album_name}`}>
                  Remove
                </button>
              </Form>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
