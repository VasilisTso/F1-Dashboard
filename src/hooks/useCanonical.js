import { useEffect } from "react";
import { useLocation } from "react-router-dom";

export const SITE_URL = "https://f1-dashboard-vt.vercel.app";

// Keeps <link rel="canonical"> and og:url in step with the route. Only `season` changes what a
// page shows, so every other query param is dropped; "/" redirects to /overview. The game page
// and the Garage are the same in every season.
export function useCanonical() {
  const { pathname, search } = useLocation();
  const season = pathname === "/play" || pathname === "/garage" ? null : new URLSearchParams(search).get("season");
  const path = pathname === "/" ? "/overview" : pathname;
  const url = SITE_URL + path + (season ? `?season=${encodeURIComponent(season)}` : "");

  useEffect(() => {
    document.querySelector('link[rel="canonical"]')?.setAttribute("href", url);
    document.querySelector('meta[property="og:url"]')?.setAttribute("content", url);
  }, [url]);
}

// Unknown paths still answer 200 (SPA rewrite), so tell crawlers not to index the 404 page.
export function useNoIndex() {
  useEffect(() => {
    const meta = document.createElement("meta");
    meta.name = "robots";
    meta.content = "noindex";
    document.head.appendChild(meta);
    return () => meta.remove();
  }, []);
}
