// The measurements as the guides write them. Every number in a guide comes from here, never from its text.
import data from "./measurements.json";

const seconds = (ms) => (ms < 995 ? `${(ms / 1000).toFixed(2)} s` : `${(ms / 1000).toFixed(1)} s`);
const megabytes = (bytes) =>
  bytes < 995_000 ? `${(bytes / 1e6).toFixed(2)} MB` : `${(bytes / 1e6).toFixed(bytes < 1e7 ? 1 : 0)} MB`;

/** One measured page: `variant` is a key of `variants` in measurements.json, or "component". */
export function page(api, tag, variant) {
  const found = data.pages.find((p) => p.api === api && p.tag === tag && p.variant === variant);
  if (!found) throw new Error(`Not measured: ${api} ${tag} ${variant}`);
  return {
    content: seconds(found.contentMs),
    ready: seconds(found.readyMs),
    download: megabytes(found.downloadBytes),
  };
}

export const site = (api, variant) => {
  const { siteBytes, pages, pagesWithLess } = data.sites[api][variant];
  return { size: megabytes(siteBytes), pages, pagesWithLess };
};

/** How many times sooner the content shows in the portal than in the component, over all measured tags. */
const ratios = data.pages
  .filter((p) => p.variant === "component")
  .map((p) => {
    const portal = data.pages.find(
      (o) => o.api === p.api && o.tag === p.tag && o.variant === "default",
    );
    return p.contentMs / portal.contentMs;
  });
export const sooner = { least: Math.floor(Math.min(...ratios)), most: Math.floor(Math.max(...ratios)) };

export const conditions = `Measured on ${data.measured}: ${data.network}, headless Chrome with an empty cache, @rapidoc/portal ${data.versions.portal}, median of ${data.runs} loads. Downloads are compressed.`;
