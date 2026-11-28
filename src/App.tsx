import { lazy, Suspense, useEffect, useState } from "react";
import MenuPage from "./pages/menu/MenuPage";
import Landing from "./pages/Landing";
import NotFound from "./components/NotFound";

// Admin areas are split out so customers never download them
const AdminApp = lazy(() => import("./pages/admin/AdminApp"));
const SuperAdmin = lazy(() => import("./pages/superadmin/SuperAdmin"));

function usePath(): string {
  const [path, setPath] = useState(location.pathname);
  useEffect(() => {
    const onPop = () => setPath(location.pathname);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  return path;
}

export default function App() {
  const path = usePath().replace(/\/+$/, "") || "/";

  const menu = path.match(/^\/s\/([a-z0-9-]+)(?:\/c\/([0-9a-f-]{36}))?$/i);
  if (menu) return <MenuPage slug={menu[1].toLowerCase()} cakeId={menu[2]?.toLowerCase()} />;

  if (path === "/admin" || path.startsWith("/admin/"))
    return (
      <Suspense fallback={<div className="spinner" role="status" aria-label="Loading" />}>
        <AdminApp />
      </Suspense>
    );

  if (path === "/superadmin")
    return (
      <Suspense fallback={<div className="spinner" role="status" aria-label="Loading" />}>
        <SuperAdmin />
      </Suspense>
    );

  if (path === "/") return <Landing />;
  return <NotFound />;
}
