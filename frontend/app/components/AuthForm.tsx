import { Form, Link, useActionData, useNavigation } from "react-router";

type Props = { mode: "login" | "signup" };

export function AuthForm({ mode }: Props) {
  const data = useActionData<{ error?: string }>();
  const busy = useNavigation().state !== "idle";
  const signup = mode === "signup";
  return (
    <main className="page narrow">
      <h1>{signup ? "Create account" : "Log in"}</h1>
      <Form method="post">
        <label>
          Username
          <input name="username" autoComplete="username" required />
        </label>
        <label>
          Password
          <input
            name="password"
            type="password"
            autoComplete={signup ? "new-password" : "current-password"}
            required
          />
        </label>
        {signup && <p className="hint">At least 12 characters.</p>}
        <div aria-live="polite">{data?.error && <p role="alert">{data.error}</p>}</div>
        <button type="submit" disabled={busy}>
          {signup ? "Sign up" : "Log in"}
        </button>
      </Form>
      <p>
        {signup ? (
          <>
            Have an account? <Link to="/login">Log in</Link>
          </>
        ) : (
          <>
            New here? <Link to="/signup">Create an account</Link>
          </>
        )}
      </p>
    </main>
  );
}
