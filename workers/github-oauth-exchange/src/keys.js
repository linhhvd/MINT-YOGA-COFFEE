/** KV key layout (phase 2+). */
export const KV = {
  news: "news/json",
  schedule: "schedule/csv",
  introActive: "intro/active",
  introAbout: "intro/about",
  introMessage: "intro/message",
  botPrompt: "bot/prompt",
  activityYears: "activity/years",
  activityYearList: (year) => `activity/${year}/list`,
  activityYearMeta: (year) => `activity/${year}/meta`,
  essaysIndex: "essays/index",
};

/** Bài viết — R2 (ảnc C: meta + parts). */
export const EssayR2 = {
  index: "essays/_index.json",
  meta: (id) => `essays/${id}/_meta.json`,
  part: (id, name) => `essays/${id}/${name}`,
};

/** R2 object keys. */
export const R2 = {
  activityFile: (year, name) => `activity/${year}/${name}`,
  /** List/meta trên R2 — strong consistency (KV dễ lệch sau upload). */
  activityYears: "activity/_years.txt",
  activityYearList: (year) => `activity/${year}/_list.txt`,
  activityYearMeta: (year) => `activity/${year}/_meta.json`,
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
  if (n.endsWith(".txt") || n.endsWith(".csv")) return "text/plain; charset=utf-8";
  if (n.endsWith(".json")) return "application/json; charset=utf-8";
  return "application/octet-stream";
}
