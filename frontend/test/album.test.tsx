import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { me, mockApi, renderApp } from "./utils";

const info = (overrides = {}) => ({
  json: {
    name: "The Wall", artist: "Pink Floyd", cover_url: "https://i/w.png", mbid: "11111111-2222-3333-4444-555555555555",
    tracks: [{ name: "In the Flesh?", duration: 199 }],
    bookmark_id: null,
    ...overrides,
  },
});
const URL_ = "/album?mbid=11111111-2222-3333-4444-555555555555";

describe("album page", () => {
  it("renders the details, with names as text, not HTML (AC3.1)", async () => {
    mockApi({
      "GET /api/me": me(),
      "GET /api/albums/11111111-2222-3333-4444-555555555555": info({
        tracks: [{ name: "In the Flesh? <script>alert(1)</script>", duration: 199 }],
      }),
    });
    const { container } = renderApp(URL_);
    expect(await screen.findByRole("heading", { name: "The Wall" })).toBeInTheDocument();
    expect(screen.getByText("Pink Floyd")).toBeInTheDocument();
    expect(screen.getByText(/In the Flesh\?/)).toHaveTextContent("3:19");
    expect(screen.getByText(/<script>alert\(1\)<\/script>/)).toBeInTheDocument();
    expect(container.querySelector("script")).toBeNull();
    expect(screen.getByRole("img", { name: "The Wall by Pink Floyd" })).toBeInTheDocument(); // placeholder
  });

  it("shows 'Bookmarked' when it already is (AC3.2)", async () => {
    mockApi({ "GET /api/me": me(), "GET /api/albums/11111111-2222-3333-4444-555555555555": info({ bookmark_id: 3 }) });
    renderApp(URL_);
    expect(await screen.findByRole("button", { name: "Remove bookmark" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Bookmark / })).not.toBeInTheDocument();
  });

  it("the Bookmark button works (AC4.1)", async () => {
    mockApi({ "GET /api/me": me(), "GET /api/albums/11111111-2222-3333-4444-555555555555": info(), "POST /api/bookmarks": { status: 201, json: { id: 9 } } });
    renderApp(URL_);
    await userEvent.click(await screen.findByRole("button", { name: /Bookmark/ }));
    expect(await screen.findByRole("button", { name: "Remove bookmark" })).toBeInTheDocument();
  });

  it("an album with no tracks says so (AC3.1)", async () => {
    mockApi({ "GET /api/me": me(), "GET /api/albums/11111111-2222-3333-4444-555555555555": info({ tracks: [] }) });
    renderApp(URL_);
    expect(await screen.findByText("No track list available for this album.")).toBeInTheDocument();
  });

  it("an unknown album shows a message", async () => {
    mockApi({ "GET /api/me": me(), "GET /api/albums/11111111-2222-3333-4444-555555555555": { status: 404, json: { code: "album_not_found", message: "Album not found." } } });
    renderApp(URL_);
    expect(await screen.findByRole("alert")).toHaveTextContent("Album not found.");
  });
});
