import { type CSSProperties, useEffect, useState } from "react";
import { Form, Link, useFetcher } from "react-router";

import type { Bookmark } from "../api";
import { Cover } from "./Cover";

const today = () => new Date().toLocaleDateString("sv"); // "2026-12-21": local day, ISO shape
const WORDS = ["Awful", "Poor", "Good", "Great", "Masterpiece"];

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
function TagInput({ name }: { name: string }) {
  const [tags, setTags] = useState<string[]>([]);
  const [text, setText] = useState("");
  const add = () => {
    const t = text.trim().toLowerCase();
    if (t && !tags.includes(t)) setTags([...tags, t]);
    setText("");
  };
  return (
    <div className="tag-input">
      <input type="hidden" name={name} value={[...tags, text].join(",")} />
      {tags.map((t) => (
        <span key={t} className="chip" style={{ "--hue": chipHue(t) } as CSSProperties}>
          {t}
          <button type="button" aria-label={`Remove tag ${t}`} onClick={() => setTags(tags.filter((x) => x !== t))}>×</button>
        </span>
      ))}
      <input
        value={text}
        maxLength={30}
        placeholder={tags.length ? "" : "eg. vinyl"}
        aria-label="Tags"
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

export const year = (date: string | null) => (date ? ` (${date.slice(0, 4)})` : "");

/** Popup with a bookmark's detail: rating and "search on" links. Escape, the backdrop and × close it. */
export function BookmarkDetail({ b, onClose }: { b: Bookmark; onClose: () => void }) {
  const log = useFetcher<{ logged: boolean } | null>();
  const [hover, setHover] = useState(0); // star under the pointer, for the live preview
  const name = b.song_name || b.album_name;
  const query = encodeURIComponent(`${b.artist_name} ${name}`);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
  <div className="modal" onClick={(e) => { e.stopPropagation(); onClose(); }}>
    <div className="modal-body" role="dialog" aria-modal="true" aria-label={name} onClick={(e) => e.stopPropagation()}>
      <Cover url={b.cover_url} album={b.album_name} artist={b.artist_name} />
      <div className="modal-main">
        <h2>{name} <small>{b.release_date?.slice(0, 4)}</small></h2>
        <span className="hint">{b.song_name ? `${b.artist_name} · ${b.album_name}` : b.artist_name}</span>
        <log.Form method="post" action="/bookmarks" id="log" className="log">
          <input type="hidden" name="id" value={b.id} />
          <label>
            Listened on <input type="date" name="logged_on" defaultValue={today()} max={today()} required aria-label="Date listened" />
          </label>
          <textarea name="review" maxLength={1000} placeholder="Add a review…" aria-label="Review" />
          <label>
            Tags <span className="hint">Enter to add</span>
            <TagInput name="tags" />
          </label>
        </log.Form>
        <div className="modal-row">
          <div className="providers">
            {PROVIDERS.map(([label, url, icon]) => (
              <a key={label} href={url + query} target="_blank" rel="noopener noreferrer" aria-label={label} title={label}>
                <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">{icon}</svg>
              </a>
            ))}
          </div>
          <Form method="post">
            <input type="hidden" name="id" value={b.id} />
            <div className="rate" onMouseLeave={() => setHover(0)}>
              <span className="hint">{WORDS[(hover || b.vote) - 1] ?? "Rate this"}</span>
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
            </div>
          </Form>
          <label className="like">
            <span className="hint">Like</span>
            <input type="checkbox" name="liked" form="log" aria-label="Like" />
            <svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><path d="M12 21s-7.5-4.6-9.5-9.3C1 8 3.4 4.5 7 4.5c2.1 0 3.7 1.2 5 3 1.3-1.8 2.9-3 5-3 3.6 0 6 3.5 4.5 7.2C19.5 16.4 12 21 12 21z" /></svg>
          </label>
        </div>
      </div>
      <footer className="modal-footer">
        {log.data?.logged && log.state === "idle" && (
          <span role="status">
            Logged ✓ <Link to="/diary">View diary</Link>
          </span>
        )}
        <button type="submit" form="log" disabled={log.state !== "idle"}>
          Log
        </button>
      </footer>
      <button type="button" className="modal-close" autoFocus aria-label="Close" title="Close" onClick={() => onClose()}>
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19" /></svg>
      </button>
    </div>
  </div>
  );
}
