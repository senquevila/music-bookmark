import { useEffect, useState } from "react";

import { ApiError, api } from "../api";
import { useT } from "../i18n";
import { LANGUAGES, langPref, THEMES, themePref, useTheme } from "../prefs";
import { Modal } from "./Modal";

const LANGUAGE_NAMES = { en: "English", es: "Español" } as const; // each in its own language

/** Download my bookmarks + diary as JSON, or replace them from such a file. */
function Backup() {
  const t = useT();
  const [message, setMessage] = useState<{
    error: boolean;
    text: string;
  } | null>(null);
  const restore = async (file: File | undefined) => {
    if (
      !file ||
      !window.confirm(
        t("Restoring replaces all your bookmarks and diary. Continue?"),
      )
    )
      return;
    try {
      await api("/backup", {
        method: "PUT",
        json: JSON.parse(await file.text()),
      });
      window.location.reload();
    } catch (error) {
      const text =
        error instanceof ApiError
          ? error.message
          : t("This isn't a valid backup file.");
      setMessage({ error: true, text });
    }
  };
  return (
    <>
      <section>
        <h3>{t("Backup")}</h3>
        {/* The response is an attachment, so this downloads without leaving the page. */}
        <button
          type="button"
          onClick={() => window.location.assign("/api/backup")}
        >
          {t("Download backup")}
        </button>
      </section>
      <section>
        <h3>{t("Restore")}</h3>
        <label style={{ display: "inline-block" }}>
          {t("Restore from file")}
          <input
            type="file"
            accept="application/json,.json"
            onChange={(e) => {
              restore(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </label>
        {message && <p role="alert">{message.text}</p>}
      </section>
    </>
  );
}

/** A link to send by email or WhatsApp: the signup page, or one of my lists (its share link, where they press Accept). */
function Invite() {
  const t = useT();
  const [lists, setLists] = useState<{ name: string; token: string }[]>([]);
  const [token, setToken] = useState("");
  useEffect(() => {
    api<{ name: string; token: string }[]>("/lists").then(setLists, () => {});
  }, []);
  const link = `${window.location.origin}${token ? `/lists/${token}` : "/signup"}`; // no account yet → login → sign up → back to the list
  const text = `${t("Join me on Music Bookmark:")} ${link}`;
  return (
    <section>
      <h3>{t("Invite someone")}</h3>
      {lists.length > 0 && (
        <select aria-label={t("Include a list")} value={token} onChange={(e) => setToken(e.target.value)}>
          <option value="">{t("No list")}</option>
          {lists.map((l) => (
            <option key={l.token} value={l.token}>
              {l.name}
            </option>
          ))}
        </select>
      )}
      <p>
        <a href={`mailto:?subject=${encodeURIComponent(t("Invitation to Music Bookmark"))}&body=${encodeURIComponent(text)}`}>
          {t("Send by email")}
        </a>{" "}
        <a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">
          {t("Send by WhatsApp")}
        </a>
      </p>
    </section>
  );
}

export function SettingsDialog({ onClose }: { onClose: () => void }) {
  const t = useT();
  const theme = useTheme();
  const lang = langPref.use() ?? "en";
  return (
    <Modal title={t("Settings")} onClose={onClose}>
      <section>
        <h3>{t("Theme")}</h3>
        <select
          aria-label={t("Theme")}
          value={theme}
          onChange={(e) =>
            themePref.set(e.target.value as (typeof THEMES)[number])
          }
        >
          {THEMES.map((v) => (
            <option key={v} value={v}>
              {t(v === "light" ? "Light" : "Dark")}
            </option>
          ))}
        </select>
      </section>
      <section>
        <h3>{t("Language")}</h3>
        <select
          aria-label={t("Language")}
          value={lang}
          onChange={(e) =>
            langPref.set(e.target.value as (typeof LANGUAGES)[number])
          }
        >
          {LANGUAGES.map((v) => (
            <option key={v} value={v}>
              {LANGUAGE_NAMES[v]}
            </option>
          ))}
        </select>
      </section>
      <Invite />
      <Backup />
    </Modal>
  );
}
