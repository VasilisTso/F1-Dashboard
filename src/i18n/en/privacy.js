export default {
  title: "Privacy",
  description: "What F1 Dashboard records, which services your browser contacts and what stays on your device.",
  updated: "Last updated: {date}",
  intro:
    "F1 Dashboard is a personal fan project by Vasilis Tsomakas. It has no accounts and no advertising, and it sets no cookies of its own. Visits are counted anonymously to learn which pages are used.",
  analytics: {
    title: "Analytics",
    what: "The site uses Vercel Web Analytics, by Vercel Inc. For each page view it records:",
    page: "the page address and the time, including choices kept in the address such as the season, the team filter and the cars picked in the Garage",
    referrer: "the site that linked you here, if any",
    location: "your approximate location: country, region and city",
    device: "your device type, operating system and browser, with their versions",
    visitors:
      "Visitors are told apart by a hash made from the request, not by a cookie. It is discarded after 24 hours, so visits on different days are not linked.",
    actions: "Only page views are counted. Your clicks, searches and game guesses are not recorded.",
    link: "Vercel's analytics privacy notes",
  },
  hosting: {
    title: "Hosting",
    text: "Vercel also hosts the site. To deliver and protect it, Vercel processes technical data such as your IP address. This may happen outside your country, including in the United States.",
    link: "Vercel's privacy policy",
  },
  services: {
    title: "Services your browser contacts",
    intro:
      "Some content comes straight from other services. Your browser asks them for it, so they receive your IP address and basic browser details, and can tell what was requested:",
    jolpica: "Jolpica F1 (api.jolpi.ca, delivered through Cloudflare): standings, calendars and results, on most pages",
    wikimedia: "Wikipedia and Wikimedia: introductions, photos and logos, on driver and constructor profiles",
    cookies:
      "Wikimedia may set its own cookies when a photo or logo loads, depending on your browser's settings. We cannot read them.",
    fonts: "Fonts, icons, circuit layouts and 3D cars are served from this site.",
    wikimediaLink: "Wikimedia's privacy policy",
  },
  storage: {
    title: "Kept in your browser",
    intro: "These are saved on your device so the site remembers your choices and loads faster. They are never sent to us:",
    settings: "your theme and language",
    play: "your current guesses and statistics in the daily circuit game",
    wrapped: "whether the season summary is open or closed",
    seasons: "constructors' points from finished seasons",
    cache: "a copy of F1 data and Wikipedia introductions you have viewed, reused for up to a week",
    clear: "Clearing this site's data in your browser settings deletes all of it, including your game statistics.",
  },
  rights: {
    title: "Legal basis and your rights",
    basis:
      "Where the GDPR or a similar law applies, the basis is our legitimate interest in running the site securely and understanding how it is used.",
    rights:
      "You can ask for access to your data, or for it to be deleted or restricted, and you can object to its use. You can also complain to your local data protection authority.",
    anonymous:
      "The statistics are anonymous, so we normally cannot tell which records are yours. If you prefer not to be counted, a content blocker can stop the analytics and the site will work the same.",
    contact:
      "For questions or requests, open an issue on GitHub. Issues are public, so please leave out personal details.",
    link: "Contact through GitHub issues",
  },
};
