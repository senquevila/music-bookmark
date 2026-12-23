import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { mockApi, me, renderApp } from "./utils";

async function fillAndSubmit(button: string, username = "alice", password = "a long password!") {
  const user = userEvent.setup();
  await user.type(await screen.findByLabelText("Username"), username);
  await user.type(screen.getByLabelText("Password"), password);
  await user.click(screen.getByRole("button", { name: button }));
}

describe("login", () => {
  it("shows the server's generic error (AC8.2)", async () => {
    mockApi({ "POST /api/auth/login": { status: 401, json: { code: "invalid_credentials", message: "Wrong username or password." } } });
    renderApp("/login");
    await fillAndSubmit("Log in");
    expect(await screen.findByRole("alert")).toHaveTextContent("Wrong username or password.");
  });

  it("shows the throttle message (AC8.3)", async () => {
    mockApi({ "POST /api/auth/login": { status: 429, json: { code: "too_many_attempts", message: "Too many failed attempts. Try again later." } } });
    renderApp("/login");
    await fillAndSubmit("Log in");
    expect(await screen.findByRole("alert")).toHaveTextContent("Too many failed attempts");
  });

  it("success goes to the search page (AC8.1)", async () => {
    mockApi({ "POST /api/auth/login": { json: { username: "alice" } }, "GET /api/me": me() });
    renderApp("/login");
    await fillAndSubmit("Log in");
    expect(await screen.findByRole("heading", { name: "Search albums" })).toBeInTheDocument();
  });
});

describe("signup", () => {
  it.each([
    [409, "username_taken", "That username is already taken."],
    [422, "validation_error", "password: String should have at least 12 characters"],
  ])("shows the server error %s (AC7.2, AC7.3)", async (status, code, message) => {
    mockApi({ "POST /api/auth/signup": { status, json: { code, message } } });
    renderApp("/signup");
    await fillAndSubmit("Sign up", "alice", "short");
    expect(await screen.findByRole("alert")).toHaveTextContent(message);
  });

  it("success logs in and goes to search (AC7.4)", async () => {
    mockApi({ "POST /api/auth/signup": { status: 201, json: { username: "alice" } }, "GET /api/me": me() });
    renderApp("/signup");
    await fillAndSubmit("Sign up");
    expect(await screen.findByRole("heading", { name: "Search albums" })).toBeInTheDocument();
  });
});

describe("logout", () => {
  it("calls the API and returns to /login (AC8.4)", async () => {
    const fetchMock = mockApi({ "GET /api/me": me(), "GET /api/bookmarks": { json: [] }, "POST /api/auth/logout": { status: 204 } });
    renderApp("/bookmarks");
    await userEvent.click(await screen.findByRole("button", { name: "Profile" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Log out" }));
    expect(await screen.findByRole("heading", { name: "Log in" })).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([url, init]) => String(url) === "/api/auth/logout" && init?.method === "POST")).toBe(true);
  });
});

describe("invite link", () => {
  it("signup never copies a list by itself: the old ?list= is ignored", async () => {
    const fetchMock = mockApi({ "POST /api/auth/signup": { status: 201, json: { username: "bob" } }, "GET /api/me": me() });
    renderApp("/signup?list=tok123");
    await fillAndSubmit("Sign up", "bob");
    expect(await screen.findByRole("heading", { name: "Search albums" })).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([u]) => String(u).includes("/accept"))).toBe(false);
  });
});
