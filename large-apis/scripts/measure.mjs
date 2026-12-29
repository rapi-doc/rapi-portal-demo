// Measures the settings the guides talk about and writes data/measurements.json, which the guides' tables read.
//
//   npm ci --prefix ../deploy && node scripts/measure.mjs
//
// Needs Google Chrome and playwright-core (from the RapiDoc checkout beside this repository, or installed here).
// Each variant is this portal's config with other values for render-style, splitByTag and prerender, built in
// .measure-temp/ (removed at the end) with the published packages of ../deploy. The builds run a few at a time; the timed page
// loads run one by one, on a simulated connection, from a local server that compresses like GitHub Pages.
import { execFile } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import zlib from "node:zlib";

const run = promisify(execFile);
const here = path.dirname(fileURLToPath(import.meta.url));
const project = path.join(here, "..");
const deploy = path.join(project, "../deploy");
const requireFrom = (file) => createRequire(file);
const YAML = requireFrom(path.join(deploy, "package.json"))("yaml");
let playwright;
for (const from of ["package.json", "../../rapidoc/package.json"]) {
  try {
    playwright ??= requireFrom(path.join(project, from))("playwright-core");
  } catch {
    // the next place
  }
}
if (!playwright) throw new Error("playwright-core not found: npm install --no-save playwright-core");

const RUNS = 5;
// Each build uses about one processor and up to 2 GB of memory
const PARALLEL_BUILDS = Math.max(1, Math.min(7, Math.floor(os.availableParallelism() / 2)));
const NETWORK = { name: "10 Mbps, 40 ms", latency: 40, mbps: 10 };

const VARIANTS = {
  read: { "render-style": "read", splitByTag: false, prerender: false },
  tag: { "render-style": "tag", splitByTag: false, prerender: false },
  split: { "render-style": "tag", splitByTag: "auto", prerender: false },
  default: { "render-style": "tag", splitByTag: "auto", prerender: "auto" },
  prerenderOnly: { "render-style": "tag", splitByTag: false, prerender: "auto" },
  prerenderAll: { "render-style": "tag", splitByTag: "auto", prerender: true },
};
// Every variant on the guide's tag; the others only as they are in the portal, and in the plain component
const PAGES = [
  ...Object.keys(VARIANTS).map((variant) => ["github", "gists", variant]),
  ["github", "repos", "default"],
  ...["refunds", "customers"].map((tag) => ["stripe", tag, "default"]),
  ...[
    ["github", "gists"],
    ["github", "repos"],
    ["stripe", "refunds"],
    ["stripe", "customers"],
  ].map(([api, tag]) => [api, tag, "component"]),
  // A slower phone, for the guide on why large APIs feel slow
  ["github", "gists", "component", { device: "phone" }],
  ["github", "gists", "default", { device: "phone" }],
  // Smaller specs in the plain component, to show where it is enough
  ["petstore", "pet", "component", { spec: "../petstore/specs/petstore.yaml" }],
  ["youtube", "videos", "component", { spec: "../../rapidoc/sites/rapidoc/public/specs/youtube.yaml" }],
];
// How many times slower than this computer its processor is, and how tall and wide its screen
const PHONE = { cpu: 4, viewport: { width: 390, height: 844 } };

// Beside the packages: a portal 2.1.0 build fails when its folder and theirs have no parent in common
const work = path.join(project, ".measure-temp");
fs.rmSync(work, { recursive: true, force: true });
const outOf = (api, variant) => path.join(work, `${api}-${variant}`, "dist");
const median = (values) => values.toSorted((a, b) => a - b)[values.length >> 1];
const folderBytes = (dir) =>
  fs
    .readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .reduce((sum, entry) => sum + fs.statSync(path.join(entry.parentPath, entry.name)).size, 0);

/** One API alone in a portal, so that the size of a site is that API's. */
async function build(api, variant) {
  const { "render-style": renderStyle, ...settings } = VARIANTS[variant];
  const dir = path.join(work, `${api}-${variant}`);
  const config = YAML.parse(fs.readFileSync(path.join(project, "rapidoc.config.yaml"), "utf8"));
  fs.mkdirSync(path.join(dir, "docs"), { recursive: true });
  fs.writeFileSync(path.join(dir, "docs/index.md"), "# Large APIs\n");
  fs.cpSync(path.join(project, "public"), path.join(dir, "public"), { recursive: true });
  fs.copyFileSync(path.join(project, "theme.css"), path.join(dir, "theme.css"));
  const spec = config.apis.find((one) => one.id === api);
  fs.mkdirSync(path.join(dir, "specs"));
  fs.copyFileSync(path.join(project, spec.spec), path.join(dir, spec.spec));
  config.apis = [{ ...spec, ...settings }];
  config.navigation = [{ label: api, api }];
  config.header = undefined;
  config.footer = undefined;
  config.rapidoc["render-style"] = renderStyle;
  fs.writeFileSync(path.join(dir, "rapidoc.config.yaml"), YAML.stringify(config));
  const cli = path.join(deploy, "node_modules/.bin/rapidoc");
  const { stdout } = await run(cli, ["build", dir], { maxBuffer: 1e8 });
  const reduced = new Set(stdout.match(/\/apis\/[\w/.-]+: too large for all of it/g) ?? []);
  return {
    siteBytes: folderBytes(outOf(api, variant)),
    pages: fs.readdirSync(path.join(outOf(api, variant), "apis", api)).filter((f) => f !== "index.html").length,
    pagesWithLess: reduced.size,
  };
}

const TYPES = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".yaml": "text/yaml",
  ".svg": "image/svg+xml",
};
/** `specFile`: another spec to give the component in place of GitHub's. */
async function serve(root, specFile) {
  const compressed = new Map();
  const server = http.createServer((request, response) => {
    let file = path.join(root, decodeURIComponent(new URL(request.url, "http://x").pathname));
    if (specFile && file.endsWith("/specs/github.yaml")) file = specFile;
    else if (!file.startsWith(root) || !fs.existsSync(file)) return response.writeHead(404).end();
    if (fs.statSync(file).isDirectory()) file = path.join(file, "index.html");
    if (!fs.existsSync(file)) return response.writeHead(404).end();
    if (!compressed.has(file)) compressed.set(file, zlib.gzipSync(fs.readFileSync(file)));
    const body = compressed.get(file);
    response.writeHead(200, {
      "content-type": TYPES[path.extname(file)] ?? "application/octet-stream",
      "content-encoding": "gzip",
      "content-length": body.length,
    });
    response.end(body);
  });
  await new Promise((ready) => server.listen(0, "127.0.0.1", ready));
  return { url: `http://127.0.0.1:${server.address().port}`, close: () => server.close() };
}

const watch = fs.readFileSync(path.join(project, "public/compare/ready.js"), "utf8");

/** One load with an empty cache. */
async function load(browser, url, device) {
  const viewport = device === "phone" ? PHONE.viewport : { width: 1280, height: 900 };
  const context = await browser.newContext({ viewport });
  try {
    const page = await context.newPage();
    const session = await context.newCDPSession(page);
    await session.send("Network.enable");
    if (device === "phone") await session.send("Emulation.setCPUThrottlingRate", { rate: PHONE.cpu });
    await session.send("Network.emulateNetworkConditions", {
      offline: false,
      latency: NETWORK.latency,
      downloadThroughput: (NETWORK.mbps * 1e6) / 8,
      uploadThroughput: (NETWORK.mbps * 1e6) / 8,
    });
    let bytes = 0;
    session.on("Network.loadingFinished", (event) => (bytes += event.encodedDataLength));
    await page.addInitScript(`${watch}; if (window === top) window.apiTimes = watchApiPage(window);`);
    await page.goto(url, { waitUntil: "load" });
    await page.waitForFunction(() => window.apiTimes.ready !== null, null, { timeout: 30_000 });
    await page.waitForLoadState("networkidle");
    return { ...(await page.evaluate(() => window.apiTimes)), bytes };
  } finally {
    await context.close();
  }
}

try {
  const builds = [...new Set(PAGES.filter(([, , , options]) => !options?.spec).map(([api, , v]) => `${api} ${v === "component" ? "default" : v}`))];
  const sites = {};
  const queue = [...builds];
  await Promise.all(
    Array.from({ length: PARALLEL_BUILDS }, async () => {
      for (let next; (next = queue.shift()); ) {
        const [api, variant] = next.split(" ");
        (sites[api] ??= {})[variant] = await build(api, variant);
        console.log(`built ${next}`);
      }
    }),
  );

  const browser = await playwright.chromium.launch({ channel: "chrome" });
  const pages = [];
  for (const [api, tag, variant, { device, spec } = {}] of PAGES) {
    const specFile = spec && path.join(project, spec);
    const siteOf = specFile ? "github" : api;
    const server = await serve(outOf(siteOf, variant === "component" ? "default" : variant), specFile);
    const url =
      variant === "component"
        ? `${server.url}/compare/component.html?api=${siteOf}&tag=${tag}`
        : `${server.url}/apis/${api}/${tag}/`;
    await load(browser, url, device); // not counted: the server compresses its files, Chrome starts up
    const loads = [];
    for (let i = 0; i < RUNS; i += 1) loads.push(await load(browser, url, device));
    const result = {
      api,
      tag,
      variant,
      ...(device && { device }),
      ...(specFile && { specBytes: fs.statSync(specFile).size }),
      contentMs: Math.round(median(loads.map((one) => one.content))),
      readyMs: Math.round(median(loads.map((one) => one.ready))),
      readyRangeMs: [
        Math.round(Math.min(...loads.map((one) => one.ready))),
        Math.round(Math.max(...loads.map((one) => one.ready))),
      ],
      downloadBytes: median(loads.map((one) => one.bytes)),
    };
    pages.push(result);
    console.log(JSON.stringify(result));
    server.close();
  }
  const chrome = browser.version();
  await browser.close();

  const versionOf = (name) =>
    JSON.parse(fs.readFileSync(path.join(deploy, "node_modules", name, "package.json"), "utf8")).version;
  const data = {
    measured: new Date().toISOString().slice(0, 10),
    versions: { portal: versionOf("@rapidoc/portal"), rapidoc: versionOf("rapidoc"), chrome },
    network: NETWORK.name,
    phone: `processor ${PHONE.cpu} times slower`,
    runs: RUNS,
    variants: VARIANTS,
    sites,
    pages,
  };
  fs.mkdirSync(path.join(project, "data"), { recursive: true });
  fs.writeFileSync(path.join(project, "data/measurements.json"), `${JSON.stringify(data, null, 2)}\n`);
  console.log("wrote data/measurements.json");
} finally {
  fs.rmSync(work, { recursive: true, force: true });
}
