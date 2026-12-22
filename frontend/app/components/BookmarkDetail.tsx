import { useEffect, useState } from "react";
import { Form } from "react-router";

import type { Bookmark } from "../api";
import { Cover } from "./Cover";

const WORDS = ["Awful", "Poor", "Good", "Great", "Masterpiece"];

const KNOCKOUT = { fill: "none", stroke: "var(--card)", strokeWidth: 1.8, strokeLinecap: "round" } as const; // drawn in the card colour
const PROVIDERS = [
  ["Deezer", "https://www.deezer.com/search/", <><rect x="2.5" y="16" width="3" height="4" /><rect x="6.5" y="13" width="3" height="7" /><rect x="10.5" y="10" width="3" height="10" /><rect x="14.5" y="7" width="3" height="13" /><rect x="18.5" y="4" width="3" height="16" /></>],
  ["Spotify", "https://open.spotify.com/search/", <><circle cx="12" cy="12" r="10" /><path {...KNOCKOUT} d="M6.5 9.5Q12 8 17.5 10.5M7.5 13Q12 11.7 16.5 13.8M8.5 16.3Q12 15.4 15.5 17" /></>],
  ["Apple Music", "https://music.apple.com/search?term=", <><path d="M9 18V6l10-2v12" fill="none" stroke="currentColor" strokeWidth="2" /><circle cx="7" cy="18" r="2.6" /><circle cx="17" cy="16" r="2.6" /></>],
  ["YouTube", "https://www.youtube.com/results?search_query=", <><rect x="2" y="5" width="20" height="14" rx="4" /><path d="M10 9v6l5-3z" fill="var(--card)" /></>],
] as const;

export const year = (date: string | null) => (date ? ` (${date.slice(0, 4)})` : "");

/** Popup with a bookmark's detail: rating and "search on" links. Escape, the backdrop and × close it. */
export function BookmarkDetail({ b, onClose }: { b: Bookmark; onClose: () => void }) {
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
      <h2>{name}</h2>
      {b.song_name && <span>{`${b.album_name}${year(b.release_date)}`}</span>}
      <span>{b.artist_name}</span>
      <Form method="post">
        <input type="hidden" name="id" value={b.id} />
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
      </Form>
      <div className="providers">
        {PROVIDERS.map(([label, url, icon]) => (
          <a key={label} href={url + query} target="_blank" rel="noopener noreferrer" aria-label={label} title={label}>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">{icon}</svg>
          </a>
        ))}
      </div>
      <button type="button" className="modal-close" autoFocus aria-label="Close" title="Close" onClick={() => onClose()}>
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19" /></svg>
      </button>
    </div>
  </div>
  );
}
