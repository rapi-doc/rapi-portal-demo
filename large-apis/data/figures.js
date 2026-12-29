// The measurements as the guides write them. Every number in a guide comes from here, never from its text.
import data from "./measurements.json";

const seconds = (ms) => (ms < 995 ? `${(ms / 1000).toFixed(2)} s` : `${(ms / 1000).toFixed(1)} s`);
const megabytes = (bytes) =>
  bytes < 995_000 ? `${(bytes / 1e6).toFixed(2)} MB` : `${(bytes / 1e6).toFixed(bytes < 1e7 ? 1 : 0)} MB`;

/** One measured page: `variant` is a key of `variants` in measurements.json, or "component"; `device`: "phone" for the slower one. */
export function page(api, tag, variant, device) {
  const found = data.pages.find((p) => p.api === api && p.tag === tag && p.variant === variant && p.device === device);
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

/** The portal's time as a percentage of the component's, for a bar. */
export const share = (api, tag) => {
  const time = (variant) =>
    data.pages.find((p) => p.api === api && p.tag === tag && p.variant === variant && !p.device).contentMs;
  return Math.round((time("default") / time("component")) * 100);
};

/** The size of a smaller spec that only the component was measured with. */
export const specSize = (api) => {
  const { specBytes } = data.pages.find((p) => p.api === api && p.specBytes);
  return `${Math.round(specBytes / 1000)} KB`;
};
export const phone = data.phone;

/** How many times sooner the content shows in the portal than in the component, over all measured tags. */
const ratios = data.pages
  .filter((p) => p.variant === "component" && !p.device && !p.specBytes)
  .map((p) => {
    const portal = data.pages.find(
      (o) => o.api === p.api && o.tag === p.tag && o.variant === "default" && !o.device,
    );
    return p.contentMs / portal.contentMs;
  });
export const sooner = { least: Math.floor(Math.min(...ratios)), most: Math.floor(Math.max(...ratios)) };

export const conditions = `Measured on ${data.measured}: ${data.network}, headless Chrome with an empty cache, @rapidoc/portal ${data.versions.portal}, median of ${data.runs} loads. Downloads are compressed.`;
