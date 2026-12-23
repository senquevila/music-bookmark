import { NavLink, Outlet, useLoaderData } from "react-router";

import { api, type Me } from "../api";
import { ProfileMenu } from "../components/ProfileMenu";
import { useT } from "../i18n";

// Every page inside this layout needs a session: a 401 here becomes a redirect to /login.
export async function clientLoader() {
  return api<Me>("/me");
}

export default function AppLayout() {
  const me = useLoaderData<typeof clientLoader>();
  const t = useT();
  return (
    <>
      <header className="topbar">
        <nav aria-label={t("Main")}>
          <NavLink to="/" end>
            {t("Search")}
          </NavLink>
          <NavLink to="/bookmarks">{t("Bookmarks")}</NavLink>
          <NavLink to="/diary">{t("Diary")}</NavLink>
          <NavLink to="/lists">{t("Lists")}</NavLink>
        </nav>
        <img src="/favicon.svg" alt="" width="48" height="48" />
        <ProfileMenu username={me.username} />
      </header>
      <main className="page">
        <Outlet />
      </main>
    </>
  );
}
