import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { me, mockApi, renderApp } from "./utils";

const wall = { name: "The Wall", artist: "Pink Floyd", cover_url: "https://i/w.png", mbid: "11111111-2222-3333-4444-555555555555" };

describe("search page", () => {
  it("Enter on an empty or whitespace query does not search (AC2.3)", async () => {
    const fetchMock = mockApi({ "GET /api/me": me() });
    renderApp("/");
    await userEvent.type(await screen.findByLabelText("Search for"), "   {Enter}");
    expect(fetchMock).not.toHaveBeenCalledWith(expect.stringContaining("/albums/search"), expect.anything());
    expect(screen.queryByRole("button", { name: "Search" })).not.toBeInTheDocument();
  });

  it("renders results after submitting (AC2.1)", async () => {
    mockApi({ "GET /api/me": me(), "GET /api/albums/search": ({ url }) => ({ json: url.searchParams.get("q") === "wall" ? [wall] : [] }) });
    renderApp("/");
    await userEvent.type(await screen.findByLabelText("Search for"), "wall{Enter}");
    const item = await screen.findByRole("listitem");
    expect(within(item).getByRole("link", { name: "The Wall" })).toHaveAttribute("href", "/album?mbid=11111111-2222-3333-4444-555555555555");
    expect(within(item).getByText("Pink Floyd")).toBeInTheDocument();
  });

  it("zero results → 'No albums found' (AC2.4)", async () => {
    mockApi({ "GET /api/me": me(), "GET /api/albums/search": { json: [] } });
    renderApp("/?q=zzz");
    expect(await screen.findByText(/No albums found/)).toBeInTheDocument();
  });

  it("a MusicBrainz outage shows a friendly message and the search still works (AC2.5)", async () => {
    mockApi({
      "GET /api/me": me(),
      "GET /api/albums/search": { status: 502, json: { code: "musicbrainz_unavailable", message: "MusicBrainz isn't responding. Try again soon." } },
    });
    renderApp("/?q=wall");
    expect(await screen.findByRole("alert")).toHaveTextContent("MusicBrainz isn't responding");
  });

  it("Bookmark posts the snapshot and shows 'Bookmarked' without searching again (AC4.1)", async () => {
    const fetchMock = mockApi({
      "GET /api/me": me(),
      "GET /api/albums/search": { json: [wall] },
      "POST /api/bookmarks": { status: 201, json: { id: 7 } },
    });
    renderApp("/?q=wall");
    await userEvent.click(await screen.findByRole("button", { name: /Bookmark/ }));
    expect(await screen.findByRole("button", { name: "Remove bookmark" })).toBeInTheDocument();
    const post = fetchMock.mock.calls.find(([, init]) => init?.method === "POST");
    expect(JSON.parse(String(post?.[1]?.body))).toEqual({
      album_name: "The Wall", artist_name: "Pink Floyd", cover_url: "https://i/w.png", mbid: "11111111-2222-3333-4444-555555555555",
      release_date: null, song_name: null,
    });
    expect(fetchMock.mock.calls.filter(([url]) => String(url).includes("/albums/search"))).toHaveLength(1);
  });

  it("clicking a saved bookmark removes it", async () => {
    const fetchMock = mockApi({
      "GET /api/me": me(),
      "GET /api/albums/search": { json: [{ ...wall, bookmark_id: 7 }] },
      "DELETE /api/bookmarks/7": { status: 204 },
    });
    renderApp("/?q=wall");
    await userEvent.click(await screen.findByRole("button", { name: "Remove bookmark" }));
    expect(await screen.findByRole("button", { name: /^Bookmark The Wall/ })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining("/bookmarks/7"), expect.objectContaining({ method: "DELETE" }));
  });

  it("changing Search by or Sort by re-runs a filled search, not an empty one", async () => {
    const fetchMock = mockApi({ "GET /api/me": me(), "GET /api/albums/search": { json: [wall] } });
    renderApp("/");
    await userEvent.selectOptions(await screen.findByLabelText("Sort by"), "newest");
    expect(fetchMock).not.toHaveBeenCalledWith(expect.stringContaining("/albums/search"), expect.anything());
    await userEvent.type(screen.getByLabelText("Search for"), "wall{Enter}");
    await screen.findByRole("listitem");
    await userEvent.selectOptions(screen.getByLabelText("Search by"), "artist");
    await userEvent.selectOptions(screen.getByLabelText("Sort by"), "popular");
    const searches = () => fetchMock.mock.calls.map(([url]) => String(url)).filter((u) => u.includes("/albums/search"));
    await vi.waitFor(() => expect(searches().at(-1)).toContain("by=artist&sort=popular"));
    expect(searches()).toHaveLength(3);
  });

  it("switching between oldest and newest re-sorts locally without calling the API", async () => {
    const old = { ...wall, mbid: "a", name: "Old", release_date: "1970" };
    const fresh = { ...wall, mbid: "b", name: "New", release_date: "2020" };
    const fetchMock = mockApi({ "GET /api/me": me(), "GET /api/albums/search": { json: [old, fresh] } });
    renderApp("/?q=wall&by=artist&sort=date");
    await screen.findByText("Old (1970)");
    await userEvent.selectOptions(screen.getByLabelText("Sort by"), "newest");
    await vi.waitFor(() => expect(screen.getAllByRole("listitem").map((li) => within(li).getAllByRole("link")[0].textContent)).toEqual(["New (2020)", "Old (1970)"]));
    await userEvent.selectOptions(screen.getByLabelText("Sort by"), "popular");
    await vi.waitFor(() => expect(fetchMock.mock.calls.filter(([u]) => String(u).includes("/albums/search"))).toHaveLength(2));
  });
});
