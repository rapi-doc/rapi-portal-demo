import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import fs from "node:fs";
import { after, before, describe, it } from "node:test";
import { promisify } from "node:util";
import { createApp, operationsOf, SPECS } from "../backend/app.js";
import { createStore, LIMITS } from "../backend/store.js";
import { AUDIENCE, load, PETSTORE, ROLES, startIssuer } from "./helpers.js";

const { parse } = await load("yaml");
const { default: Ajv } = await load("ajv/dist/2020.js");
const { default: addFormats } = await load("ajv-formats");
const { serve } = await load("@hono/node-server");
const run = promisify(execFile);

let idp;
before(async () => (idp = await startIssuer()));
after(() => idp.close());

/** The API on a clock the test moves. */
async function start({ limits } = {}) {
  const clock = { time: Date.parse("2027-03-01T08:00:00Z") };
  const store = createStore({ now: () => clock.time, limits: { ...LIMITS, ...limits } });
  const app = await createApp({ issuer: idp.issuer, audience: AUDIENCE, store, pause: async () => {} });
  const call = async (method, path, { token, body, headers, raw } = {}) => {
    const res = await app.request(path, {
      method,
      headers: {
        ...(token && { authorization: `Bearer ${token}` }),
        ...(body && { "content-type": "application/json" }),
        ...headers,
      },
      body: raw ?? (body && JSON.stringify(body)),
    });
    const text = await res.text();
    return { status: res.status, headers: res.headers, text, json: /json/.test(res.headers.get("content-type")) ? JSON.parse(text) : null };
  };
  return { app, call, clock, store };
}

describe("the rules of the store and the clinic", () => {
  it("a visitor orders a pet; a second order for it gets 409; it is free again after 5 minutes", async () => {
    const { call, clock } = await start();
    const order = await call("POST", "/petstore/store/order", { body: { petId: 1 } });
    assert.equal(order.status, 200);
    assert.equal((await call("GET", `/petstore/store/order/${order.json.id}`)).json.petId, 1);
    assert.equal((await call("GET", "/petstore/pet/1")).json.status, "pending");
    assert.equal((await call("POST", "/petstore/store/order", { body: { petId: 1 } })).status, 409);
    clock.time += 5 * 60_000;
    assert.equal((await call("GET", "/petstore/pet/1")).json.status, "available");
  });

  it("cancelling an old order leaves a newer one for the same pet alone", async () => {
    const { call, clock } = await start();
    const first = await call("POST", "/petstore/store/order", { body: { petId: 1 } });
    clock.time += 5 * 60_000;
    await call("POST", "/petstore/store/order", { body: { petId: 1 } });
    await call("DELETE", `/petstore/store/order/${first.json.id}`);
    assert.equal((await call("GET", "/petstore/pet/1")).json.status, "pending");
  });

  it("a booked slot leaves the list, can't be booked twice, and comes back when cancelled", async () => {
    const { call } = await start();
    const token = await idp.tokenFor("pet-owner");
    const slots = async () => (await call("GET", "/appointments/v2/vets/vet-1/slots", { token })).json.map((s) => s.id);
    const [slotId] = await slots();
    const book = (patientId = 1) => call("POST", "/appointments/v2/bookings", { token, body: { patientId, slotId } });
    const booked = await book();
    assert.equal(booked.status, 201);
    assert.ok(!(await slots()).includes(slotId));
    assert.equal((await book()).status, 409);
    assert.equal((await book(999)).status, 404, "a patient that doesn't exist");
    assert.equal((await call("DELETE", `/appointments/v2/bookings/${booked.json.id}`, { token })).status, 204);
    assert.equal((await slots())[0], slotId);
  });

  it("Dr. Rush's first slot is taken from under the caller, once", async () => {
    const { call } = await start();
    const token = await idp.tokenFor("pet-owner");
    const first = async () => (await call("GET", "/appointments/v2/vets/vet-3/slots", { token })).json[0].id;
    const book = async () =>
      (await call("POST", "/appointments/v2/bookings", { token, body: { patientId: 1, slotId: await first() } })).status;
    const wanted = await first();
    assert.equal(await book(), 409);
    assert.notEqual(await first(), wanted);
    assert.equal(await book(), 201);
  });

  it("a completed visit is in the records, and can't be completed twice", async () => {
    const { call } = await start();
    const token = await idp.tokenFor("vet");
    const complete = () => call("POST", "/clinic/visits", { token, body: { bookingId: "bk-1", finding: "Fine" } });
    const visit = await complete();
    assert.equal(visit.status, 201);
    assert.equal((await call("GET", "/clinic/patients/1/visits", { token })).json[0].id, visit.json.id);
    assert.equal((await complete()).status, 409);
  });

  it("an adopted pet leaves the shelter and becomes a patient", async () => {
    const { call } = await start();
    const token = await idp.tokenFor("store-manager");
    const { json } = await call("POST", "/shelters/listings/li-1/adoption", { token });
    assert.equal((await call("GET", `/clinic/patients/${json.patientId}`, { token })).json.name, "Pepper");
    assert.equal((await call("POST", "/shelters/listings/li-1/adoption", { token })).status, 404);
  });

  it("images are checked and not kept", async () => {
    const { call } = await start();
    const token = await idp.tokenFor("vet");
    const upload = (bytes) => {
      const raw = new FormData();
      raw.set("image", new File([bytes], "x.png"));
      return call("PUT", "/clinic/visits/vs-1/x-ray", { token, raw });
    };
    const xray = fs.readFileSync(`${PETSTORE}/backend/samples/x-ray.png`);
    const { status, json } = await upload(xray);
    assert.deepEqual([status, json], [200, { bytes: xray.length, type: "image/png", stored: false }]);
    assert.equal((await upload("<script>")).status, 400);
    assert.equal((await upload(new Uint8Array(1024 * 1024 + 1))).status, 413);
  });

  it("the waiting room streams five calls, then ends", async () => {
    const { call } = await start();
    const { text, headers } = await call("GET", "/appointments/v2/waiting-room", { token: await idp.tokenFor("vet") });
    assert.equal(headers.get("content-type"), "text/event-stream");
    assert.equal(text.match(/event: called/g).length, 5);
  });
});

describe("whose data it is", () => {
  it("each sign-in has its own copy, even two of the same account; visitors never see it", async () => {
    const { call } = await start();
    const [a, b] = [await idp.tokenFor("shelter-partner"), await idp.tokenFor("shelter-partner")];
    const { json } = await call("POST", "/petstore/pet", { token: a, body: { name: "Rex", photoUrls: [] } });
    const read = async (token) => (await call("GET", `/petstore/pet/${json.id}`, { token })).status;
    assert.deepEqual([await read(a), await read(b), await read()], [200, 404, 404]);
  });

  it("Reset my data and an hour without use both start again", async () => {
    const { call, clock } = await start();
    const token = await idp.tokenFor("shelter-partner", { expires: "9999 days" });
    const rename = () => call("POST", "/petstore/pet/1?name=Rex", { token });
    const name = async () => (await call("GET", "/petstore/pet/1", { token })).json.name;
    await rename();
    assert.equal(await name(), "Rex");
    assert.equal((await call("DELETE", "/petstore/demo/data", { token })).status, 204);
    assert.equal(await name(), "Biscuit");
    await rename();
    clock.time += 59 * 60_000;
    assert.equal(await name(), "Rex");
    clock.time += 60 * 60_000;
    assert.equal(await name(), "Biscuit");
  });

  it("the shared copy starts over every hour", async () => {
    const { call, clock } = await start();
    const { json } = await call("POST", "/petstore/store/order", { body: { petId: 1 } });
    clock.time += 60 * 60_000;
    assert.equal((await call("GET", `/petstore/store/order/${json.id}`)).status, 404);
  });

  it("caps the copies, and what each may hold", async () => {
    const { call, store } = await start({ limits: { copies: 2, bytes: 1000 } });
    const tokens = await Promise.all([1, 2, 3].map(() => idp.tokenFor("shelter-partner")));
    for (const token of tokens) await call("POST", "/petstore/pet/1?name=Rex", { token });
    assert.equal(store.size, 2);
    assert.equal((await call("GET", "/petstore/pet/1", { token: tokens[2] })).json.name, "Rex");
    const add = () =>
      call("POST", "/petstore/pet", { token: tokens[2], body: { name: "Rex", photoUrls: ["x".repeat(600)] } });
    assert.deepEqual([(await add()).status, (await add()).status], [200, 429]);
  });

  it("nothing a visitor types reaches the shared copy", async () => {
    const { call } = await start();
    const { json } = await call("POST", "/petstore/store/order", { body: { petId: 1, status: "hello", note: "hello" } });
    assert.ok(!JSON.stringify(json).includes("hello"));
  });
});

describe("who may call what", () => {
  /** Every operation of every API, Billing included, with the scope it needs (null: none). */
  const operations = Object.entries({ ...SPECS, billing: `${PETSTORE}/specs/billing.yaml` }).flatMap(([api, file]) =>
    operationsOf(parse(fs.readFileSync(file, "utf8"))).map((operation) => ({ api, ...operation })),
  );
  const pathOf = ({ api, path }) => `/${api}${path.replace(/{(\w+)}/g, (_, name) => (/^(pet|order|patient)Id$/.test(name) ? "1" : "inv-1234"))}`;

  for (const role of [null, ...Object.keys(ROLES)]) {
    it(`${role ?? "a visitor"}: 401 and 403 exactly where the specs say`, async () => {
      const { app } = await start();
      const token = role && (await idp.tokenFor(role));
      for (const operation of operations) {
        const open = operation.security.some((option) => !Object.keys(option).length);
        const scopes = operation.security.find((option) => option.oauth2)?.oauth2 ?? [];
        const res = await app.request(pathOf(operation), {
          method: operation.method.toUpperCase(),
          headers: token ? { authorization: `Bearer ${token}` } : {},
        });
        await res.body?.cancel();
        assert.notEqual(res.status, 500, operation.operationId);
        const allowed = token ? scopes.every((scope) => ROLES[role].includes(scope)) : open;
        const refused = [401, 403].includes(res.status);
        assert.equal(refused, !allowed, `${operation.operationId}: ${res.status}`);
        if (refused) assert.equal(res.status, token ? 403 : 401, operation.operationId);
      }
    });
  }

  it("refuses a token that has expired, is for another API, or is not one", async () => {
    const { call } = await start();
    const status = async (token) => (await call("GET", "/clinic/patients", { token })).status;
    assert.equal(await status(await idp.tokenFor("vet", { expires: "-1 minute" })), 401);
    assert.equal(await status(await idp.tokenFor("vet", { audience: "https://other.example" })), 401);
    assert.equal(await status("nonsense"), 401);
    assert.equal((await call("GET", "/petstore/pet/1", { token: "nonsense" })).status, 401);
  });

  it("the partner key reads listings and nothing else", async () => {
    const { call } = await start();
    const headers = { "x-partner-key": "demo-partner-key" };
    assert.equal((await call("GET", "/shelters/listings", { headers })).status, 200);
    assert.equal((await call("GET", "/shelters/listings", { headers: { "x-partner-key": "guess" } })).status, 401);
    assert.equal((await call("POST", "/shelters/listings/li-1/adoption", { headers })).status, 401);
  });

  it("RapiMock's own pages can't be reached", async () => {
    const { call } = await start();
    for (const path of ["/__mock", "/__mock/settings", "/__mock/ui", "/billing/__mock/settings", "/billing/../__mock/settings"]) {
      assert.notEqual((await call("PATCH", path, { body: { delay: 9000 } })).status, 200, path);
      assert.equal((await call("GET", path)).status === 200, false, path);
    }
  });

  it("answers a browser on another site", async () => {
    const { app } = await start();
    const res = await app.request("/clinic/patients", {
      method: "OPTIONS",
      headers: { origin: "https://petstore.rapidocui.com", "access-control-request-method": "POST", "access-control-request-headers": "authorization,content-type" },
    });
    assert.equal(res.headers.get("access-control-allow-origin"), "*");
    assert.match(res.headers.get("access-control-allow-headers"), /authorization/);
  });
});

describe("in step with the specs", () => {
  it("every operation answers its success response, in the shape its spec gives", async () => {
    const ajv = new Ajv({ strict: false, validateSchema: false, logger: false });
    addFormats(ajv);
    const bodies = {
      addPet: { name: "Rex", photoUrls: [] }, updatePet: { id: 1, name: "Rex", photoUrls: [] }, placeOrder: { petId: 1 },
      createUser: { username: "sam" }, createUsersWithListInput: [{ username: "sam" }], updateUser: { username: "priya", phone: "1" },
      createBooking: { patientId: 1, slotId: "vet-1-d2-0900" }, addPatient: { name: "Rex", species: "dog" },
      completeVisit: { bookingId: "bk-1", finding: "Fine" }, addVaccination: { vaccine: "flu" }, createListing: { name: "Rex", species: "dog" },
    }; // prettier-ignore
    const png = fs.readFileSync(`${PETSTORE}/backend/samples/x-ray.png`);
    const ids = { petId: 1, patientId: 1, vetId: "vet-1", bookingId: "bk-1", visitId: "vs-1", listingId: "li-1", username: "priya" };
    for (const [api, file] of Object.entries(SPECS)) {
      const doc = parse(fs.readFileSync(file, "utf8"));
      ajv.addSchema(doc, api);
      for (const operation of operationsOf(doc)) {
        const { operationId, method, path } = operation;
        const { call } = await start();
        const token = await idp.tokenFor("store-manager");
        if (path.includes("{orderId}")) {
          ids.orderId = (await call("POST", "/petstore/store/order", { token, body: { petId: 2 } })).json.id;
        }
        let raw;
        if (operation.requestBody?.content["multipart/form-data"]) {
          raw = new FormData();
          raw.set(operationId === "uploadXray" ? "image" : "photos", new File([png], "x.png"));
        } else if (operation.requestBody?.content["application/octet-stream"]) raw = png;
        const query = operationId === "findPetsByTags" ? "?tags=calm" : "";
        const url = `/${api}${path.replace(/{(\w+)}/g, (_, name) => ids[name])}${query}`;
        const res = await call(method.toUpperCase(), url, { token, raw, body: bodies[operationId] });
        const documented = operation.responses[res.status];
        assert.ok(res.status < 300 && documented, `${operationId}: ${res.status} ${res.text}`);
        const type = Object.keys(documented.content ?? {})[0];
        assert.equal(res.headers.get("content-type")?.split(";")[0] ?? undefined, type, operationId);
        if (type !== "application/json") continue;
        const part = (s) => encodeURIComponent(String(s).replaceAll("~", "~0").replaceAll("/", "~1"));
        const validate = ajv.compile({
          $ref: `${api}#/${["paths", path, method, "responses", res.status, "content", type, "schema"].map(part).join("/")}`,
        });
        assert.ok(validate(res.json), `${operationId}: ${JSON.stringify(validate.errors)} in ${res.text}`);
      }
    }
  });

  it("the three workflows pass, with only the sign-in the guides ask for", async () => {
    const cli = `${PETSTORE}/backend/node_modules/@rapidoc/cli/src/index.js`;
    const app = await createApp({ issuer: idp.issuer, audience: AUDIENCE });
    const server = await new Promise((resolve) => {
      const s = serve({ fetch: app.fetch, port: 0, hostname: "127.0.0.1" }, () => resolve(s));
    });
    const base = `http://127.0.0.1:${server.address().port}`;
    const flow = async (file, role, inputs = [], sources = []) => {
      const token = role && (await idp.tokenFor(role));
      const { stdout } = await run(
        process.execPath,
        [
          cli, "flow", "run", `${PETSTORE}/workflows/${file}.arazzo.yaml`, "-v",
          ...sources.flatMap(([name, path]) => ["--server", `${name}=${base}/${path}`]),
          ...inputs.flatMap((input) => ["--input", input]),
        ], // prettier-ignore
        { env: { ...process.env, ...(token && { RAPIDOC_FLOW_AUTH_OAUTH2: token }) } },
      );
      return stdout;
    };
    const petstore = ["petstore", "petstore"];
    const [clinic, appointments, shelters] = [["clinic", "clinic"], ["appointments", "appointments/v2"], ["shelters", "shelters"]];
    try {
      const all = [appointments, clinic, shelters];
      const [, checkup, adopted, vaccinated] = await Promise.all([
        flow("order-a-pet", null, [], [petstore]),
        flow("book-a-checkup", "pet-owner", [], [clinic, appointments]),
        flow("adopt-and-vaccinate", "store-manager", [], all),
        flow("adopt-and-vaccinate", "store-manager", ["listingId=li-2"], all),
      ]);
      assert.match(checkup, /409/, "Dr. Rush's slot was taken, and the workflow went back");
      assert.match(adopted, /finishVisit/);
      assert.doesNotMatch(vaccinated, /POST .*\/vaccinations/, "a vaccinated pet needs no appointment");
    } finally {
      server.close();
    }
  });
});
