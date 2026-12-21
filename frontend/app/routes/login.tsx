import { redirect } from "react-router";

import { api, formError } from "../api";
import { AuthForm } from "../components/AuthForm";
import type { Route } from "./+types/login";

export async function clientAction({ request }: Route.ClientActionArgs) {
  const form = await request.formData();
  try {
    await api("/auth/login", {
      method: "POST",
      json: { username: form.get("username"), password: form.get("password") },
    });
  } catch (error) {
    return formError(error);
  }
  return redirect("/");
}

export default function Login() {
  return <AuthForm mode="login" />;
}
