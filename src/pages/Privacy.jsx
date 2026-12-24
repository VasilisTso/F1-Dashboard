import { BulletList, LinkRow, ProseSection } from "../components/ProseSection";
import { PageHeader } from "../components/ui";
import { useDocumentTitle } from "../hooks/useDocumentTitle";
import { useMetaDescription } from "../hooks/useMetaDescription";
import { useI18n } from "../i18n/LanguageContext";
import { ISSUES_URL } from "../lib/credits";

// Change this whenever the text, or what the site collects or stores, changes.
const UPDATED = "2026-12-24";

function Privacy() {
  const { t, fmt } = useI18n();
  useDocumentTitle(t("privacy.title"));
  useMetaDescription(t("privacy.description"));
  const items = (section, keys) => keys.map((key) => t(`privacy.${section}.${key}`));

  return (
    <>
      <PageHeader
        title={t("privacy.title")}
        meta={t("privacy.updated", { date: fmt.day(UPDATED, { day: "numeric", month: "long", year: "numeric" }) })}
      >
        <p className="mt-4 max-w-[65ch] text-ink-2 text-pretty">{t("privacy.intro")}</p>
      </PageHeader>
      <div className="max-w-4xl space-y-4">
        <ProseSection title={t("privacy.analytics.title")}>
          <p>{t("privacy.analytics.what")}</p>
          <BulletList items={items("analytics", ["page", "referrer", "location", "device"])} />
          <p>{t("privacy.analytics.visitors")}</p>
          <p>{t("privacy.analytics.actions")}</p>
          <LinkRow links={[{ href: "https://vercel.com/docs/analytics/privacy-policy", label: t("privacy.analytics.link") }]} />
        </ProseSection>

        <ProseSection title={t("privacy.hosting.title")}>
          <p>{t("privacy.hosting.text")}</p>
          <LinkRow links={[{ href: "https://vercel.com/legal/privacy-policy", label: t("privacy.hosting.link") }]} />
        </ProseSection>

        <ProseSection title={t("privacy.services.title")}>
          <p>{t("privacy.services.intro")}</p>
          <BulletList items={items("services", ["jolpica", "wikimedia"])} />
          <p>{t("privacy.services.cookies")}</p>
          <p>{t("privacy.services.fonts")}</p>
          <LinkRow
            links={[
              { href: "https://github.com/jolpica/jolpica-f1", label: "Jolpica F1" },
              { href: "https://foundation.wikimedia.org/wiki/Policy:Privacy_policy", label: t("privacy.services.wikimediaLink") },
            ]}
          />
        </ProseSection>

        <ProseSection title={t("privacy.storage.title")}>
          <p>{t("privacy.storage.intro")}</p>
          <BulletList items={items("storage", ["settings", "play", "wrapped", "seasons", "cache"])} />
          <p>{t("privacy.storage.clear")}</p>
        </ProseSection>

        <ProseSection title={t("privacy.rights.title")}>
          <p>{t("privacy.rights.basis")}</p>
          <p>{t("privacy.rights.rights")}</p>
          <p>{t("privacy.rights.anonymous")}</p>
          <p>{t("privacy.rights.contact")}</p>
          <LinkRow links={[{ href: ISSUES_URL, label: t("privacy.rights.link") }]} />
        </ProseSection>
      </div>
    </>
  );
}

export default Privacy;
