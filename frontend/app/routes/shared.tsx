import { Form, Link, redirect, useLoaderData, useNavigation } from "react-router";

import { ApiError, api, type SharedList } from "../api";
import { useT } from "../i18n";
import type { Route } from "./+types/shared";
import { Items } from "./lists";

export async function clientLoader({ params }: Route.ClientLoaderArgs) {
  return api<SharedList>(`/lists/shared/${encodeURIComponent(params.token)}`);
}

export async function clientAction({ params }: Route.ClientActionArgs) {
  await api(`/lists/shared/${encodeURIComponent(params.token)}/accept`, { method: "POST" });
  return redirect("/lists");
}

export default function Shared() {
  const t = useT();
  const list = useLoaderData<typeof clientLoader>();
  const busy = useNavigation().state !== "idle";
  return (
    <>
      <h1>{list.name}</h1>
      <p className="hint">{t("Shared by {owner}", { owner: list.owner })}</p>
      {list.mine ? (
        <p>{t("This is your list.")} <Link to="/lists">{t("My lists")}</Link></p>
      ) : (
        <Form method="post" className="list-tools">
          <button type="submit" disabled={busy}>{t("Accept")}</button>
          <span className="hint">{t("Accept copies this list and its albums and songs into your bookmarks.")}</span>
        </Form>
      )}
      <Items items={list.items} />
    </>
  );
}

// A wrong or deleted link: say so plainly instead of the generic error page.
export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  const t = useT();
  if (!(error instanceof ApiError)) throw error;
  return (
    <>
      <p role="alert">{error.message}</p>
      <Link to="/lists">{t("My lists")}</Link>
    </>
  );
}
