import { redirect } from "react-router";

import { api } from "../api";

// Resource route: only an action. (A pathless layout can't be a form's target: it posts to the index route.)
export async function clientAction() {
  await api("/auth/logout", { method: "POST" });
  return redirect("/login");
}
