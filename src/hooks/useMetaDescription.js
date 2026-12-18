import { useEffect } from "react";

// Page-specific <meta name="description"> and og:description (Google renders the SPA and reads them).
// Restores the site-wide text from index.html when the page unmounts.
export function useMetaDescription(text) {
  useEffect(() => {
    if (!text) return;
    const tags = [
      document.querySelector('meta[name="description"]'),
      document.querySelector('meta[property="og:description"]'),
    ].filter(Boolean);
    const previous = tags.map((tag) => tag.getAttribute("content"));
    for (const tag of tags) tag.setAttribute("content", text);
    return () => tags.forEach((tag, i) => tag.setAttribute("content", previous[i]));
  }, [text]);
}
