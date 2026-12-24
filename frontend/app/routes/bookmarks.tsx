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
        <button type="submit" aria-label={t("Remove {name}", { name })}>
          {t("Remove")}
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
  await api(`/bookmarks/${id}`, { method: "DELETE" });
  return null;
}

export default function Bookmarks() {
  const t = useT();
  const bookmarks = useLoaderData<typeof clientLoader>();
  return (
    <>
      <h1>{t("My bookmarks")}</h1>
      {bookmarks.length === 0 ? (
        <p>
          {t("No bookmarks yet. ")}<Link to="/">{t("Search for an album")}</Link>{t(" to add one.")}
        </p>
      ) : (
        [
          ["Albums", bookmarks.filter((b) => !b.song_name)],
          ["Songs", bookmarks.filter((b) => b.song_name)],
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
