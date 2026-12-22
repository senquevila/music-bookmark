import type { CSSProperties } from "react";
import { Form, Link, useLoaderData } from "react-router";

import { api, type DiaryEntry } from "../api";
import { chipHue } from "../components/BookmarkDetail";
import { Cover } from "../components/Cover";
import type { Route } from "./+types/diary";

const stars = (n: number) => "★".repeat(n) + "☆".repeat(5 - n);
const month = (day: string) => new Date(`${day}T00:00`).toLocaleDateString(undefined, { month: "long", year: "numeric" });

export async function clientLoader() {
  return api<DiaryEntry[]>("/diary");
}

export async function clientAction({ request }: Route.ClientActionArgs) {
  const form = await request.formData();
  await api(`/diary/${form.get("id")}`, { method: "DELETE" });
  return null;
}

export default function Diary() {
  const entries = useLoaderData<typeof clientLoader>();
  if (entries.length === 0) {
    return (
      <>
        <h1>Diary</h1>
        <p>
          Nothing logged yet. Open a <Link to="/bookmarks">bookmark</Link> and press Log.
        </p>
      </>
    );
  }
  const months = [...new Set(entries.map((e) => month(e.logged_on)))]; // entries arrive newest first
  return (
    <>
      <h1>Diary</h1>
      {months.map((m) => (
        <section key={m}>
          <h2>{m}</h2>
          <ul className="diary">
            {entries
              .filter((e) => month(e.logged_on) === m)
              .map((e) => {
                const name = e.bookmark.song_name || e.bookmark.album_name;
                return (
                  <li key={e.id}>
                    <time dateTime={e.logged_on}>{e.logged_on.slice(8)}</time>
                    <Cover url={e.bookmark.cover_url} album={e.bookmark.album_name} artist={e.bookmark.artist_name} />
                    <div>
                      <strong>{name}</strong>{e.liked && <span className="liked" aria-label="Liked"> ♥</span>} <span className="hint">{e.bookmark.artist_name}</span>
                      <div aria-label={`${e.vote} of 5 stars`}>{stars(e.vote)}</div>
                      {e.review && <p>{e.review}</p>}
                      {e.tags.length > 0 && (
                        <ul className="tags">{e.tags.map((t) => <li key={t} className="chip" style={{ "--hue": chipHue(t) } as CSSProperties}>{t}</li>)}</ul>
                      )}
                    </div>
                    <Form method="post">
                      <input type="hidden" name="id" value={e.id} />
                      <button type="submit" aria-label={`Remove ${name} from the diary`}>
                        Remove
                      </button>
                    </Form>
                  </li>
                );
              })}
          </ul>
        </section>
      ))}
    </>
  );
}
