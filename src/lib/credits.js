import { ERAS } from "./eras";

export const REPO_URL = "https://github.com/VasilisTso/F1-Dashboard";
export const ISSUES_URL = `${REPO_URL}/issues`;

// Libraries named on the Credits page. Full notices of everything shipped: public/licenses.txt.
export const LIBRARIES = [
  { name: "React", url: "https://react.dev", licence: "MIT" },
  { name: "React Router", url: "https://reactrouter.com", licence: "MIT" },
  { name: "TanStack Query", url: "https://tanstack.com/query", licence: "MIT" },
  { name: "Tailwind CSS", url: "https://tailwindcss.com", licence: "MIT" },
  { name: "tailwind-scrollbar", url: "https://github.com/adoxography/tailwind-scrollbar", licence: "MIT" },
  { name: "Motion", url: "https://motion.dev", licence: "MIT" },
  { name: "Recharts", url: "https://recharts.org", licence: "MIT" },
  { name: "three.js", url: "https://threejs.org", licence: "MIT" },
  { name: "React Three Fiber", url: "https://github.com/pmndrs/react-three-fiber", licence: "MIT" },
  { name: "Drei", url: "https://github.com/pmndrs/drei", licence: "MIT" },
  { name: "Axios", url: "https://axios-http.com", licence: "MIT" },
  { name: "idb-keyval", url: "https://github.com/jakearchibald/idb-keyval", licence: "Apache-2.0" },
  { name: "React Icons", url: "https://github.com/react-icons/react-icons", licence: "MIT" },
  { name: "Vercel Analytics", url: "https://github.com/vercel/analytics", licence: "MIT" },
];

// Readable names for the sources in eras.json; one that isn't listed shows its host name.
const SOURCE_TITLES = [
  [/1-2009_F1_TECHNICAL/, "FIA Technical Regulations 2009"],
  [/1-2010%20TECHNICAL/, "FIA Technical Regulations 2010"],
  [/2011_F1__TECHNICAL/, "FIA Technical Regulations 2011"],
  [/1-2012%20TECHNICAL/, "FIA Technical Regulations 2012"],
  [/2013%20F1TECHNICAL/, "FIA Technical Regulations 2013"],
  [/fia\.com\/file\/56348/, "FIA Technical Regulations 2017"],
  [/1-2018_technical/, "FIA Technical Regulations 2018"],
  [/2019_technical/, "FIA Technical Regulations 2019"],
  [/2020_formula_1_technical/, "FIA Technical Regulations 2020"],
  [/2021_formula_1_technical/, "FIA Technical Regulations 2021"],
  [/fia_2022_formula_1/, "FIA Technical Regulations 2022"],
  [/fia_2023_formula_1/, "FIA Technical Regulations 2023"],
  [/fia_2024_formula_1/, "FIA Technical Regulations 2024"],
  [/fia_2025_formula_1/, "FIA Technical Regulations 2025"],
  [/fia_2026_f1_regulations/, "FIA Technical Regulations 2026"],
  [/fia\.com\/news\/new-era-competition/, "FIA: 2026 regulations presentation"],
  [/what-you-need-to-know-about-f1s-2019/, "Formula1.com: 2019 rule changes"],
  [/beginners-guide-to-the-2026/, "Formula1.com: guide to the 2026 regulations"],
  [/pirelli\.com/, "Pirelli: 18-inch tyres"],
  [/autosport\.com/, "Autosport: double diffusers banned from 2011"],
  [/wiki\/Formula_One_engines/, "Wikipedia: Formula One engines"],
  [/wiki\/Formula_One_regulations/, "Wikipedia: Formula One regulations"],
];

// Every distinct source behind the Garage figures, in SOURCE_TITLES order.
export const SPEC_SOURCES = (() => {
  const urls = new Set();
  for (const era of ERAS) {
    for (const spec of Object.values(era.specs)) {
      for (const { source } of [spec, ...Object.values(spec.byYear ?? {})]) if (source) urls.add(source);
    }
  }
  const rank = (url) => {
    const i = SOURCE_TITLES.findIndex(([pattern]) => pattern.test(url));
    return i < 0 ? SOURCE_TITLES.length : i;
  };
  return [...urls]
    .sort((a, b) => rank(a) - rank(b))
    .map((href) => ({ href, label: SOURCE_TITLES[rank(href)]?.[1] ?? new URL(href).hostname }));
})();
