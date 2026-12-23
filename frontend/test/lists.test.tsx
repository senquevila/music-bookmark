import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { me, mockApi, notAuthenticated, renderApp } from "./utils";

const wall = { id: 1, album_name: "The Wall", artist_name: "Pink Floyd", song_name: null, release_date: "1979", cover_url: null, mbid: null, vote: 0, created_at: "2026-11-23T12:00:00Z" };
const animals = { ...wall, id: 2, album_name: "Animals", release_date: "1977" };

describe("lists page", () => {
  it("creates a list, shows its share link and picks its bookmarks", async () => {
    let lists: { id: number; name: string; token: string; items: (typeof wall)[] }[] = [];
    const posted: unknown[] = [];
    mockApi({
      "GET /api/me": me(),
      "GET /api/bookmarks": { json: [wall, animals] },
      "GET /api/lists": () => ({ json: lists }),
      "POST /api/lists": ({ body }) => {
        lists = [{ id: 7, name: body.name, token: "tok", items: [] }];
        return { status: 201, json: lists[0] };
      },
      "PUT /api/lists/7": ({ body }) => {
        posted.push(body);
        lists = [{ ...lists[0], items: [animals] }];
        return { json: lists[0] };
      },
    });
    renderApp("/lists");
    await userEvent.type(await screen.findByRole("textbox", { name: "New list name" }), "Floyd");
    await userEvent.click(screen.getByRole("button", { name: "Create list" }));
    expect(await screen.findByRole("heading", { name: "Floyd (0)" })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Share link" })).toHaveValue(`${window.location.origin}/lists/tok`);
    await userEvent.click(screen.getByRole("button", { name: "Edit" }));
    await userEvent.type(screen.getByRole("searchbox", { name: "Filter bookmarks" }), "anim");
    expect(screen.queryByRole("checkbox", { name: /The Wall/ })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("checkbox", { name: /Animals/ }));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByRole("heading", { name: "Floyd (1)" })).toBeInTheDocument();
    expect(posted).toEqual([{ name: "Floyd", bookmark_ids: [2] }]);
  });
});

describe("list editing pages", () => {
  it("shows 10 bookmarks per page and keeps picks from every page", async () => {
    const many = Array.from({ length: 12 }, (_, i) => ({ ...wall, id: i + 1, album_name: `Album ${i + 1}` }));
    const posted: unknown[] = [];
    mockApi({
      "GET /api/me": me(),
      "GET /api/bookmarks": { json: many },
      "GET /api/lists": { json: [{ id: 7, name: "Floyd", token: "tok", items: [] }] },
      "PUT /api/lists/7": ({ body }) => {
        posted.push(body);
        return { json: {} };
      },
    });
    renderApp("/lists");
    await userEvent.click(await screen.findByRole("button", { name: "Edit" }));
    expect(screen.getAllByRole("checkbox")).toHaveLength(10);
    await userEvent.click(screen.getByRole("checkbox", { name: /Album 1 / }));
    await userEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText("Page 2 of 2")).toBeInTheDocument();
    expect(screen.getAllByRole("checkbox")).toHaveLength(2);
    await userEvent.click(screen.getByRole("checkbox", { name: /Album 12/ }));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByRole("button", { name: "Edit" });
    expect(posted).toEqual([{ name: "Floyd", bookmark_ids: [1, 12] }]);
  });
});

describe("shared list link", () => {
  it("shows the list and Accept copies it, then opens my lists", async () => {
    let accepted = false;
    mockApi({
      "GET /api/me": me(),
      "GET /api/lists/shared/tok": { json: { name: "Floyd", owner: "bob", mine: false, items: [wall] } },
      "POST /api/lists/shared/tok/accept": () => {
        accepted = true;
        return { status: 201, json: {} };
      },
      "GET /api/lists": () => ({ json: accepted ? [{ id: 9, name: "Floyd", token: "new", items: [wall] }] : [] }),
      "GET /api/bookmarks": { json: [wall] },
    });
    renderApp("/lists/tok");
    expect(await screen.findByRole("heading", { name: "Floyd" })).toBeInTheDocument();
    expect(screen.getByText("Shared by bob")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Accept" }));
    expect(await screen.findByRole("heading", { name: "My lists" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Floyd (1)" })).toBeInTheDocument();
  });

  it("a dead link says the list wasn't found", async () => {
    mockApi({ "GET /api/me": me(), "GET /api/lists/shared/zzz": { status: 404, json: { code: "list_not_found", message: "List not found." } } });
    renderApp("/lists/zzz");
    expect(await screen.findByRole("alert")).toHaveTextContent("List not found.");
  });

  it("logged out → login, then back to the link", async () => {
    window.history.replaceState(null, "", "/lists/tok");
    mockApi({ "GET /api/me": notAuthenticated, "GET /api/lists/shared/tok": notAuthenticated });
    renderApp("/lists/tok");
    expect(await screen.findByRole("heading", { name: "Log in" })).toBeInTheDocument();
    window.history.replaceState(null, "", "/");
  });
});

describe("share link without an account", () => {
  it("login → sign up keeps the link and returns to it", async () => {
    mockApi({
      "POST /api/auth/signup": { status: 201, json: { username: "bob" } },
      "GET /api/me": me(),
      "GET /api/lists/shared/tok": { json: { name: "Floyd", owner: "alice", mine: false, items: [] } },
    });
    renderApp(`/login?next=${encodeURIComponent("/lists/tok")}`);
    await userEvent.click(await screen.findByRole("link", { name: "Create an account" }));
    await userEvent.type(await screen.findByLabelText("Username"), "bob");
    await userEvent.type(screen.getByLabelText("Password"), "correct horse battery");
    await userEvent.click(screen.getByRole("button", { name: "Sign up" }));
    expect(await screen.findByRole("button", { name: "Accept" })).toBeInTheDocument();
  });
});

describe("delete a list", () => {
  it.each([
    ["Delete only the list", "/api/lists/7"],
    ["Delete everything", "/api/lists/7?bookmarks=true"],
  ])("%s", async (choice, url) => {
    let lists = [{ id: 7, name: "Floyd", token: "tok", items: [wall] }];
    const fetchMock = mockApi({
      "GET /api/me": me(),
      "GET /api/bookmarks": { json: [wall] },
      "GET /api/lists": () => ({ json: lists }),
      "DELETE /api/lists/7": () => {
        lists = [];
        return { status: 204 };
      },
    });
    renderApp("/lists");
    await userEvent.click(await screen.findByRole("button", { name: "Delete list Floyd" }));
    expect(screen.getByRole("dialog", { name: "Delete list Floyd" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: choice }));
    expect(await screen.findByText(/No lists yet/)).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([u, init]) => String(u) === url && init?.method === "DELETE")).toBe(true);
  });
});
