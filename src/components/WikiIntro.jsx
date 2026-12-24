import { LuExternalLink } from "react-icons/lu";
import { Card, Skeleton } from "./ui";
import { useI18n } from "../i18n/LanguageContext";
import { wikiFilePage } from "../lib/wiki";

// "About" card from a Wikipedia summary (see getWikiSummary). The link goes to the article actually
// shown; in Greek, a note says when only the English article exists.
export function WikiIntro({ wiki, isPending, fallbackUrl }) {
  const { t, lang } = useI18n();
  const href = wiki?.content_urls?.desktop?.page ?? fallbackUrl;
  // Only a real fallback: placeholder data from the previous language was requested in that language.
  const fellBack = wiki && wiki.requested === lang && wiki.lang !== lang;
  // Photos and logos have their own licences, stated on the file page.
  const imagePage = wikiFilePage(wiki?.thumbnail?.source);
  return (
    <Card title={t("common.wiki.about")} className="h-full">
      {isPending ? (
        <div className="space-y-2">
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-11/12" />
          <Skeleton className="h-4 w-4/5" />
        </div>
      ) : (
        <>
          {wiki?.extract ? (
            <p lang={wiki.lang} className="max-w-prose text-ink-2 text-pretty">
              {wiki.extract}
            </p>
          ) : (
            <p className="text-sm text-ink-2">{t("common.wiki.none")}</p>
          )}
          {fellBack && wiki?.extract && <p className="mt-3 text-xs text-ink-3">{t("common.wiki.englishOnly")}</p>}
          {href && (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              hrefLang={wiki?.lang}
              className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-ink underline decoration-line-strong hover:decoration-ink"
            >
              {t("common.wiki.readMore")} <LuExternalLink className="size-3.5" aria-hidden />
              <span className="sr-only">{t("common.wiki.newTab")}</span>
            </a>
          )}
          {(wiki?.extract || imagePage) && (
            <p className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs text-ink-3">
              {wiki?.extract && (
                <a
                  href="https://creativecommons.org/licenses/by-sa/4.0/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline decoration-line-strong hover:text-ink"
                >
                  {t("common.wiki.textLicence")}
                  <span className="sr-only"> {t("common.wiki.newTab")}</span>
                </a>
              )}
              {imagePage && (
                <a
                  href={imagePage}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline decoration-line-strong hover:text-ink"
                >
                  {t("common.wiki.imageCredit")}
                  <span className="sr-only"> {t("common.wiki.newTab")}</span>
                </a>
              )}
            </p>
          )}
        </>
      )}
    </Card>
  );
}
