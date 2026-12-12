/** KV key layout (phase 2+). */
export const KV = {
  news: "news/json",
  schedule: "schedule/csv",
  introActive: "intro/active",
  introAbout: "intro/about",
  introMessage: "intro/message",
  /** Cờ ảnh ô thư: { background, portrait }. Nền xanh không nằm ở đây. */
  introMedia: "intro/media.json",
  botPrompt: "bot/prompt",
  botModel: "bot/model",
  botModel2: "bot/model2",
  photoYears: "activity/years",
  photoYearList: (year) => `activity/${year}/list`,
  photoYearMeta: (year) => `activity/${year}/meta`,
  essaysIndex: "essays/index",
  /** Hero / header: logo, menu, slogan (JSON). */
  siteAppearance: "site/appearance.json",
};

/** Bài viết — R2 (ảnc C: meta + parts). */
export const EssayR2 = {
  index: "essays/_index.json",
  meta: (id) => `essays/${id}/_meta.json`,
  part: (id, name) => `essays/${id}/${name}`,
};

/** R2 object keys. */
export const R2 = {
  photoFile: (year, name) => `activity/${year}/${name}`,
  /** List/meta trên R2 — strong consistency (KV dễ lệch sau upload). */
  photoYears: "activity/_years.txt",
  photoYearList: (year) => `activity/${year}/_list.txt`,
  photoYearMeta: (year) => `activity/${year}/_meta.json`,
  /** Ảnh hero cũ — một file, dùng khi chưa có ảnh theo hướng. */
  heroImage: "site/hero.webp",
  /** Màn ngang (rộng > cao). Cạnh dài ≤ 2048. */
  heroLandscape: "site/hero-landscape.webp",
  /** Màn dọc hoặc vuông. Cạnh dài ≤ 2048. */
  heroPortrait: "site/hero-portrait.webp",
  /** Chân dung: luôn `intro/portrait.jpg` (tránh khoảng trắng trên CLI Win). */
  introPortrait: "intro/portrait.jpg",
  introFile: (name) =>
    name === "Cô Thủy Tiên.jpg" || name === "portrait.jpg"
      ? "intro/portrait.jpg"
      : `intro/${name}`,
};

export function contentTypeForName(name) {
  const n = String(name || "").toLowerCase();
  if (n.endsWith(".webp")) return "image/webp";
  if (n.endsWith(".jpg") || n.endsWith(".jpeg")) return "image/jpeg";
  if (n.endsWith(".png")) return "image/png";
  if (n.endsWith(".gif")) return "image/gif";
  if (n.endsWith(".mp4")) return "video/mp4";
  if (n.endsWith(".mov")) return "video/quicktime";
  if (n.endsWith(".txt") || n.endsWith(".csv")) return "text/plain; charset=utf-8";
  if (n.endsWith(".json")) return "application/json; charset=utf-8";
  return "application/octet-stream";
}
