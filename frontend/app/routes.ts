import { index, layout, route, type RouteConfig } from "@react-router/dev/routes";

export default [
  route("login", "routes/login.tsx"),
  route("signup", "routes/signup.tsx"),
  layout("routes/app.tsx", [
    index("routes/search.tsx"),
    route("album", "routes/album.tsx"),
    route("bookmarks", "routes/bookmarks.tsx"),
    route("diary", "routes/diary.tsx"),
  ]),
  route("logout", "routes/logout.tsx"), // resource route: only an action
  route("account", "routes/account.tsx"), // resource route: only an action, no UI
  route("bookmark", "routes/bookmark.tsx"), // resource route: only an action, no UI
] satisfies RouteConfig;
