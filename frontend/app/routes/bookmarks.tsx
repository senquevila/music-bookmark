import { useState } from "react";
import { Form, Link, useLoaderData } from "react-router";

import { api, type Bookmark } from "../api";
import { BookmarkDetail, year } from "../components/BookmarkDetail";
import { Cover } from "../components/Cover";
import type { Route } from "./+types/bookmarks";

const stars = (n: number) => "★".repeat(n) + "☆".repeat(5 - n);

function Card({ b }: { b: Bookmark }) {
  const [open, setOpen] = useState(false); // clicking the card opens the detail popup
  const name = b.song_name || b.album_name;

  return (
    <li className="card" onClick={() => setOpen(true)}>
      <Cover url={b.cover_url} album={b.album_name} artist={b.artist_name} />
      <strong>{b.song_name || `${b.album_name}${year(b.release_date)}`}</strong>
      {b.song_name && <span>{`${b.album_name}${year(b.release_date)}`}</span>}
      <span>{b.artist_name}</span>
      <button type="button" aria-label={`Rating: ${b.vote} of 5 stars`}>
        {stars(b.vote)}
      </button>
      <time dateTime={b.created_at}>{new Date(b.created_at).toLocaleDateString()}</time>
      <Form method="post" onClick={(e) => e.stopPropagation()}>
        <input type="hidden" name="id" value={b.id} />
        <button type="submit" aria-label={`Remove ${name}`}>
          Remove
        </button>
      </Form>
      {open && <BookmarkDetail b={b} onClose={() => setOpen(false)} />}
    </li>
  );
}

// Never calls MusicBrainz (AC5.4).
export async function clientLoader() {
  return api<Bookmark[]>("/bookmarks");
}

export async function clientAction({ request }: Route.ClientActionArgs) {
  const form = await request.formData();
  const id = form.get("id");
  if (form.has("logged_on")) {
    await api(`/bookmarks/${id}/log`, { method: "POST", json: {
      logged_on: form.get("logged_on"),
      review: form.get("review") || null,
      liked: form.has("liked"),
      tags: String(form.get("tags") ?? "").split(",").map((t) => t.trim()).filter(Boolean),
    } });
    return { logged: true };
  }
  if (form.has("vote")) await api(`/bookmarks/${id}/vote`, { method: "PUT", json: { vote: Number(form.get("vote")) } });
  else await api(`/bookmarks/${id}`, { method: "DELETE" });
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
              <details open key={title as string}>
                <summary><h2>{title as string} ({(items as Bookmark[]).length})</h2></summary>
                <ul className="grid">
                  {(items as Bookmark[]).map((b) => (
                    <Card key={b.id} b={b} />
                  ))}
                </ul>
              </details>
            ),
        )
      )}
    </>
  );
}
