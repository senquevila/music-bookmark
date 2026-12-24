import { type CSSProperties, useState } from "react";
import { Form, Link, useLoaderData } from "react-router";

import { api, type DiaryEntry } from "../api";
import { BookmarkDetail, chipHue, HEART, logJson, Stars } from "../components/BookmarkDetail";
import { Cover } from "../components/Cover";
import { useT } from "../i18n";
import { langPref } from "../prefs";
import type { Route } from "./+types/diary";

const monthKey = (day: string) => day.slice(0, 7); // "2026-12"
const date = (day: string) => new Date(`${day}T00:00`);

export async function clientLoader() {
  return api<DiaryEntry[]>("/diary");
}

export async function clientAction({ request }: Route.ClientActionArgs) {
  const form = await request.formData();
  const id = form.get("id");
  if (form.has("logged_on")) {
    await api(`/diary/${id}`, { method: "PUT", json: logJson(form) });
    return { logged: true };
  }
  await api(`/diary/${id}`, { method: "DELETE" });
  return null;
}

function Row({ e, firstOfMonth }: { e: DiaryEntry; firstOfMonth: boolean }) {
  const t = useT();
  const [open, setOpen] = useState<"view" | "edit" | null>(null); // the thumbnail opens the entry read-only, the pencil edits it
  const b = e.bookmark;
  const name = b.song_name || b.album_name;
  const day = date(e.logged_on);
  return (
    <tr>
      <td>
        {firstOfMonth && (
          <span className="cal">
            <b>{day.toLocaleDateString(langPref.get() ?? undefined, { month: "short" })}</b>
            {day.getFullYear()}
          </span>
        )}
      </td>
      <td className="day">
        <time dateTime={e.logged_on}>{day.getDate()}</time>
      </td>
      <td>
        <div className="diary-item">
          <button type="button" className="cover-button" aria-label={t("View {name} entry", { name })} onClick={() => setOpen("view")}>
            <Cover url={b.cover_url} album={b.album_name} artist={b.artist_name} />
          </button>
          <div>
            <strong>{name}</strong>
            <span className="hint">{b.song_name ? `${b.artist_name} · ${b.album_name}` : b.artist_name}</span>
            {e.tags.length > 0 && (
              <ul className="tags">{e.tags.map((t) => <li key={t} className="chip" style={{ "--hue": chipHue(t) } as CSSProperties}>{t}</li>)}</ul>
            )}
          </div>
        </div>
      </td>
      <td className="hint">{b.release_date?.slice(0, 4)}</td>
      <td>
        <Stars value={e.vote} />
      </td>
      <td>
        <svg className={e.liked ? "liked" : "unliked"} viewBox="0 0 24 24" width="18" height="18" role="img" aria-label={e.liked ? t("Liked") : t("Not liked")}><path d={HEART} /></svg>
      </td>
      <td>{e.review && <span className="has-review" role="img" title={e.review} aria-label={t("Review: {review}", { review: e.review })}>≡</span>}</td>
      <td className="diary-actions">
        <button type="button" aria-label={t("Edit {name} entry", { name })} title={t("Edit")} onClick={() => setOpen("edit")}>
          <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M3 17.3V21h3.7L17.8 9.9l-3.7-3.7zM20.7 7a1 1 0 0 0 0-1.4l-2.3-2.3a1 1 0 0 0-1.4 0l-1.8 1.8 3.7 3.7z" /></svg>
        </button>
        <Form method="post">
          <input type="hidden" name="id" value={e.id} />
          <button type="submit" aria-label={t("Remove {name} from the diary", { name })} title={t("Remove")}>
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </Form>
        {open && <BookmarkDetail b={b} entry={e} readOnly={open === "view"} onClose={() => setOpen(null)} />}
      </td>
    </tr>
  );
}

export default function Diary() {
  const t = useT();
  const entries = useLoaderData<typeof clientLoader>();
  if (entries.length === 0) {
    return (
      <>
        <h1>{t("Diary")}</h1>
        <p>
          {t("Nothing logged yet. Open a ")}<Link to="/bookmarks">{t("bookmark")}</Link>{t(" and press Log.")}
        </p>
      </>
    );
  }
  return (
    <>
      <h1>{t("Diary")}</h1>
      <div className="diary-wrap">
        <table className="diary">
          <thead>
            <tr>
              <th>{t("Month")}</th><th>{t("Day")}</th><th>{t("Album / Song")}</th><th>{t("Released")}</th><th>{t("Rating")}</th><th>{t("Like")}</th><th>{t("Review")}</th><th>{t("Edit")}</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((e, i) => ( // entries arrive newest first
              <Row key={e.id} e={e} firstOfMonth={i === 0 || monthKey(entries[i - 1].logged_on) !== monthKey(e.logged_on)} />
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
