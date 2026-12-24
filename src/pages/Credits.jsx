import { BulletList, ExternalLink, LinkRow, ProseSection } from "../components/ProseSection";
import { PageHeader } from "../components/ui";
import { useDocumentTitle } from "../hooks/useDocumentTitle";
import { useEraFormat } from "../hooks/useEraFormat";
import { useMetaDescription } from "../hooks/useMetaDescription";
import { useI18n } from "../i18n/LanguageContext";
import { LIBRARIES, REPO_URL, SPEC_SOURCES } from "../lib/credits";
import { ERAS } from "../lib/eras";

const BY_SA = { href: "https://creativecommons.org/licenses/by-sa/4.0/", label: "CC BY-SA 4.0" };
const BY_NC_SA = { href: "https://creativecommons.org/licenses/by-nc-sa/4.0/", label: "CC BY-NC-SA 4.0" };
const OFL = { href: "https://openfontlicense.org", label: "SIL Open Font License 1.1" };

// "What we changed" block, the same in every section.
function Changes({ children }) {
  const { t } = useI18n();
  return (
    <div>
      <h3 className="mb-1.5 text-sm font-semibold text-ink">{t("credits.changed")}</h3>
      {children}
    </div>
  );
}

function Credits() {
  const { t } = useI18n();
  const f = useEraFormat();
  useDocumentTitle(t("credits.title"));
  useMetaDescription(t("credits.description"));
  const items = (section, keys) => keys.map((key) => t(`credits.${section}.${key}`));

  return (
    <>
      <PageHeader title={t("credits.title")}>
        <p className="mt-4 max-w-[65ch] text-ink-2 text-pretty">{t("credits.intro")}</p>
      </PageHeader>
      <div className="max-w-4xl space-y-4">
        <ProseSection title={t("credits.data.title")}>
          <p>{t("credits.data.text")}</p>
          <Changes>
            <BulletList items={items("data", ["computed", "translated", "condensed"])} />
          </Changes>
          <LinkRow
            links={[
              { href: "https://github.com/jolpica/jolpica-f1", label: "Jolpica F1" },
              { href: "https://github.com/jolpica/jolpica-f1/blob/main/TERMS.md", label: t("credits.data.terms") },
              BY_NC_SA,
            ]}
          />
        </ProseSection>

        <ProseSection title={t("credits.wikipedia.title")}>
          <p>{t("credits.wikipedia.text")}</p>
          <p>{t("credits.wikipedia.images")}</p>
          <Changes>
            <p>{t("credits.wikipedia.changes")}</p>
          </Changes>
          <LinkRow links={[{ href: "https://www.wikipedia.org", label: "Wikipedia" }, BY_SA]} />
        </ProseSection>

        <ProseSection title={t("credits.circuits.title")}>
          <p>{t("credits.circuits.text")}</p>
          <Changes>
            <BulletList items={items("circuits", ["projected", "simplified", "direction"])} />
          </Changes>
          <LinkRow links={[{ href: "https://github.com/bacinger/f1-circuits", label: "bacinger/f1-circuits" }]} />
        </ProseSection>

        <ProseSection title={t("credits.models.title")}>
          <p>{t("credits.models.text")}</p>
          <ul className="divide-y divide-line border-y border-line text-sm">
            {[...ERAS].reverse().map((era) => (
              <li key={era.id} className="py-3">
                <span className="block font-semibold text-ink">{f.label(era)}</span>
                <ExternalLink href={era.credit.url}>{era.credit.title}</ExternalLink> ·{" "}
                <ExternalLink href={era.credit.author.url}>{era.credit.author.name}</ExternalLink> ·{" "}
                <ExternalLink href={era.credit.licence.url}>{era.credit.licence.name}</ExternalLink>
              </li>
            ))}
          </ul>
          <Changes>
            <BulletList items={items("models", ["textures", "materials", "turned", "compressed", "tinted", "covers"])} />
          </Changes>
        </ProseSection>

        <ProseSection title={t("credits.specs.title")}>
          <p>{t("credits.specs.text")}</p>
          <LinkRow links={SPEC_SOURCES} />
        </ProseSection>

        <ProseSection title={t("credits.design.title")}>
          <p>{t("credits.design.fonts")}</p>
          <p>{t("credits.design.icons")}</p>
          <p>{t("credits.design.favicon")}</p>
          <LinkRow
            links={[
              { href: "https://github.com/Omnibus-Type/Archivo", label: "Archivo" },
              { href: "https://github.com/notofonts/latin-greek-cyrillic", label: "Noto Sans" },
              OFL,
              { href: "https://lucide.dev", label: "Lucide" },
              { href: "https://simpleicons.org", label: "Simple Icons" },
            ]}
          />
        </ProseSection>

        <ProseSection title={t("credits.software.title")}>
          <p>{t("credits.software.text")}</p>
          <ul className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
            {LIBRARIES.map(({ name, url, licence }) => (
              <li key={name}>
                <ExternalLink href={url}>{name}</ExternalLink> <span className="text-ink-3">{licence}</span>
              </li>
            ))}
          </ul>
          <LinkRow
            links={[
              { href: "/licenses.txt", label: t("credits.software.notices") },
              { href: REPO_URL, label: t("credits.software.source") },
            ]}
          />
        </ProseSection>

        <ProseSection title={t("credits.trademarks.title")}>
          <p>{t("credits.trademarks.text")}</p>
        </ProseSection>
      </div>
    </>
  );
}

export default Credits;
