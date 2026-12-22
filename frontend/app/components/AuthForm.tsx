import { Form, Link, useActionData, useNavigation } from "react-router";

import { useT } from "../i18n";

type Props = { mode: "login" | "signup" };

export function AuthForm({ mode }: Props) {
  const t = useT();
  const data = useActionData<{ error?: string }>();
  const busy = useNavigation().state !== "idle";
  const signup = mode === "signup";
  return (
    <main className="page narrow">
      <h1>{signup ? t("Create account") : t("Log in")}</h1>
      <Form method="post">
        <label>
          {t("Username")}
          <input name="username" autoComplete="username" required />
        </label>
        <label>
          {t("Password")}
          <input
            name="password"
            type="password"
            autoComplete={signup ? "new-password" : "current-password"}
            required
          />
        </label>
        {signup && <p className="hint">{t("At least 12 characters.")}</p>}
        <div aria-live="polite">{data?.error && <p role="alert">{data.error}</p>}</div>
        <button type="submit" disabled={busy}>
          {signup ? t("Sign up") : t("Log in")}
        </button>
      </Form>
      <p>
        {signup ? (
          <>
            {t("Have an account?")} <Link to="/login">{t("Log in")}</Link>
          </>
        ) : (
          <>
            {t("New here?")} <Link to="/signup">{t("Create an account")}</Link>
          </>
        )}
      </p>
    </main>
  );
}
