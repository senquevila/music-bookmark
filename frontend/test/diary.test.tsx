import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { mockApi, me, renderApp } from "./utils";

const wall = { id: 1, album_name: "The Wall", artist_name: "Pink Floyd", song_name: null, release_date: null, cover_url: null, mbid: null, vote: 4, created_at: "2026-11-23T12:00:00Z" };

describe("log and diary", () => {
  it("logging from the popup posts the day and review, then offers the diary", async () => {
    let posted: unknown;
    mockApi({
      "GET /api/me": me(),
      "GET /api/bookmarks": { json: [wall] },
      "POST /api/bookmarks/1/log": ({ body }: { body: unknown }) => {
        posted = body;
        return { status: 201, json: {} };
      },
    });
    renderApp("/bookmarks");
    await userEvent.click(await screen.findByText("The Wall", { selector: "strong" }));
    await userEvent.type(screen.getByLabelText("Review"), "classic");
    await userEvent.type(screen.getByLabelText("Tags"), "vinyl, , road trip");
    await userEvent.click(screen.getByLabelText("Like"));
    await userEvent.click(screen.getByRole("button", { name: "Log" }));
    expect(await screen.findByRole("link", { name: "View diary" })).toHaveAttribute("href", "/diary");
    expect(posted).toMatchObject({ review: "classic", tags: ["vinyl", "road trip"], liked: true, logged_on: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) });
  });

  it("the diary lists entries grouped by month", async () => {
    mockApi({
      "GET /api/me": me(),
      "GET /api/diary": { json: [{ id: 1, logged_on: "2026-11-23", review: "classic", tags: ["vinyl"], liked: true, vote: 4, bookmark: wall }] },
    });
    renderApp("/diary");
    expect(await screen.findByText("The Wall", { selector: "strong" })).toBeInTheDocument();
    expect(screen.getByText("classic")).toBeInTheDocument();
    expect(screen.getByText("vinyl")).toBeInTheDocument();
    expect(screen.getByLabelText("Liked")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent(/2026/);
  });
});
