import { getArticle, readHome, resolveImages, selectedWatches } from "./service";
import { measureStorefrontRead } from "../server/read-timing";
export async function loadHomeView(preview = false) {
  const content = await measureStorefrontRead("home.content", () => readHome(preview));
  const [images, watches, journal] = await Promise.all([
    resolveImages("home", "HOME", content, preview),
    measureStorefrontRead("home.featured", () => selectedWatches(content.featured.productIds, true, content.featured.images)),
    content.journal.articleId
      ? measureStorefrontRead("home.journal", () => getArticle(content.journal.articleId!, preview))
      : Promise.resolve(null),
  ]);
  return {
    content,
    images,
    watches,
    journal: journal
      ? {
          ...journal,
          image: (await resolveImages(journal.id, "ARTICLE", journal.content, preview)).cover,
        }
      : null,
  };
}

