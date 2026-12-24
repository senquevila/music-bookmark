import { isRouteErrorResponse, Links, Meta, Outlet, Scripts, ScrollRestoration } from "react-router";

import { ScrollTop } from "./components/ScrollTop";
import { useT } from "./i18n";
import "./app.css";

// Caches album covers in the browser (public/sw.js). Not during the build, which runs in Node.
if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
  navigator.serviceWorker.register("/sw.js").catch(() => {}); // http on a LAN address: no SW, covers still load
}

export function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
        <link rel="manifest" href="/manifest.webmanifest" />
        <meta name="theme-color" content="#17171a" />
        <title>Music Bookmark</title>
        <Meta />
        <Links />
      </head>
      <body>
        {children}
        <ScrollTop />
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

export default function Root() {
  return <Outlet />;
}

export function HydrateFallback() {
  const t = useT();
  return <p className="page" role="status">{t("Loading…")}</p>;
}

export function ErrorBoundary({ error }: { error: unknown }) {
  const t = useT();
  const message = isRouteErrorResponse(error) ? `${error.status} ${error.statusText}` : t("Something went wrong.");
  return (
    <main className="page">
      <h1>{t("Oops")}</h1>
      <p role="alert">{message}</p>
      <a href="/">{t("Back to start")}</a>
    </main>
  );
}
