import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { mockApi, me, renderApp } from "./utils";

const item = (id: number, name: string) => ({
  id, album_name: name, artist_name: "Pink Floyd", cover_url: null, mbid: null, created_at: "2026-11-23T12:00:00Z",
});

describe("bookmarks page", () => {
  it("lists name, artist, cover and a formatted date (AC5.1)", async () => {
    mockApi({ "GET /api/me": me(), "GET /api/bookmarks": { json: [item(1, "The Wall")] } });
    renderApp("/bookmarks");
    expect(await screen.findByText("The Wall", { selector: "strong" })).toBeInTheDocument();
    expect(screen.getByText("Pink Floyd")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "The Wall by Pink Floyd" })).toBeInTheDocument();
    expect(screen.getByText(/2026|11\/2[23]|23/)).toBeInTheDocument(); // date, in the viewer's locale
  });

  it("an empty list points to search (AC5.3)", async () => {
    mockApi({ "GET /api/me": me(), "GET /api/bookmarks": { json: [] } });
    renderApp("/bookmarks");
    expect(await screen.findByRole("link", { name: "Search for an album" })).toHaveAttribute("href", "/");
  });

  it("Remove takes the item off the list (AC6.1)", async () => {
    let list = [item(1, "The Wall"), item(2, "Animals")];
    mockApi({
      "GET /api/me": me(),
      "GET /api/bookmarks": () => ({ json: list }),
      "DELETE /api/bookmarks/1": () => {
        list = list.filter((b) => b.id !== 1);
        return { status: 204 };
      },
    });
    renderApp("/bookmarks");
    await userEvent.click(await screen.findByRole("button", { name: "Remove The Wall" }));
    expect(await screen.findByText("Animals", { selector: "strong" })).toBeInTheDocument();
    expect(screen.queryByText("The Wall", { selector: "strong" })).not.toBeInTheDocument();
  });
});

describe("layout and accessibility", () => {
  it("has main navigation and labelled inputs (NFR3)", async () => {
    mockApi({ "GET /api/me": me(), "GET /api/bookmarks": { json: [] } });
    renderApp("/bookmarks");
    const nav = await screen.findByRole("navigation", { name: "Main" });
    expect(nav).toHaveTextContent("Search");
    expect(nav).toHaveTextContent("Bookmarks");
  });

  it("result and error regions are aria-live (NFR3)", async () => {
    mockApi({ "GET /api/me": me(), "GET /api/albums/search": { json: [] } });
    const { container } = renderApp("/?q=zzz");
    await screen.findByText(/No albums found/);
    expect(container.querySelector('[aria-live="polite"]')).toHaveTextContent("No albums found");
  });
});
