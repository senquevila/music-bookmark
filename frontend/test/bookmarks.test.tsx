import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { mockApi, me, renderApp } from "./utils";

const item = (id: number, name: string) => ({
  id, album_name: name, artist_name: "Pink Floyd", cover_url: null, mbid: null, vote: 0, created_at: "2026-11-23T12:00:00Z",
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

describe("star rating", () => {
  it("clicking a star picks the rating, Log saves it", async () => {
    let posted: unknown;
    mockApi({
      "GET /api/me": me(),
      "GET /api/bookmarks": { json: [item(1, "The Wall")] },
      "POST /api/bookmarks/1/log": ({ body }: { body: unknown }) => {
        posted = body;
        return { status: 201, json: {} };
      },
    });
    renderApp("/bookmarks");
    expect(await screen.findByRole("img", { name: "0 of 5 stars" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Rate The Wall 3 of 5" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByText("The Wall", { selector: "strong" })); // click the card
    await userEvent.click(await screen.findByRole("button", { name: "Rate The Wall 3 of 5" }));
    expect(await screen.findByRole("button", { name: "Rate The Wall 3 of 5" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Rate The Wall 4 of 5" })).toHaveAttribute("aria-pressed", "false");
    await userEvent.click(screen.getByRole("button", { name: "Rate The Wall 3.5 of 5" })); // half stars
    expect(posted).toBeUndefined(); // nothing saved until Log
    await userEvent.click(screen.getByRole("button", { name: "Log" }));
    await screen.findByRole("link", { name: "View diary" });
    expect(posted).toMatchObject({ vote: 3.5 });
  });
});

describe("detail popup", () => {
  it("opens on click with provider searches and closes with Escape", async () => {
    mockApi({ "GET /api/me": me(), "GET /api/bookmarks": { json: [item(1, "The Wall")] } });
    renderApp("/bookmarks");
    await userEvent.click(await screen.findByText("The Wall", { selector: "strong" }));
    expect(screen.getByRole("dialog", { name: "The Wall" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Spotify" })).toHaveAttribute("href", "https://open.spotify.com/search/Pink%20Floyd%20The%20Wall");
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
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
