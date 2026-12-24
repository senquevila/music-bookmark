import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";

import { langPref, themePref } from "../app/prefs";
import { me, mockApi, renderApp } from "./utils";

afterEach(() => {
  langPref.set("en");
  themePref.set("light");
  localStorage.clear();
});

async function openFromMenu(item: string) {
  await userEvent.click(await screen.findByRole("button", { name: "Profile" }));
  await userEvent.click(screen.getByRole("menuitem", { name: item }));
  return screen.findByRole("dialog");
}

describe("settings", () => {
  it("invite links carry the chosen list's token", async () => {
    mockApi({ "GET /api/me": me(), "GET /api/bookmarks": { json: [] }, "GET /api/lists": { json: [{ id: 1, name: "Jazz", token: "tok1", items: [] }] } });
    renderApp("/bookmarks");
    await openFromMenu("Settings");
    const whatsapp = screen.getByRole("link", { name: "Send by WhatsApp" });
    expect(whatsapp.getAttribute("href")).toContain(encodeURIComponent("/signup"));
    await userEvent.selectOptions(await screen.findByRole("combobox", { name: "Include a list" }), "tok1");
    expect(whatsapp.getAttribute("href")).toContain(encodeURIComponent("/lists/tok1"));
    expect(screen.getByRole("link", { name: "Send by email" }).getAttribute("href")).toMatch(/^mailto:.*%2Flists%2Ftok1/);
  });

  it("the profile button opens a menu with Settings and Log out", async () => {
    mockApi({ "GET /api/me": me(), "GET /api/bookmarks": { json: [] } });
    renderApp("/bookmarks");
    await userEvent.click(await screen.findByRole("button", { name: "Profile" }));
    expect(screen.getByRole("menuitem", { name: "Account" })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "Settings" })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "Log out" })).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("Settings opens a popup; the theme sets data-theme and is remembered", async () => {
    mockApi({ "GET /api/me": me(), "GET /api/bookmarks": { json: [] } });
    renderApp("/bookmarks");
    await openFromMenu("Settings");
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Theme" }), "dark");
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(localStorage.getItem("theme")).toBe("dark");
  });

  it("language switches the whole interface to Spanish", async () => {
    mockApi({ "GET /api/me": me(), "GET /api/bookmarks": { json: [] } });
    renderApp("/bookmarks");
    await openFromMenu("Settings");
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Language" }), "es");
    expect(await screen.findByRole("dialog", { name: "Ajustes" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Marcadores" })).toBeInTheDocument();
    expect(document.documentElement.lang).toBe("es");
  });

  it("the Account popup changes the username and the password", async () => {
    const sent: unknown[] = [];
    mockApi({
      "GET /api/me": me(),
      "GET /api/bookmarks": { json: [] },
      "PUT /api/me": ({ body }: { body: unknown }) => {
        sent.push(body);
        return { json: body };
      },
      "PUT /api/me/password": ({ body }: { body: unknown }) => {
        sent.push(body);
        return { status: 204 };
      },
    });
    renderApp("/bookmarks");
    await openFromMenu("Account");
    const name = screen.getByLabelText("Username");
    await userEvent.clear(name);
    await userEvent.type(name, "alicia");
    await userEvent.click(screen.getByRole("button", { name: "Change username" }));
    expect(await screen.findByText("Saved ✓")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Current password"), "old password here");
    await userEvent.type(screen.getByLabelText("New password"), "a brand new password");
    await userEvent.click(screen.getByRole("button", { name: "Change password" }));
    expect(await screen.findByText(/Password changed/)).toBeInTheDocument();
    expect(sent).toEqual([{ username: "alicia" }, { current_password: "old password here", new_password: "a brand new password" }]);
  });

  it("shows the server's message when the current password is wrong", async () => {
    mockApi({ "GET /api/me": me(), "GET /api/bookmarks": { json: [] }, "PUT /api/me/password": { status: 403, json: { code: "wrong_password", message: "The current password is wrong." } } });
    renderApp("/bookmarks");
    await openFromMenu("Account");
    await userEvent.type(screen.getByLabelText("Current password"), "nope nope nope");
    await userEvent.type(screen.getByLabelText("New password"), "a brand new password");
    await userEvent.click(screen.getByRole("button", { name: "Change password" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("The current password is wrong.");
  });
});
