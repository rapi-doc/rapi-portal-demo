// Takes the screenshots of the landing page (../site/assets/thumbs/), in light and dark. Run it
// again after a portal changes its looks, and commit the images.
//
//   node deploy/thumbnails.mjs
//
// It photographs the live portals. For a portal that is running locally, set PETSTORE_URL or
// LARGE_APIS_URL. Chrome must be installed; the libraries come from the RapiDoc checkout next to
// this repository.

import fs from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(new URL("../../rapidoc/package.json", import.meta.url));
const { chromium } = require("playwright-core");
const sharp = require("sharp");

const petstore = process.env.PETSTORE_URL || "https://petstore.rapidocui.com";
const largeApis = process.env.LARGE_APIS_URL || "https://demo.rapidocui.com/large-apis";
const out = fileURLToPath(new URL("../site/assets/thumbs/", import.meta.url));

/** name, address, and what to scroll to, if not the top of the page */
const SHOTS = [
  ["petstore-home", `${petstore}/`],
  ["petstore-workflow", `${petstore}/docs/store/order-a-pet/`, "rapi-flow"],
  ["large-apis-home", `${largeApis}/`],
  ["large-apis-github", `${largeApis}/apis/github/gists/`],
];

async function shoot(browser, scheme, [name, url, target]) {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 1.5,
    colorScheme: scheme,
  });
  const response = await page.goto(url, { waitUntil: "load" });
  if (!response.ok()) throw new Error(`${url} answered ${response.status()}`);
  await page.addStyleTag({ content: "astro-dev-toolbar { display: none !important }" });
  await page.getByRole("button", { name: "Dismiss announcement" }).click();
  await page.waitForTimeout(2500); // the workflow diagram and the API page are drawn by scripts
  if (target) {
    await page.locator(target).first().evaluate((el) => {
      window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 125);
    });
    await page.waitForTimeout(500);
  }
  const image = sharp(await page.screenshot());
  await image.resize(1440).webp({ quality: 82 }).toFile(`${out}${name}-${scheme}.webp`);
  await page.close();
}

fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });
try {
  await Promise.all(
    ["light", "dark"].map(async (scheme) => {
      for (const shot of SHOTS) await shoot(browser, scheme, shot);
    }),
  );
} finally {
  await browser.close();
}
console.log(`${SHOTS.length * 2} thumbnails in site/assets/thumbs/`);
