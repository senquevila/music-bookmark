import type { ShouldRevalidateFunctionArgs } from "react-router";
import { useLoaderData } from "react-router";

import { type AlbumInfo, ApiError, api } from "../api";
import { BookmarkButton } from "../components/BookmarkButton";
import { Cover } from "../components/Cover";
import { useT } from "../i18n";
import type { Route } from "./+types/album";

export async function clientLoader({ request }: Route.ClientLoaderArgs) {
  const mbid = new URL(request.url).searchParams.get("mbid") ?? "";
  try {
    const info = await api<AlbumInfo>(`/albums/${encodeURIComponent(mbid)}`);
    return { info, error: null };
  } catch (error) {
    if (error instanceof ApiError) return { info: null, error: error.message };
    throw error;
  }
}

export function shouldRevalidate({ formMethod, defaultShouldRevalidate }: ShouldRevalidateFunctionArgs) {
  const isMutation = formMethod !== undefined && formMethod.toUpperCase() !== "GET";
  return isMutation ? false : defaultShouldRevalidate;
}

const minutes = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

export default function AlbumPage() {
  const t = useT();
  const { info, error } = useLoaderData<typeof clientLoader>();
  if (!info) return <p role="alert">{error}</p>;
  return (
    <article>
      <h1>{info.name}</h1>
      <p>{info.artist}</p>
      <Cover url={info.cover_url} album={info.name} artist={info.artist} />
      <BookmarkButton album={info} bookmarkId={info.bookmark_id} />
      <h2>{t("Tracks")}</h2>
      {/* Names come from MusicBrainz, which anyone can edit: render as text, never as HTML. */}
      {info.tracks.length > 0 ? (
        <ol>
          {info.tracks.map((track, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: static list, tracks have no id and names can repeat
            <li key={i}>
              {track.name}
              {track.duration ? ` (${minutes(track.duration)})` : ""}
            </li>
          ))}
        </ol>
      ) : (
        <p>{t("No track list available for this album.")}</p>
      )}
    </article>
  );
}
