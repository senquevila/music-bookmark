import { useState } from "react";
import { Form, Link, useLoaderData } from "react-router";

import { api, type Bookmark } from "../api";
import { Cover } from "../components/Cover";
import type { Route } from "./+types/bookmarks";

const WORDS = ["Awful", "Poor", "Good", "Great", "Masterpiece"];
const stars = (n: number) => "★".repeat(n) + "☆".repeat(5 - n);

function Card({ b }: { b: Bookmark }) {
  const [hover, setHover] = useState(0); // star under the pointer, for the live preview
  const [rating, setRating] = useState(false); // clicking the card opens the rating controls
  const name = b.song_name || b.album_name;
  return (
    <li className="card" onClick={() => setRating(!rating)}>
      <Cover url={b.cover_url} album={b.album_name} artist={b.artist_name} />
      <strong>{b.song_name || `${b.album_name}${year(b.release_date)}`}</strong>
      {b.song_name && <span>{`${b.album_name}${year(b.release_date)}`}</span>}
      <span>{b.artist_name}</span>
      <button type="button" aria-expanded={rating} aria-label={`Rating: ${b.vote} of 5 stars`}>
        {stars(b.vote)}
      </button>
      <time dateTime={b.created_at}>{new Date(b.created_at).toLocaleDateString()}</time>
      <Form method="post" onClick={(e) => e.stopPropagation()}>
        <input type="hidden" name="id" value={b.id} />
        {rating && (
          <div className="rate" onMouseLeave={() => setHover(0)}>
            <div className="stars">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  name="vote"
                  value={b.vote === n ? 0 : n} // clicking the current rating clears it
                  aria-pressed={n <= b.vote}
                  aria-label={`Rate ${name} ${n} of 5`}
                  onMouseEnter={() => setHover(n)}
                  onFocus={() => setHover(n)}
                  onBlur={() => setHover(0)}
                >
                  {n <= (hover || b.vote) ? "★" : "☆"}
                </button>
              ))}
            </div>
            <span className="hint">{WORDS[(hover || b.vote) - 1] ?? "Rate this"}</span>
          </div>
        )}
        <button type="submit" aria-label={`Remove ${name}`}>
          Remove
        </button>
      </Form>
    </li>
  );
}

const year = (date: string | null) => (date ? ` (${date.slice(0, 4)})` : "");

// Never calls MusicBrainz (AC5.4).
export async function clientLoader() {
  return api<Bookmark[]>("/bookmarks");
}

export async function clientAction({ request }: Route.ClientActionArgs) {
  const form = await request.formData();
  const id = form.get("id");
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
