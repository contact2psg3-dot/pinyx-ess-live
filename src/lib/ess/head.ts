export const essHead = (title: string, description: string) => ({
  meta: [
    { title: `${title} — PINYX ESS` },
    { name: "description", content: description },
    { property: "og:title", content: `${title} — PINYX ESS` },
    { property: "og:description", content: description },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ],
});
