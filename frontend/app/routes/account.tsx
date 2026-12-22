import { api, formError } from "../api";
import type { Route } from "./+types/account";

// Resource route: AccountDialog posts here (change username or password). No UI of its own.
export async function clientAction({ request }: Route.ClientActionArgs) {
  const form = await request.formData();
  const intent = String(form.get("intent"));
  try {
    if (intent === "username") await api("/me", { method: "PUT", json: { username: form.get("username") } });
    else
      await api("/me/password", {
        method: "PUT",
        json: { current_password: form.get("current_password"), new_password: form.get("new_password") },
      });
  } catch (error) {
    return { intent, ...formError(error) };
  }
  return { intent, done: true };
}
