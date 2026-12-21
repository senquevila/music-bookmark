import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { mockApi, me, notAuthenticated, renderApp } from "./utils";

describe("route guards", () => {
  it("logged out → sent to the login page (AC8.5)", async () => {
    mockApi({ "GET /api/me": notAuthenticated });
    renderApp("/");
    expect(await screen.findByRole("heading", { name: "Log in" })).toBeInTheDocument();
  });

  it("logged out → bookmarks also sends you to login", async () => {
    mockApi({ "GET /api/me": notAuthenticated, "GET /api/bookmarks": notAuthenticated });
    renderApp("/bookmarks");
    expect(await screen.findByRole("heading", { name: "Log in" })).toBeInTheDocument();
  });

  it("logged in → search is available with no key step", async () => {
    mockApi({ "GET /api/me": me() });
    renderApp("/");
    expect(await screen.findByRole("heading", { name: "Search albums" })).toBeInTheDocument();
  });

  it("an expired session during a search sends you to login", async () => {
    mockApi({ "GET /api/me": me(), "GET /api/albums/search": notAuthenticated });
    renderApp("/?q=wall");
    expect(await screen.findByRole("heading", { name: "Log in" })).toBeInTheDocument();
  });
});
