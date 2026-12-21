import { useState } from "react";

type Props = { url: string | null; album: string; artist: string };

/** Album cover with a placeholder for a missing or broken image (AC2.2, AC5.4). */
export function Cover({ url, album, artist }: Props) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const label = `${album} by ${artist}`;
  if (!url || failedUrl === url) {
    return (
      <div className="cover cover-placeholder" role="img" aria-label={label}>
        ♪
      </div>
    );
  }
  return <img className="cover" src={url} alt={label} loading="lazy" onError={() => setFailedUrl(url)} />;
}
