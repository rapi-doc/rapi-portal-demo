/*
 * The portal as built and served: who can read what, whether its pages about itself are true, and its links.
 * RAPIDOC_CLI is the CLI to build with (default: the published one, installed in ../deploy).
 */
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { load, PETSTORE, ROLES, startIssuer } from "./helpers.js";

const CLI = process.env.RAPIDOC_CLI ?? path.join(PETSTORE, "../deploy/node_modules/@rapidoc/cli/src/index.js");
const { parse } = await load("yaml");
const read = (file) => fs.readFileSync(path.join(PETSTORE, file), "utf8");
const DIST = path.join(PETSTORE, "dist");

let idp;
let portal;
let base;
before(async () => {
  idp = await startIssuer();
  execFileSync(process.execPath, [CLI, "build", PETSTORE], { stdio: "pipe" });
  const port = await new Promise((resolve) => {
    const probe = net.createServer().listen(0, () => {
      const { port: free } = probe.address();
      probe.close(() => resolve(free));
    });
  });
  base = `http://localhost:${port}`;
  portal = spawn(process.execPath, [CLI, "serve", DIST, "--port", String(port)], {
    env: {
      ...process.env,
      RAPIDOC_AUTH_ISSUER: idp.issuer,
      RAPIDOC_AUTH_CLIENT_ID: "test",
      RAPIDOC_AUTH_CLIENT_SECRET: "test",
      RAPIDOC_SESSION_SECRET: "for-this-test-only-0123456789-abcdef",
      RAPIDOC_PUBLIC_URL: base,
    },
    stdio: "inherit",
  });
  for (let i = 0; i < 100; i++) {
    if (await fetch(base).then((res) => res.ok, () => false)) return;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error("The portal did not start");
});
after(async () => {
  portal?.kill();
  await idp?.close();
});

/** Signs in through the real redirects; returns a fetch with that reader's cookies (none for null). */
async function readerAs(role) {
  const cookies = new Map();
  const request = async (url) => {
    const res = await fetch(url, {
      redirect: "manual",
      headers: { accept: "text/html", cookie: [...cookies].map((pair) => pair.join("=")).join("; ") },
    });
    for (const cookie of res.headers.getSetCookie()) {
      const [name, ...value] = cookie.split(";")[0].split("=");
      cookies.set(name, value.join("="));
    }
    return res;
  };
  if (role) {
    idp.signInAs(role);
    let url = `${base}/_rapidoc/auth/login`;
    for (let hop = 0; url && hop < 6; hop++) {
      const next = (await request(url)).headers.get("location");
      url = next && new URL(next, url).href;
    }
  }
  return (where) => request(base + where);
}

/** The table of docs/behind/how-access-works.md: `{ <row>: { <role>: <cell> } }`. */
function accessTable() {
  const rows = read("docs/behind/how-access-works.md")
    .split("## Who may do what")[1]
    .split("\n")
    .filter((line) => line.startsWith("|"))
    .map((line) => line.split("|").slice(1, -1).map((cell) => cell.replaceAll("*", "").trim()));
  const roles = rows[0].slice(1).map((name) => name.toLowerCase().replace(" ", "-"));
  return Object.fromEntries(
    rows.slice(2).map(([row, ...cells]) => [row, Object.fromEntries(cells.map((cell, i) => [roles[i], cell]))]),
  );
}

const PAGES = {
  Petstore: ["/apis/petstore/", "/specs/petstore.yaml", "/docs/store/order-a-pet/"],
  Appointments: ["/apis/appointments/", "/apis/appointments/bookings/", "/apis/appointments/v1/", "/specs/appointments.yaml", "/docs/clinic/book-a-checkup/"],
  Clinic: ["/apis/clinic/", "/apis/clinic/vaccinations/", "/specs/clinic.yaml", "/docs/clinic/reminders/"],
  Shelters: ["/apis/shelters/", "/apis/shelters/listings/", "/specs/shelters.yaml"],
  Billing: ["/apis/billing/", "/apis/billing/invoices/", "/specs/billing.yaml"],
  "Staff guides": ["/docs/staff/vaccination-schedule/", "/docs/staff/refund-runbook/"],
  "Partner guides": ["/docs/partners/list-a-pet/", "/docs/partners/upload-photos.md"],
}; // prettier-ignore
/** The permissions each API has. */
const SCOPES = {
  Petstore: ["write:pets", "write:users"],
  Appointments: ["read:appointments", "write:appointments"],
  Clinic: ["read:records", "write:records"],
  Shelters: ["write:listings"],
  Billing: ["read:billing", "write:billing"],
};

describe("the roles table on the page about access", () => {
  const table = accessTable();

  it("names every role and every protected part", () => {
    assert.deepEqual(Object.keys(table), Object.keys(PAGES));
    assert.deepEqual(Object.keys(table.Clinic).sort(), ["visitor", ...Object.keys(ROLES)].sort());
  });

  for (const role of ["visitor", ...Object.keys(ROLES)]) {
    it(`is right about what a ${role} reads`, async () => {
      const request = await readerAs(role === "visitor" ? null : role);
      for (const [part, pages] of Object.entries(PAGES)) {
        for (const page of pages) {
          const { status } = await request(page);
          const expected = table[part][role] !== "locked" ? [200] : role === "visitor" ? [302, 303, 401] : [403];
          assert.ok(expected.includes(status), `${page}: ${status}, and the table says "${table[part][role]}"`);
        }
      }
    });
  }

  it("is right about what each role calls", () => {
    for (const [part, scopes] of Object.entries(SCOPES)) {
      for (const [role, cell] of Object.entries(table[part])) {
        const has = scopes.filter((scope) => ROLES[role]?.includes(scope));
        const expected = cell === "all" ? scopes : cell === "GETs" ? scopes.filter((s) => s.startsWith("read:")) : [];
        assert.deepEqual(has, expected, `${part}, ${role}: "${cell}"`);
      }
    }
  });

  it("the one exception: a vet can't read the guide that uses the Shelters API", async () => {
    const page = "/docs/staff/adopt-and-vaccinate/";
    assert.equal((await (await readerAs("vet"))(page)).status, 403);
    assert.equal((await (await readerAs("reviewer"))(page)).status, 200);
  });
});

describe("what the pages say about the portal", () => {
  it("quotes settings that are in the config, or in a spec", () => {
    const sources = ["rapidoc.config.yaml", ...fs.readdirSync(path.join(PETSTORE, "specs"), { recursive: true }).filter((f) => f.endsWith(".yaml")).map((f) => `specs/${f}`)].map(read);
    let quotes = 0;
    for (const file of fs.readdirSync(path.join(PETSTORE, "docs/behind"))) {
      for (const [, quote] of read(`docs/behind/${file}`).matchAll(/```yaml\n([\s\S]*?)```/g)) {
        quotes++;
        assert.ok(sources.some((source) => source.includes(quote)), `${file} quotes what isn't there:\n${quote}`);
      }
    }
    assert.ok(quotes > 5);
  });

  it("the checklist for Auth0 gives each role the permissions the tests use", () => {
    const checklist = read("auth0-setup.md");
    for (const [role, permissions] of Object.entries(ROLES)) {
      const row = checklist.split("\n").find((line) => line.startsWith(`| \`${role}\` |`));
      assert.ok(row, `no row for ${role}`);
      const listed = [...row.matchAll(/`(\w+:\w+)`/g)].map((match) => match[1]);
      assert.deepEqual(listed.sort(), [...permissions].sort(), role);
    }
    const scopes = Object.values(SCOPES).flat();
    for (const scope of scopes) assert.match(checklist, new RegExp(`^\\| \`${scope}\` \\|`, "m"));
  });

  it("every link inside the portal leads somewhere, and every source link to a file", () => {
    const built = (where) =>
      ["public", "protected"].some((half) =>
        ["", "index.html", ".html"].some((end) => {
          const file = path.join(DIST, half, where + end);
          return fs.existsSync(file) && fs.statSync(file).isFile();
        }),
      );
    const broken = new Set();
    for (const half of ["public", "protected"]) {
      for (const name of fs.readdirSync(path.join(DIST, half), { recursive: true })) {
        if (!name.endsWith(".html")) continue;
        const html = fs.readFileSync(path.join(DIST, half, name), "utf8");
        for (const [, href] of html.matchAll(/<a\b[^>]*?\shref="([^"]+)"/g)) {
          const source = href.match(/rapi-portal-demo\/(?:blob|tree|edit)\/main\/petstore\/?(.*)/);
          if (source && !fs.existsSync(path.join(PETSTORE, source[1]))) broken.add(`${name}: ${href}`);
          if (!href.startsWith("/") || href.startsWith("//") || href.startsWith("/_rapidoc/")) continue;
          const where = decodeURI(href.split(/[?#]/)[0]);
          if (!built(where) && !built(`${where}/`)) broken.add(`${name}: ${href}`);
        }
      }
    }
    assert.deepEqual([...broken], []);
  });

  it("the public files hold no text of a protected page", () => {
    for (const secret of ["the customer is refunded once", "12 weeks", "Someone else took the slot"]) {
      const leaks = fs
        .readdirSync(path.join(DIST, "public"), { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => path.join(entry.parentPath, entry.name))
        .filter((file) => fs.readFileSync(file, "utf8").includes(secret));
      assert.deepEqual(leaks, [], secret);
    }
  });

  it("a workflow in the browser finds the spec of each API it uses", () => {
    const files = fs.readdirSync(DIST, { recursive: true }).filter((name) => name.endsWith(".arazzo.yaml"));
    assert.equal(files.length, 3);
    for (const file of files) {
      for (const { url } of parse(fs.readFileSync(path.join(DIST, file), "utf8")).sourceDescriptions) {
        const spec = new URL(url, "http://portal/workflows/").pathname;
        assert.ok(["public", "protected"].some((half) => fs.existsSync(path.join(DIST, half, spec))), `${file}: ${spec}`);
      }
    }
  });

  it("the workflows in the guides are the ones in the config", () => {
    const files = parse(read("rapidoc.config.yaml")).workflows.map(({ file }) => path.basename(file, ".arazzo.yaml"));
    const used = fs
      .readdirSync(path.join(PETSTORE, "docs"), { recursive: true })
      .filter((name) => name.endsWith(".markdoc"))
      .flatMap((name) => [...read(`docs/${name}`).matchAll(/{% workflow document="([^"]+)"/g)].map((match) => match[1]));
    assert.deepEqual(used.sort(), files.sort());
  });
});
