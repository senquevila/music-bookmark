import { redirect } from "react-router";

import { api, formError, nextPath } from "../api";
import { AuthForm } from "../components/AuthForm";
import type { Route } from "./+types/signup";

export async function clientAction({ request }: Route.ClientActionArgs) {
  const form = await request.formData();
  try {
    await api("/auth/signup", {
      method: "POST",
      json: { username: form.get("username"), password: form.get("password") },
    });
  } catch (error) {
    return formError(error);
  }
  return redirect(nextPath(request));
}

export default function Signup() {
  return <AuthForm mode="signup" />;
}
