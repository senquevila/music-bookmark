import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { mockApi, me, renderApp } from "./utils";

const wall = { name: "The Wall", artist: "Pink Floyd", cover_url: "https://i/w.png", mbid: "11111111-2222-3333-4444-555555555555" };

describe("search page", () => {
  it("disables submit for an empty or whitespace query (AC2.3)", async () => {
    mockApi({ "GET /api/me": me() });
    renderApp("/");
    const button = await screen.findByRole("button", { name: "Search" });
    expect(button).toBeDisabled();
    await userEvent.type(screen.getByLabelText("Album name"), "   ");
    expect(button).toBeDisabled();
    await userEvent.type(screen.getByLabelText("Album name"), "wall");
    expect(button).toBeEnabled();
  });

  it("renders results after submitting (AC2.1)", async () => {
    mockApi({ "GET /api/me": me(), "GET /api/albums/search": ({ url }) => ({ json: url.searchParams.get("q") === "wall" ? [wall] : [] }) });
    renderApp("/");
    await userEvent.type(await screen.findByLabelText("Album name"), "wall");
    await userEvent.click(screen.getByRole("button", { name: "Search" }));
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
    expect(screen.getByRole("button", { name: "Search" })).toBeEnabled();
  });

  it("Bookmark posts the snapshot and shows 'Bookmarked' without searching again (AC4.1)", async () => {
    const fetchMock = mockApi({
      "GET /api/me": me(),
      "GET /api/albums/search": { json: [wall] },
      "POST /api/bookmarks": { status: 201, json: { id: 7 } },
    });
    renderApp("/?q=wall");
    await userEvent.click(await screen.findByRole("button", { name: /Bookmark/ }));
    expect(await screen.findByText("Bookmarked")).toBeInTheDocument();
    const post = fetchMock.mock.calls.find(([, init]) => init?.method === "POST");
    expect(JSON.parse(String(post?.[1]?.body))).toEqual({
      album_name: "The Wall", artist_name: "Pink Floyd", cover_url: "https://i/w.png", mbid: "11111111-2222-3333-4444-555555555555",
    });
    expect(fetchMock.mock.calls.filter(([url]) => String(url).includes("/albums/search"))).toHaveLength(1);
  });
});
