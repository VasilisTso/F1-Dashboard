// File page (author and licence) of a Wikimedia image URL, or null. Images are served as
// ".../wikipedia/<commons|en|el>/[thumb/]d/df/<file name>[/330px-...]".
export function wikiFilePage(imageUrl) {
  const match = imageUrl?.match(/wikimedia\.org\/wikipedia\/([\w-]+)\/(?:thumb\/)?\w\/\w\w\/([^/?]+)/);
  if (!match) return null;
  const [, project, file] = match;
  return `https://${project === "commons" ? "commons.wikimedia" : `${project}.wikipedia`}.org/wiki/File:${file}`;
}
