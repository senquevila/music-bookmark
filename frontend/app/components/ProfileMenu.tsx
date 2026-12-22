import { useEffect, useRef, useState } from "react";
import { Form } from "react-router";

import { useT } from "../i18n";
import { AccountDialog } from "./AccountDialog";
import { SettingsDialog } from "./SettingsDialog";

/** The profile button in the top bar: opens a small menu with Account, Settings and Log out. */
export function ProfileMenu({ username }: { username: string }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [dialog, setDialog] = useState<"account" | "settings" | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  return (
    <div className="profile" ref={box}>
      <button type="button" className="profile-button" aria-haspopup="menu" aria-expanded={open} aria-label={t("Profile")} onClick={() => setOpen(!open)}>
        <span className="avatar" aria-hidden="true">{username.charAt(0).toUpperCase()}</span>
        <span className="profile-name">{username}</span>
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
      </button>
      {open && (
        <div className="profile-menu" role="menu">
          {(["account", "settings"] as const).map((name) => (
            <button key={name} type="button" role="menuitem" onClick={() => (setOpen(false), setDialog(name))}>
              {t(name === "account" ? "Account" : "Settings")}
            </button>
          ))}
          <Form method="post" action="/logout">
            <button type="submit" role="menuitem">
              {t("Log out")}
            </button>
          </Form>
        </div>
      )}
      {dialog === "account" && <AccountDialog username={username} onClose={() => setDialog(null)} />}
      {dialog === "settings" && <SettingsDialog onClose={() => setDialog(null)} />}
    </div>
  );
}
