import { useState } from "react";
import { Form, useLoaderData } from "react-router";

import { api, type Bookmark, type List } from "../api";
import { year } from "../components/BookmarkDetail";
import { Cover } from "../components/Cover";
import { Modal } from "../components/Modal";
import { useT } from "../i18n";
import type { Route } from "./+types/lists";

const PAGE_SIZE = 10;

export const label = (b: Pick<Bookmark, "song_name" | "album_name" | "release_date">) =>
  b.song_name || `${b.album_name}${year(b.release_date)}`;

/** Read-only cards for a list's albums and songs; also used by the shared-list page. */
export function Items({ items }: { items: Omit<Bookmark, "id" | "vote" | "pinned" | "created_at">[] }) {
  return (
    <ul className="grid">
      {items.map((b) => (
        <li key={`${b.artist_name}|${b.album_name}|${b.song_name}`} className="card">
          <Cover url={b.cover_url} album={b.album_name} artist={b.artist_name} />
          <strong>{label(b)}</strong>
          {b.song_name && <span>{`${b.album_name}${year(b.release_date)}`}</span>}
          <span>{b.artist_name}</span>
        </li>
      ))}
    </ul>
  );
}

function ListBox({ list, bookmarks }: { list: List; bookmarks: Bookmark[] }) {
  const t = useT();
  const [editing, setEditing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const q = query.trim().toLowerCase();
  const matches = bookmarks.filter(
    (b) => !q || [b.album_name, b.song_name, b.artist_name].some((s) => s?.toLowerCase().includes(q)),
  );
  const pages = Math.max(1, Math.ceil(matches.length / PAGE_SIZE));
  const shown = new Set(matches.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).map((b) => b.id));
  const link = `${window.location.origin}/lists/${list.token}`;
  const inList = new Set(list.items.map((b) => b.id));
  return (
    <details open>
      <summary><h2>{list.name} ({list.items.length})</h2></summary>
      <div className="list-tools">
        <label>
          {t("Share link")}
          <input readOnly value={link} onFocus={(e) => e.target.select()} />
        </label>
        {/* ponytail: clipboard needs https or localhost; on plain LAN http the field above is still selectable */}
        <button type="button" onClick={() => navigator.clipboard?.writeText(link).then(() => setCopied(true))}>
          {copied ? t("Copied ✓") : t("Copy")}
        </button>
        <button type="button" onClick={() => setEditing(!editing)}>{editing ? t("Cancel") : t("Edit")}</button>
        <button type="button" onClick={() => setDeleting(true)} aria-label={t("Delete list {name}", { name: list.name })}>
          {t("Delete")}
        </button>
        {deleting && (
          <Modal title={t("Delete list {name}", { name: list.name })} onClose={() => setDeleting(false)}>
            <Form method="post">
              <input type="hidden" name="id" value={list.id} />
              <p>{t("Delete only the list and keep its albums and songs in your bookmarks, or delete everything?")}</p>
              <p className="hint">{t("Deleting everything also removes those bookmarks from your other lists and their diary entries.")}</p>
              <div className="list-tools">
                <button type="submit" name="intent" value="delete">{t("Delete only the list")}</button>
                <button type="submit" name="intent" value="delete-all" className="danger">{t("Delete everything")}</button>
                <button type="button" onClick={() => setDeleting(false)}>{t("Cancel")}</button>
              </div>
            </Form>
          </Modal>
        )}
      </div>
      {editing ? (
        <Form method="post" onSubmit={() => setEditing(false)}>
          <input type="hidden" name="id" value={list.id} />
          <label>
            {t("List name")} <input name="name" defaultValue={list.name} maxLength={100} required />
          </label>
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(0);
            }}
            aria-label={t("Filter bookmarks")}
            placeholder={t("Filter bookmarks")}
          />
          <fieldset className="picks">
            {/* hidden, not unmounted: checkboxes filtered out or on other pages must still submit */}
            {bookmarks.map((b) => (
              <label key={b.id} hidden={!shown.has(b.id)}>
                <input type="checkbox" name="bookmark_ids" value={b.id} defaultChecked={inList.has(b.id)} />
                {label(b)} <span className="hint">· {b.artist_name}</span>
              </label>
            ))}
          </fieldset>
          {pages > 1 && (
            <div className="list-tools">
              <button type="button" disabled={page === 0} onClick={() => setPage(page - 1)}>{t("Previous")}</button>
              <span>{t("Page {page} of {pages}", { page: page + 1, pages })}</span>
              <button type="button" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}>{t("Next")}</button>
            </div>
          )}
          <button type="submit" name="intent" value="save">{t("Save")}</button>
        </Form>
      ) : list.items.length ? (
        <Items items={list.items} />
      ) : (
        <p className="hint">{t("This list is empty.")}</p>
      )}
    </details>
  );
}

export async function clientLoader() {
  const [lists, bookmarks] = await Promise.all([api<List[]>("/lists"), api<Bookmark[]>("/bookmarks")]);
  return { lists, bookmarks };
}

export async function clientAction({ request }: Route.ClientActionArgs) {
  const form = await request.formData();
  const intent = form.get("intent");
  if (intent === "create") await api("/lists", { method: "POST", json: { name: form.get("name") } });
  else if (intent === "delete") await api(`/lists/${form.get("id")}`, { method: "DELETE" });
  else if (intent === "delete-all") await api(`/lists/${form.get("id")}?bookmarks=true`, { method: "DELETE" });
  else
    await api(`/lists/${form.get("id")}`, {
      method: "PUT",
      json: { name: form.get("name"), bookmark_ids: form.getAll("bookmark_ids").map(Number) },
    });
  return null;
}

export default function Lists() {
  const t = useT();
  const { lists, bookmarks } = useLoaderData<typeof clientLoader>();
  return (
    <>
      <h1>{t("My lists")}</h1>
      <Form method="post" className="list-tools" onSubmit={(e) => { const f = e.currentTarget; setTimeout(() => f.reset()); }}>
        <input name="name" maxLength={100} required aria-label={t("New list name")} placeholder={t("New list name")} />
        <button type="submit" name="intent" value="create">{t("Create list")}</button>
      </Form>
      {lists.length === 0 && <p>{t("No lists yet. Create one, then press Edit to pick its albums and songs.")}</p>}
      {lists.map((l) => (
        <ListBox key={l.id} list={l} bookmarks={bookmarks} />
      ))}
    </>
  );
}
