import { useEffect, useRef } from "react";
import { useFetcher } from "react-router";

import { useT } from "../i18n";
import type { clientAction } from "../routes/account";
import { Modal } from "./Modal";

/** Change username and password. Both post to the /account resource route. */
export function AccountDialog({ username, onClose }: { username: string; onClose: () => void }) {
  const t = useT();
  const rename = useFetcher<typeof clientAction>();
  const password = useFetcher<typeof clientAction>();
  const passwordForm = useRef<HTMLFormElement>(null);
  const passwordSaved = password.state === "idle" && password.data !== undefined && "done" in password.data;
  useEffect(() => {
    if (passwordSaved) passwordForm.current?.reset();
  }, [passwordSaved, password.data]);

  const feedback = (data: typeof rename.data, ok: string) =>
    data && (
      <p role={"error" in data ? "alert" : "status"} className={"error" in data ? undefined : "badge"}>
        {"error" in data ? data.error : ok}
      </p>
    );

  return (
    <Modal title={t("Account")} onClose={onClose}>
      <div className="panel-cols">
        <rename.Form method="post" action="/account" key={username}>
          <input type="hidden" name="intent" value="username" />
          <label>
            {t("Username")}
            <input name="username" defaultValue={username} autoComplete="username" required minLength={3} maxLength={32} pattern="[A-Za-z0-9_.\-]+" />
          </label>
          <button type="submit" disabled={rename.state !== "idle"}>
            {t("Change username")}
          </button>
          {feedback(rename.data, t("Saved ✓"))}
        </rename.Form>

        <password.Form method="post" action="/account" ref={passwordForm}>
          <input type="hidden" name="intent" value="password" />
          <label>
            {t("Current password")}
            <input name="current_password" type="password" autoComplete="current-password" required />
          </label>
          <label>
            {t("New password")}
            <input name="new_password" type="password" autoComplete="new-password" required minLength={12} />
          </label>
          <p className="hint">{t("At least 12 characters.")}</p>
          <button type="submit" disabled={password.state !== "idle"}>
            {t("Change password")}
          </button>
          {feedback(password.data, `${t("Password changed ✓")} ${t("Other devices were signed out.")}`)}
        </password.Form>
      </div>
    </Modal>
  );
}
