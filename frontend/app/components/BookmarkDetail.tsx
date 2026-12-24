import { type CSSProperties, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useFetcher } from "react-router";

import type { Bookmark, DiaryEntry } from "../api";
import { useT } from "../i18n";
import { Cover } from "./Cover";

const today = () => new Date().toLocaleDateString("sv"); // "2026-12-21": local day, ISO shape
const WORDS = ["Awful", "Poor", "Good", "Great", "Masterpiece"]; // translated where shown

const KNOCKOUT = { fill: "none", stroke: "var(--card)", strokeWidth: 1.8, strokeLinecap: "round" } as const; // drawn in the card colour
const PROVIDERS = [
  ["Deezer", "https://www.deezer.com/search/", <><rect x="2.5" y="16" width="3" height="4" /><rect x="6.5" y="13" width="3" height="7" /><rect x="10.5" y="10" width="3" height="10" /><rect x="14.5" y="7" width="3" height="13" /><rect x="18.5" y="4" width="3" height="16" /></>],
  ["Spotify", "https://open.spotify.com/search/", <><circle cx="12" cy="12" r="10" /><path {...KNOCKOUT} d="M6.5 9.5Q12 8 17.5 10.5M7.5 13Q12 11.7 16.5 13.8M8.5 16.3Q12 15.4 15.5 17" /></>],
  ["Apple Music", "https://music.apple.com/search?term=", <><path d="M9 18V6l10-2v12" fill="none" stroke="currentColor" strokeWidth="2" /><circle cx="7" cy="18" r="2.6" /><circle cx="17" cy="16" r="2.6" /></>],
  ["YouTube", "https://www.youtube.com/results?search_query=", <><rect x="2" y="5" width="20" height="14" rx="4" /><path d="M10 9v6l5-3z" fill="var(--card)" /></>],
] as const;

const CHIP_HUES = [10, 35, 60, 140, 200, 260, 320]; // Notion-ish pastel palette
export const chipHue = (tag: string) => CHIP_HUES[[...tag].reduce((h, c) => h + c.charCodeAt(0), 0) % CHIP_HUES.length];

/** Notion-style tag box: Enter or comma makes a chip, Backspace on empty removes the last. Posts as one comma list. */
function TagInput({ name, initial = [] }: { name: string; initial?: string[] }) {
  const t = useT();
  const [tags, setTags] = useState(initial);
  const [text, setText] = useState("");
  const add = () => {
    const t = text.trim().toLowerCase();
    if (t && !tags.includes(t)) setTags([...tags, t]);
    setText("");
  };
  return (
    <div className="tag-input">
      <input type="hidden" name={name} value={[...tags, text].join(",")} />
      {tags.map((tag) => (
        <span key={tag} className="chip" style={{ "--hue": chipHue(tag) } as CSSProperties}>
          {tag}
          <button type="button" aria-label={t("Remove tag {tag}", { tag })} onClick={() => setTags(tags.filter((x) => x !== tag))}>×</button>
        </span>
      ))}
      <input
        value={text}
        maxLength={30}
        placeholder={tags.length ? "" : t("eg. vinyl")}
        aria-label={t("Tags")}
        onChange={(e) => setText(e.target.value.replace(",", ""))}
        onBlur={add}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === ",") { e.preventDefault(); add(); }
          else if (e.key === "Backspace" && !text) setTags(tags.slice(0, -1));
        }}
      />
    </div>
  );
}

export const HEART = "M12 21s-7.5-4.6-9.5-9.3C1 8 3.4 4.5 7 4.5c2.1 0 3.7 1.2 5 3 1.3-1.8 2.9-3 5-3 3.6 0 6 3.5 4.5 7.2C19.5 16.4 12 21 12 21z";

/** JSON body for creating or editing a diary entry from the popup's log form. */
export const logJson = (form: FormData) => ({
  logged_on: form.get("logged_on"),
  review: form.get("review") || null,
  vote: Number(form.get("vote")),
  liked: form.has("liked"),
  tags: String(form.get("tags") ?? "").split(",").map((t) => t.trim()).filter(Boolean),
});

/** Five stars, the first `value` gold: a gold row clipped over a grey one. */
export function Stars({ value }: { value: number }) {
  const t = useT();
  return (
    <span className="star-row" role="img" aria-label={t("{n} of 5 stars", { n: value })}>
      ★★★★★<span style={{ width: `${value * 20}%` }}>★★★★★</span>
    </span>
  );
}

export const year = (date: string | null) => (date ? ` (${date.slice(0, 4)})` : "");

/** Popup with a bookmark's detail and its log form; given an `entry` it edits that diary entry instead, or just shows it with `readOnly`. Escape, the backdrop and × close it. */
export function BookmarkDetail({ b, entry, readOnly = false, onClose }: { b: Bookmark; entry?: DiaryEntry; readOnly?: boolean; onClose: () => void }) {
  const t = useT();
  const log = useFetcher<{ logged: boolean } | null>();
  const [hover, setHover] = useState(0); // star under the pointer, for the live preview
  const [vote, setVote] = useState(entry?.vote ?? b.vote); // saved with the log, which also updates the bookmark
  const close = useRef<HTMLButtonElement>(null);
  const name = b.song_name || b.album_name;
  const query = encodeURIComponent(`${b.artist_name} ${name}`);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  useEffect(() => close.current?.focus(), []); // move focus into the dialog on open

  const saved = log.state === "idle" && log.data?.logged;
  useEffect(() => {
    if (saved) onClose(); // done once saved; the page reloads behind it
  }, [saved, onClose]);

  return createPortal( // at the page root, so the card or table row it opens from can't restyle it
  // biome-ignore lint/a11y/noStaticElementInteractions: backdrop click is a mouse shortcut; keyboard closes with Escape or ×
  // biome-ignore lint/a11y/useKeyWithClickEvents: same, Escape is handled on document
  <div className="modal" onClick={(e) => { e.stopPropagation(); if (e.target === e.currentTarget) onClose(); }}>
    <div className="modal-body" role="dialog" aria-modal="true" aria-label={name}>
      <Cover url={b.cover_url} album={b.album_name} artist={b.artist_name} />
      <div className="modal-main">
        <h2>{name} <small>{b.release_date?.slice(0, 4)}</small></h2>
        <span className="hint">{b.song_name ? `${b.artist_name} · ${b.album_name}` : b.artist_name}</span>
        <log.Form method="post" action={entry ? "/diary" : "/bookmarks"} id="log" className="log">
          <input type="hidden" name="id" value={entry?.id ?? b.id} />
          <fieldset disabled={readOnly}>
          <label>
            {t("Listened on")} <input type="date" name="logged_on" defaultValue={entry?.logged_on ?? today()} max={today()} required aria-label={t("Date listened")} />
          </label>
          <textarea name="review" defaultValue={entry?.review ?? ""} maxLength={1000} placeholder={t("Add a review…")} aria-label={t("Review")} />
          <div className="tags">
            {t("Tags")} <span className="hint">{t("Enter to add")}</span>
            <TagInput name="tags" initial={entry?.tags} />
          </div>
          </fieldset>
        </log.Form>
        <div className="modal-row">
          <div className="providers">
            {PROVIDERS.map(([label, url, icon]) => (
              <a key={label} href={url + query} target="_blank" rel="noopener noreferrer" title={label}>
                <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" role="img" aria-label={label}>{icon}</svg>
              </a>
            ))}
          </div>
          <div className="rate">
            <input type="hidden" name="vote" value={vote} form="log" />
              <span className="hint">{t(WORDS[(hover || vote) - 1] ?? "Rate this")}</span>
              <div className="stars">
                <Stars value={hover || vote} />
                {!readOnly && <div className="star-buttons">
                {[1, 2, 3, 4, 5].map((n) => ( // one invisible button over each star
                  <button
                    key={n}
                    type="button"
                    onClick={() => setVote(vote === n ? 0 : n)} // clicking the current rating clears it
                    aria-pressed={n <= vote}
                    aria-label={t("Rate {name} {n} of 5", { name, n })}
                    onMouseEnter={() => setHover(n)}
                    onMouseLeave={() => setHover(0)}
                    onFocus={() => setHover(n)}
                    onBlur={() => setHover(0)}
                  />
                ))}
                </div>}
              </div>
            </div>
          <label className="like">
            <span className="hint">{t("Like")}</span>
            <input type="checkbox" name="liked" form="log" defaultChecked={entry?.liked} disabled={readOnly} aria-label={t("Like")} />
            <svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><path d={HEART} /></svg>
          </label>
        </div>
      </div>
      {!readOnly && <footer className="modal-footer">
        <button type="submit" form="log" disabled={log.state !== "idle"}>
          {entry ? t("Save") : t("Log")}
        </button>
      </footer>}
      <button type="button" ref={close} className="modal-close" aria-label={t("Close")} title={t("Close")} onClick={() => onClose()}>
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19" /></svg>
      </button>
    </div>
  </div>,
  document.body,
  );
}
