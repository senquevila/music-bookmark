import { Form, NavLink, Outlet, useLoaderData } from "react-router";

import { api, type Me } from "../api";

// Every page inside this layout needs a session: a 401 here becomes a redirect to /login.
export async function clientLoader() {
  return api<Me>("/me");
}

export default function AppLayout() {
  const me = useLoaderData<typeof clientLoader>();
  return (
    <>
      <header className="topbar">
        <nav aria-label="Main">
          <NavLink to="/" end>
            Search
          </NavLink>
          <NavLink to="/bookmarks">Bookmarks</NavLink>
          <NavLink to="/diary">Diary</NavLink>
        </nav>
        <img src="/favicon.svg" alt="" width="48" height="48" />
        <Form method="post" action="/logout" className="logout">
          <span>{me.username}</span>
          <button type="submit">Log out</button>
        </Form>
      </header>
      <main className="page">
        <Outlet />
      </main>
    </>
  );
}
