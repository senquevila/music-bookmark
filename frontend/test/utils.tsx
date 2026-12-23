import { render } from "@testing-library/react";
import { createRoutesStub } from "react-router";
import { vi } from "vitest";

import * as album from "../app/routes/album";
import * as app from "../app/routes/app";
import * as bookmark from "../app/routes/bookmark";
import * as logout from "../app/routes/logout";
import * as bookmarks from "../app/routes/bookmarks";
import * as diary from "../app/routes/diary";
import * as lists from "../app/routes/lists";
import * as shared from "../app/routes/shared";
import * as account from "../app/routes/account";
import * as login from "../app/routes/login";
import * as search from "../app/routes/search";
import * as signup from "../app/routes/signup";

type Reply = { status?: number; json?: unknown };
type Request = { url: URL; body: any };
type Handler = Reply | ((request: Request) => Reply);

/** Fakes our backend. Keys look like "GET /api/me"; query strings are ignored when matching. */
export function mockApi(handlers: Record<string, Handler>) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), "http://localhost");
    const method = init?.method ?? "GET";
    const handler = handlers[`${method} ${url.pathname}`];
    if (!handler) throw new Error(`Unmocked request: ${method} ${url.pathname}`);
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    const { status = 200, json } = typeof handler === "function" ? handler({ url, body }) : handler;
    return new Response(status === 204 ? null : JSON.stringify(json ?? {}), {
      status,
      headers: { "Content-Type": "application/json" },
    });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

export const me = () => ({ json: { username: "alice" } });
export const notAuthenticated = { status: 401, json: { code: "not_authenticated", message: "Please log in." } };

type RouteModule = { default: any; clientLoader?: any; clientAction?: any; shouldRevalidate?: any; ErrorBoundary?: any };
const asRoute = (path: string, mod: RouteModule, children?: object[]): any => ({
  path,
  Component: mod.default,
  loader: mod.clientLoader,
  action: mod.clientAction,
  shouldRevalidate: mod.shouldRevalidate,
  ErrorBoundary: mod.ErrorBoundary,
  children,
});

/** The same route tree as app/routes.ts, built from the real route modules. */
export function renderApp(entry: string) {
  const Stub = createRoutesStub([
    asRoute("/login", login),
    asRoute("/signup", signup),
    asRoute("/bookmark", { default: () => null, clientAction: bookmark.clientAction }),
    asRoute("/account", { default: () => null, clientAction: account.clientAction }),
    asRoute("/logout", { default: () => null, clientAction: logout.clientAction }),
    asRoute("/", app, [
      { index: true, ...asRoute("", search), path: undefined },
      asRoute("album", album),
      asRoute("bookmarks", bookmarks),
      asRoute("diary", diary),
      asRoute("lists", lists),
      asRoute("lists/:token", shared),
    ]),
  ]);
  return render(<Stub initialEntries={[entry]} />);
}
