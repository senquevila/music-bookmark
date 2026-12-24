import { useState } from "react";
import { Form, Link, useLoaderData } from "react-router";

import { api, type Bookmark } from "../api";
import { BookmarkDetail, logJson, Stars, year } from "../components/BookmarkDetail";
import { Cover } from "../components/Cover";
import { useT } from "../i18n";
import type { Route } from "./+types/bookmarks";


function Card({ b }: { b: Bookmark }) {
  const t = useT();
  const [open, setOpen] = useState(false); // the title button opens the detail popup; CSS stretches it over the card
  const name = b.song_name || b.album_name;

  return (
    <li className="card card-open">
      <Cover url={b.cover_url} album={b.album_name} artist={b.artist_name} />
      <button type="button" onClick={() => setOpen(true)}>
        <strong>{b.song_name || `${b.album_name}${year(b.release_date)}`}</strong>
      </button>
      {b.song_name && <span>{`${b.album_name}${year(b.release_date)}`}</span>}
      <span>{b.artist_name}</span>
      <Stars value={b.vote} />
      <time dateTime={b.created_at}>{new Date(b.created_at).toLocaleDateString()}</time>
      <Form method="post">
        <input type="hidden" name="id" value={b.id} />
        <button type="submit" name="pin" value={b.pinned ? "" : "1"} aria-pressed={b.pinned} className="icon-btn"
          aria-label={t(b.pinned ? "Unpin {name}" : "Pin {name}", { name })} title={t(b.pinned ? "Unpin" : "Pin")}>
          <svg viewBox="0 0 24 24" fill={b.pinned ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2"
            strokeLinejoin="round" aria-hidden="true">
            <path d="M9 3h6l-1 6 4 4H6l4-4zM12 13v8" />
          </svg>
        </button>
        <button type="submit" className="icon-btn" aria-label={t("Remove {name}", { name })} title={t("Remove")}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"
            strokeLinejoin="round" aria-hidden="true">
            <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
          </svg>
        </button>
      </Form>
      {open && <BookmarkDetail b={b} onClose={() => setOpen(false)} />}
    </li>
  );
}

// Never calls MusicBrainz (AC5.4).
export async function clientLoader() {
  return api<Bookmark[]>("/bookmarks?unlogged=true");
}

export async function clientAction({ request }: Route.ClientActionArgs) {
  const form = await request.formData();
  const id = form.get("id");
  if (form.has("logged_on")) {
    await api(`/bookmarks/${id}/log`, { method: "POST", json: logJson(form) });
    return { logged: true };
  }
  if (form.has("pin")) {
    await api(`/bookmarks/${id}/pin`, { method: "PUT", json: { pinned: form.get("pin") === "1" } });
    return null;
  }
  await api(`/bookmarks/${id}`, { method: "DELETE" });
  return null;
}

export default function Bookmarks() {
  const t = useT();
  const all = useLoaderData<typeof clientLoader>();
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const bookmarks = all.filter(
    (b) => !q || [b.album_name, b.song_name, b.artist_name].some((s) => s?.toLowerCase().includes(q)),
  );
  return (
    <>
      <h1>{t("My bookmarks")}</h1>
      {all.length > 0 && (
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label={t("Search by title or artist")}
          placeholder={t("Search by title or artist")}
        />
      )}
      {all.length === 0 ? (
        <p>
          {t("No bookmarks yet. ")}<Link to="/">{t("Search for an album")}</Link>{t(" to add one.")}
        </p>
      ) : (
        [
          ["Listening now", bookmarks.filter((b) => b.pinned)],
          ["Albums", bookmarks.filter((b) => !b.pinned && !b.song_name)],
          ["Songs", bookmarks.filter((b) => !b.pinned && b.song_name)],
        ].map(
          ([title, items]) =>
            items.length > 0 && (
              <details open key={title as string}>
                <summary><h2>{t(title as string)} ({(items as Bookmark[]).length})</h2></summary>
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
