import { Card } from "./ui";
import { useT } from "../i18n/LanguageContext";

// Building blocks of the text pages (Privacy, Credits).
export function ProseSection({ title, children }) {
  return (
    <Card title={title}>
      <div className="max-w-[65ch] space-y-3 text-ink-2 text-pretty">{children}</div>
    </Card>
  );
}

export function BulletList({ items }) {
  return (
    <ul className="list-disc space-y-1.5 pl-5 marker:text-ink-3">
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );
}

export function ExternalLink({ href, children }) {
  const t = useT();
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="font-medium text-ink underline decoration-line-strong hover:decoration-ink"
    >
      {children}
      <span className="sr-only"> {t("common.wiki.newTab")}</span>
    </a>
  );
}

// A row of outbound links under a section's text: [{ href, label }].
export function LinkRow({ links }) {
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
      {links.map(({ href, label }) => (
        <li key={href}>
          <ExternalLink href={href}>{label}</ExternalLink>
        </li>
      ))}
    </ul>
  );
}
