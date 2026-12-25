// Prepares the two specs of this demo from the originals, which are the files of the Performance page on
// rapidocui.com (https://rapidocui.com/tests/performance/), so the numbers of both pages can be compared.
// Only the tags change: a portal splits an API by tag, and
//   - GitHub's five largest tags are split by GitHub's own subcategories (`x-github.subcategory`), and its
//     webhooks, which have no tag, get one per event;
//   - Stripe's spec has no tags at all: its operations are grouped by path (/v1/customers -> customers).
//
//   node scripts/prepare-specs.mjs [folder with the originals]
//
// The result is committed; run this again only when the originals change.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const YAML = createRequire(path.join(here, "../../deploy/package.json"))("yaml");
const source = path.resolve(
  process.argv[2] ?? path.join(here, "../../../rapidoc/sites/rapidoc/public/specs-test"),
);
const specs = path.join(here, "../specs");
const METHODS = ["get", "put", "post", "delete", "options", "head", "patch", "trace"];

/** branch-protection, checks_run -> Branch protection, Checks run */
const label = (name) => {
  const words = name.replace(/[-_]+/g, " ").trim();
  return words[0].toUpperCase() + words.slice(1);
};

/** Every operation under `paths` or `webhooks`: [its YAML node, its key]. */
function* operations(doc, section) {
  for (const { key, value: item } of doc.get(section).items) {
    for (const method of METHODS) {
      const operation = item.get(method);
      if (operation) yield [operation, String(key)];
    }
  }
}

function read(file) {
  return YAML.parseDocument(fs.readFileSync(path.join(source, file), "utf8"));
}

function write(file, doc) {
  const out = path.join(specs, file);
  // GitHub's spec repeats its schemas as YAML aliases, which keeps it at 8.6 MB: written as JSON it is twice that
  fs.writeFileSync(out, doc.toString({ lineWidth: 0 }));
  console.log(`${file}: ${(fs.statSync(out).size / 1e6).toFixed(1)} MB`);
}

function github() {
  const doc = read("github-large.yaml");
  const SPLIT = {
    actions: "Actions",
    "enterprise-admin": "Enterprise administration",
    issues: "Issues",
    pulls: "Pull requests",
    repos: "Repositories",
  };
  const groups = new Map(); // group name -> tag names
  const tags = new Map(); // tag name -> tag object
  const add = (group, tag) => {
    if (!groups.has(group)) groups.set(group, new Set());
    groups.get(group).add(tag.name);
    if (!tags.has(tag.name)) tags.set(tag.name, tag);
  };

  const originals = new Map(doc.toJS({ maxAliasCount: -1 }).tags.map((tag) => [tag.name, tag]));
  for (const [operation] of operations(doc, "paths")) {
    const [tag] = operation.get("tags").toJSON();
    if (!SPLIT[tag]) {
      add("Other", { ...originals.get(tag), name: tag, "x-displayName": label(tag) });
      continue;
    }
    const part = operation.getIn(["x-github", "subcategory"]) || tag;
    const name = `${tag}-${part}`;
    add(SPLIT[tag], { name, "x-displayName": label(part) });
    operation.set("tags", doc.createNode([name]));
  }
  for (const [operation, key] of operations(doc, "webhooks")) {
    const event = operation.getIn(["x-github", "subcategory"]) || key;
    const name = `webhook-${event}`;
    add("Webhook events", { name, "x-displayName": label(event) });
    operation.set("tags", doc.createNode([name]));
  }

  const order = [...Object.values(SPLIT).sort(), "Other", "Webhook events"];
  const byLabel = (a, b) =>
    tags.get(a)["x-displayName"].localeCompare(tags.get(b)["x-displayName"], "en");
  const tagGroups = order.map((name) => ({ name, tags: [...groups.get(name)].sort(byLabel) }));
  doc.set("tags", doc.createNode(tagGroups.flatMap((group) => group.tags.map((t) => tags.get(t)))));
  doc.set("x-tagGroups", doc.createNode(tagGroups));
  console.log(`GitHub: ${tags.size} tags in ${tagGroups.length} groups`);
  write("github.yaml", doc);
}

function stripe() {
  const doc = read("stripe-deep-schema.yaml");
  const names = new Set();
  for (const [operation, url] of operations(doc, "paths")) {
    const [version, resource] = url.split("/").filter(Boolean);
    const name = resource ?? version;
    names.add(name);
    operation.set("tags", doc.createNode([name]));
  }
  const tags = [...names].sort().map((name) => ({ name, "x-displayName": label(name) }));
  doc.set("tags", doc.createNode(tags));
  console.log(`Stripe: ${tags.length} tags`);
  write("stripe.yaml", doc);
}

fs.mkdirSync(specs, { recursive: true });
github();
stripe();
