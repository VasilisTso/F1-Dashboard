import { Suspense, lazy, useCallback, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { LuArrowLeftRight, LuColumns2, LuExternalLink, LuInfo, LuSquare } from "react-icons/lu";
import { Card, PageHeader, Skeleton, TeamStripe } from "../components/ui";
import { useConstructorStandings } from "../hooks/queries";
import { useDocumentTitle } from "../hooks/useDocumentTitle";
import { useEraFormat } from "../hooks/useEraFormat";
import { useMetaDescription } from "../hooks/useMetaDescription";
import { useSeason } from "../context/SeasonContext";
import { useI18n } from "../i18n/LanguageContext";
import { createCameraSync } from "../lib/cameraSync";
import { ERAS, LATEST_ERA, SPEC_GROUPS, getEra, otherEra } from "../lib/eras";
import { FALLBACK_TEAM_COLOR, getTeamColor, teamColors } from "../lib/teams";

// three.js ships only with this page and the constructor card.
const CarViewer = lazy(() => import("../components/CarViewer"));

const selectClass =
  "h-10 rounded-panel border border-line-strong bg-surface-2 px-3 text-sm text-ink hover:border-ink-3";
const linkClass = "font-medium text-ink underline decoration-line-strong underline-offset-2 hover:decoration-ink";

// ?a=<era>&b=<era>&team=<constructorId>; unknown values fall back to the defaults.
// One car unless `b` is present: `b` in the URL is compare mode.
function useGarageParams() {
  const [params, setParams] = useSearchParams();
  const a = getEra(params.get("a")) ?? LATEST_ERA;
  const b = params.has("b") ? (getEra(params.get("b")) ?? otherEra(a.id)) : null;
  const team = params.get("team");

  const update = useCallback(
    (changes) =>
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          for (const [k, v] of Object.entries(changes)) {
            if (v == null) next.delete(k);
            else next.set(k, v);
          }
          return next;
        },
        { replace: true }
      ),
    [setParams]
  );

  return { a, b, team, update };
}

// Teams of the selected season that have a colour; the team from the URL is kept even if it isn't listed.
function useTeamOptions(team) {
  const { data } = useConstructorStandings();
  return useMemo(() => {
    const list =
      data?.standings
        .map((s) => s.Constructor)
        .filter((c) => teamColors[c.constructorId])
        .map((c) => ({ id: c.constructorId, name: c.name })) ?? [];
    if (team && teamColors[team] && !list.some((o) => o.id === team)) list.push({ id: team, name: team });
    return list;
  }, [data, team]);
}

function ViewerFallback() {
  return (
    <div className="aspect-[16/10] w-full p-3">
      <Skeleton className="size-full" />
    </div>
  );
}

function Credit({ era, className = "" }) {
  const t = useI18n().t;
  const c = era.credit;
  return (
    <p className={`text-xs text-ink-2 ${className}`}>
      <a href={c.url} target="_blank" rel="noreferrer" className={linkClass}>
        {c.title}
      </a>{" "}
      ·{" "}
      <a href={c.author.url} target="_blank" rel="noreferrer" className={linkClass}>
        {c.author.name}
      </a>{" "}
      ·{" "}
      <a href={c.licence.url} target="_blank" rel="noreferrer" className={linkClass}>
        {c.licence.name}
      </a>
      <span className="sr-only"> {t("common.wiki.newTab")}</span>
    </p>
  );
}

function CarPanel({ slot, era, color, teamName, onEra, sync, autoRotate, onInteract, wide }) {
  const { t } = useI18n();
  const f = useEraFormat();
  const heading = t(`garage.pick.${slot}`);
  return (
    <Card as="section" aria-label={heading} bodyClassName="p-0" className="min-w-0">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line px-4 py-3 sm:px-5">
        <h2 className="font-display text-lg uppercase text-ink">{heading}</h2>
        <label className="ml-auto w-full sm:w-60">
          <span className="sr-only">{`${heading}: ${t("garage.pick.era")}`}</span>
          <select value={era.id} onChange={(e) => onEra(e.target.value)} className={`${selectClass} w-full`}>
            {[...ERAS].reverse().map((e) => (
              <option key={e.id} value={e.id}>
                {f.label(e)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <Suspense fallback={<ViewerFallback />}>
        <CarViewer
          src={era.model}
          color={color}
          label={t("garage.viewer.label", { era: f.label(era), team: teamName })}
          autoRotate={autoRotate}
          onInteract={onInteract}
          sync={sync}
          zoom
          className={wide ? "lg:aspect-[21/9]" : ""}
        />
      </Suspense>
      <Credit era={era} className="border-t border-line px-4 py-3 sm:px-5" />
    </Card>
  );
}

function SpecValue({ parts, differs, label }) {
  if (parts.list) {
    return (
      <ul className="space-y-1">
        {parts.list.map((item) => (
          <li key={item} className="text-sm text-ink">
            {item}
          </li>
        ))}
      </ul>
    );
  }
  return (
    <span className="inline-flex flex-wrap items-baseline gap-x-1">
      {parts.known ? (
        <span className={`font-display text-xl ${differs ? "text-ink" : "text-ink-3"}`}>{parts.main}</span>
      ) : (
        <span className="font-display text-xl text-ink-3" title={parts.main}>
          —<span className="sr-only">{parts.main}</span>
        </span>
      )}
      {parts.unit && <span className="text-xs text-ink-3">{parts.unit}</span>}
      {parts.source && (
        <a
          href={parts.source}
          target="_blank"
          rel="noreferrer"
          aria-label={label}
          title={label}
          className="ml-0.5 grid size-6 place-items-center self-center rounded-panel text-ink-3 hover:bg-surface-3 hover:text-ink transition-colors duration-150"
        >
          <LuExternalLink className="size-3.5" aria-hidden />
        </a>
      )}
    </span>
  );
}

// One era's specs, or two eras side by side (b set) with the differences marked.
function SpecTable({ a, b }) {
  const { t, fmt } = useI18n();
  const f = useEraFormat();
  const [onlyDiff, setOnlyDiff] = useState(false);
  const eras = b ? [a, b] : [a];

  const groups = useMemo(
    () =>
      SPEC_GROUPS.map((g) => ({
        id: g.id,
        rows: g.keys.map((key) => {
          const parts = (b ? [a, b] : [a]).map((era) => f.spec(era, key));
          // A single car has nothing to differ from: show every value at full strength.
          const differs = !b || f.specText(parts[0]) !== f.specText(parts[1]);
          return { key, parts, differs };
        }),
      })),
    [a, b, f]
  );
  const all = groups.flatMap((g) => g.rows);
  const diffCount = all.filter((r) => r.differs).length;
  const sameEra = b && a.id === b.id;

  const action = b && (
    <label className="inline-flex h-10 cursor-pointer items-center gap-2 text-sm font-medium text-ink-2">
      <input
        type="checkbox"
        checked={onlyDiff}
        onChange={(e) => setOnlyDiff(e.target.checked)}
        disabled={sameEra}
        className="size-4 accent-accent"
      />
      {t("garage.compare.onlyDiff")}
    </label>
  );

  return (
    <Card title={t(b ? "garage.compare.title" : "garage.compare.titleSingle")} action={action} bodyClassName="p-0">
      {b && (
        <p className="px-4 pt-4 text-sm text-ink-2 sm:px-5" aria-live="polite">
          {sameEra
            ? t("garage.compare.empty")
            : t("garage.compare.count", { count: diffCount, total: fmt.number(all.length) })}
        </p>
      )}
      <div className="overflow-x-auto">
        <table className={`w-full text-left text-sm ${b ? "min-w-[30rem]" : ""}`}>
          <thead>
            <tr className="border-b border-line">
              <th scope="col" className="label-caps w-[36%] px-4 py-3 sm:px-5">
                {t("garage.compare.spec")}
              </th>
              {eras.map((era, i) => (
                <th key={i} scope="col" className="label-caps px-4 py-3 sm:px-5">
                  {b && <span className="sr-only">{t(`garage.pick.${i ? "b" : "a"}`)}: </span>}
                  {f.label(era)}
                </th>
              ))}
            </tr>
          </thead>
          {groups.map((g) => {
            const rows = onlyDiff && !sameEra ? g.rows.filter((r) => r.differs) : g.rows;
            if (rows.length === 0) return null;
            return (
              <tbody key={g.id}>
                <tr>
                  <th scope="colgroup" colSpan={eras.length + 1} className="label-caps px-4 pb-2 pt-6 sm:px-5">
                    {t(`garage.groups.${g.id}`)}
                  </th>
                </tr>
                {rows.map(({ key, parts, differs }) => {
                  const name = t(`garage.spec.${key}`);
                  return (
                    <tr key={key} className="border-t border-line">
                      <th scope="row" className={`px-4 py-3 align-top font-medium sm:px-5 ${differs ? "text-ink" : "text-ink-2"}`}>
                        {name}
                        {b && (
                          <span className="sr-only">
                            {" "}
                            ({t(differs ? "garage.compare.differs" : "garage.compare.same")})
                          </span>
                        )}
                      </th>
                      {eras.map((era, i) => (
                        <td key={i} className="px-4 py-3 align-top sm:px-5">
                          <SpecValue
                            parts={parts[i]}
                            differs={differs}
                            label={t("garage.compare.source", { spec: name, era: f.label(era) })}
                          />
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            );
          })}
        </table>
      </div>
      <div className="space-y-1 border-t border-line px-4 py-3 text-xs text-ink-2 sm:px-5">
        <p>{t("garage.compare.rangeHint")}</p>
        <p>{t("garage.compare.sourcesHint")}</p>
      </div>
    </Card>
  );
}

function Credits() {
  const t = useI18n().t;
  const { withSeason } = useSeason();
  const f = useEraFormat();
  return (
    <Card title={t("garage.credits.title")}>
      <p className="mb-4 flex max-w-[65ch] gap-2 text-sm text-ink-2">
        <LuInfo className="mt-0.5 size-4 shrink-0 text-ink-3" aria-hidden />
        {t("garage.credits.notOfficial")}
      </p>
      <ul className="divide-y divide-line">
        {[...ERAS].reverse().map((era) => (
          <li key={era.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-3">
            <span className="text-sm font-semibold text-ink">{f.label(era)}</span>
            <Credit era={era} className="text-sm" />
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-ink-2">{t("garage.credits.changes")}</p>
      <p className="mt-3 text-sm">
        <Link to={withSeason("/credits")} className={linkClass}>
          {t("garage.credits.all")}
        </Link>
      </p>
    </Card>
  );
}

function Garage() {
  const { t } = useI18n();
  useDocumentTitle(t("garage.title"));
  useMetaDescription(t("garage.description"));
  const { a, b, team: teamParam, update } = useGarageParams();
  const options = useTeamOptions(teamParam);

  // No team in the URL: the season's leading team with a colour. "none" picks neutral grey.
  const team = teamParam === "none" ? null : teamParam && teamColors[teamParam] ? teamParam : (options[0]?.id ?? null);
  const color = team ? getTeamColor(team) : FALLBACK_TEAM_COLOR;
  const teamName = options.find((o) => o.id === team)?.name ?? t("garage.pick.neutral");
  const compare = b != null;

  // Both viewers share one camera. Car A turns slowly until the user first drags or zooms; car B follows it.
  const [sync] = useState(createCameraSync);
  const [spinning, setSpinning] = useState(true);
  const stopSpin = useCallback(() => setSpinning(false), []);

  const modes = [
    { id: "single", icon: <LuSquare className="size-4" aria-hidden />, on: !compare, set: () => update({ b: null }) },
    { id: "compare", icon: <LuColumns2 className="size-4" aria-hidden />, on: compare, set: () => update({ b: otherEra(a.id).id }) },
  ];

  const actions = (
    <>
      <div role="group" aria-label={t("garage.mode.label")} className="inline-flex rounded-panel border border-line-strong p-0.5">
        {modes.map(({ id, icon, on, set }) => (
          <button
            key={id}
            type="button"
            aria-pressed={on}
            onClick={on ? undefined : set}
            className={`inline-flex h-9 items-center gap-2 rounded-[calc(var(--radius-panel)-2px)] px-3 text-sm font-medium transition-colors duration-150 ${
              on ? "bg-surface-3 text-ink" : "text-ink-2 hover:text-ink"
            }`}
          >
            {icon}
            {t(`garage.mode.${id}`)}
          </button>
        ))}
      </div>
      {compare && (
        <button
          type="button"
          onClick={() => update({ a: b.id, b: a.id })}
          className="inline-flex h-10 items-center gap-2 rounded-panel border border-line-strong px-4 text-sm font-medium text-ink hover:bg-surface-3 transition-colors duration-150"
        >
          <LuArrowLeftRight className="size-4" aria-hidden />
          {t("garage.pick.swap")}
        </button>
      )}
      <label className="flex items-center gap-3">
        <span className="label-caps">{t("garage.pick.colour")}</span>
        <TeamStripe color={color} className="h-8" />
        <select value={team ?? "none"} onChange={(e) => update({ team: e.target.value })} className={`${selectClass} w-52`}>
          {options.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}
            </option>
          ))}
          <option value="none">{t("garage.pick.neutral")}</option>
        </select>
      </label>
    </>
  );

  return (
    <>
      <PageHeader title={t("garage.title")} meta={t("garage.meta")} actions={actions} />
      <div className={`mb-8 grid gap-6 ${compare ? "md:grid-cols-2" : ""}`}>
        <CarPanel
          slot={compare ? "a" : "single"}
          era={a}
          color={color}
          teamName={teamName}
          onEra={(id) => update({ a: id })}
          sync={sync}
          autoRotate={spinning}
          onInteract={stopSpin}
          wide={!compare}
        />
        {compare && (
          <CarPanel
            slot="b"
            era={b}
            color={color}
            teamName={teamName}
            onEra={(id) => update({ b: id })}
            sync={sync}
            onInteract={stopSpin}
          />
        )}
      </div>
      <div className="mb-8">
        <SpecTable a={a} b={b} />
      </div>
      <Credits />
    </>
  );
}

export default Garage;
