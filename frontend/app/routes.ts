import { index, layout, type RouteConfig, route } from "@react-router/dev/routes";

export default [
  route("login", "routes/login.tsx"),
  route("signup", "routes/signup.tsx"),
  layout("routes/app.tsx", [
    index("routes/search.tsx"),
    route("album", "routes/album.tsx"),
    route("bookmarks", "routes/bookmarks.tsx"),
    route("diary", "routes/diary.tsx"),
    route("lists", "routes/lists.tsx"),
    route("lists/:token", "routes/shared.tsx"), // a share link: view someone's list and accept a copy
  ]),
  route("logout", "routes/logout.tsx"), // resource route: only an action
  route("account", "routes/account.tsx"), // resource route: only an action, no UI
  route("bookmark", "routes/bookmark.tsx"), // resource route: only an action, no UI
] satisfies RouteConfig;
