import { useT } from "../i18n";
import { LANGUAGES, THEMES, langPref, themePref, useTheme } from "../prefs";
import { Modal } from "./Modal";

const LANGUAGE_NAMES = { en: "English", es: "Español" } as const; // each in its own language

export function SettingsDialog({ onClose }: { onClose: () => void }) {
  const t = useT();
  const theme = useTheme();
  const lang = langPref.use() ?? "en";
  return (
    <Modal title={t("Settings")} onClose={onClose}>
      <section>
        <h3>{t("Theme")}</h3>
        <select aria-label={t("Theme")} value={theme} onChange={(e) => themePref.set(e.target.value as (typeof THEMES)[number])}>
          {THEMES.map((v) => (
            <option key={v} value={v}>
              {t(v === "light" ? "Light" : "Dark")}
            </option>
          ))}
        </select>
      </section>
      <section>
        <h3>{t("Language")}</h3>
        <select aria-label={t("Language")} value={lang} onChange={(e) => langPref.set(e.target.value as (typeof LANGUAGES)[number])}>
          {LANGUAGES.map((v) => (
            <option key={v} value={v}>
              {LANGUAGE_NAMES[v]}
            </option>
          ))}
        </select>
      </section>
    </Modal>
  );
}
