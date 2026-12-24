export default {
  title: "Credits",
  description: "The data, photos, 3D models, fonts and software behind F1 Dashboard, their licences and what was changed.",
  intro: "F1 Dashboard is built on other people's work. This page lists what is used, under which licence, and what was changed.",
  changed: "What we changed",
  data: {
    title: "F1 data",
    text: "Standings, calendars, results, drivers, constructors and circuits come from the Jolpica F1 API. Its data is licensed under CC BY-NC-SA 4.0, for non-commercial use.",
    computed: "Gaps, places gained, career totals, charts and season summaries are calculated from the data.",
    translated: "Some names, such as countries and nationalities, are translated into Greek.",
    condensed:
      "The circuit game uses a condensed copy of circuit locations, first race years and race counts. That copy is shared under the same licence.",
    terms: "Jolpica terms of use",
  },
  wikipedia: {
    title: "Wikipedia",
    text: "Introductions on driver and constructor profiles come from Wikipedia, written by its contributors and licensed under CC BY-SA 4.0. Each one links to its article.",
    images:
      "Photos and logos are loaded from Wikimedia and have their own licences. The About card on each profile links to the image's page, with its author and licence. Some team logos are not under a free licence and belong to their owners.",
    changes: "The text is shown as Wikipedia's summary, without edits. Photos are shown at a reduced size and may be cropped to fit.",
  },
  circuits: {
    title: "Circuit layouts",
    text: "Track outlines come from bacinger/f1-circuits by Tomislav Bacinger, under the MIT licence.",
    projected: "Map coordinates were converted into flat drawings of the same size.",
    simplified: "Points that make no visible difference were removed and the rest were rounded.",
    direction: "The start line and driving direction were worked out from each outline.",
  },
  models: {
    title: "3D cars",
    text: "The Garage cars are generic fan-made models by CarlosCG31 on Sketchfab, not the real team cars.",
    textures: "Textures and decals were removed.",
    materials: "Body and wing materials were merged into one, and carbon and tyre colours were reset.",
    turned: "Each car was turned to face the same way and centred on the ground.",
    compressed: "The files were compressed to load faster.",
    tinted: "The body is tinted in the team's colour as you view it.",
    covers: "On the 2022–2025 car, the wheel covers were given a grey material.",
  },
  specs: {
    title: "Regulation figures",
    text: "Engine, weight and size figures in the Garage were collected from these sources:",
  },
  design: {
    title: "Fonts and icons",
    fonts: "Text is set in Archivo, with Noto Sans for Greek. Both are under the SIL Open Font License 1.1 and are used unmodified.",
    icons: "Interface icons are from Lucide (ISC licence). The F1 mark in the menu is from Simple Icons (CC0). Both come through React Icons and are unmodified.",
    favicon: "The browser tab icon was drawn for this site.",
  },
  software: {
    title: "Software",
    text: "The site is built with these open-source libraries, used unmodified:",
    notices: "All licence notices",
    source: "Source code of this site",
  },
  trademarks: {
    title: "Trademarks",
    text: "This is an unofficial fan project, not affiliated with Formula 1, the FIA or any team. F1, Formula 1, team names and logos are trademarks of their owners.",
  },
};
