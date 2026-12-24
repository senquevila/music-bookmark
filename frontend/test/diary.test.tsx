import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { me, mockApi, renderApp } from "./utils";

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
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument()); // Log closes the popup
    expect(posted).toMatchObject({ review: "classic", tags: ["vinyl", "road trip"], liked: true, logged_on: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) });
  });

  it("the diary lists entries in a table with a month badge", async () => {
    mockApi({
      "GET /api/me": me(),
      "GET /api/diary": { json: [{ id: 1, logged_on: "2026-11-23", review: "classic", tags: ["vinyl"], liked: true, vote: 4, bookmark: wall }] },
    });
    renderApp("/diary");
    expect(await screen.findByText("The Wall", { selector: "strong" })).toBeInTheDocument();
    expect(screen.getByLabelText("Review: classic")).toBeInTheDocument();
    expect(screen.getByText("vinyl")).toBeInTheDocument();
    expect(screen.getByLabelText("Liked")).toBeInTheDocument();
    expect(screen.getByText("2026", { selector: ".cal" , exact: false })).toBeInTheDocument();
    expect(screen.getByLabelText("4 of 5 stars")).toBeInTheDocument();
  });

  it("the cover opens the entry read-only", async () => {
    mockApi({
      "GET /api/me": me(),
      "GET /api/diary": { json: [{ id: 1, logged_on: "2026-11-23", review: "classic", tags: [], liked: true, vote: 4, bookmark: wall }] },
    });
    renderApp("/diary");
    await userEvent.click(await screen.findByRole("button", { name: "View The Wall entry" }));
    expect(screen.getByLabelText("Review")).toHaveValue("classic");
    expect(screen.getByLabelText("Review")).toBeDisabled();
    expect(screen.getByLabelText("Like")).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Save" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Rate The Wall/ })).not.toBeInTheDocument();
  });

  it("edit opens the popup with the entry's values and saves them", async () => {
    let put: unknown;
    const entry = { id: 7, logged_on: "2026-11-23", review: "classic", tags: ["vinyl"], liked: true, vote: 4, bookmark: wall };
    mockApi({
      "GET /api/me": me(),
      "GET /api/diary": { json: [entry] },
      "PUT /api/diary/7": ({ body }: { body: unknown }) => {
        put = body;
        return { json: entry };
      },
    });
    renderApp("/diary");
    await userEvent.click(await screen.findByRole("button", { name: "Edit The Wall entry" }));
    expect(screen.getByLabelText("Review")).toHaveValue("classic");
    expect(screen.getByLabelText("Date listened")).toHaveValue("2026-11-23");
    expect(screen.getByLabelText("Like")).toBeChecked();
    expect(screen.getByRole("button", { name: "Rate The Wall 4 of 5" })).toHaveAttribute("aria-pressed", "true");
    await userEvent.clear(screen.getByLabelText("Review"));
    await userEvent.type(screen.getByLabelText("Review"), "even better");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(put).toMatchObject({ review: "even better", logged_on: "2026-11-23", tags: ["vinyl"], liked: true, vote: 4 });
  });
});
