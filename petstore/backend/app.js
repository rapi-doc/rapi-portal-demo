/*
 * The API behind the demo's Try button. The specs in ../specs decide what exists: each operation's path,
 * parameters, body and security are read from them, and ./handlers.js has what it does. Billing has no
 * handlers: RapiMock answers it from the spec alone.
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { createMockApp } from "@rapidoc/mock";
import addFormats from "ajv-formats";
import Ajv from "ajv/dist/2020.js";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { cors } from "hono/cors";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { parse } from "yaml";
import { handlers, Problem } from "./handlers.js";
import { createStore } from "./store.js";

export const ISSUER = "https://rapidocui.us.auth0.com/";
export const AUDIENCE = "https://api.rapidocui.com";
/** Published in the Shelters API's docs: it reads listings, and opens nothing else. */
const PARTNER_KEY = "demo-partner-key";

const specPath = (name) => fileURLToPath(new URL(`../specs/${name}.yaml`, import.meta.url));
export const SPECS = {
  petstore: specPath("petstore"),
  "appointments/v2": specPath("appointments/v2"),
  "appointments/v1": specPath("appointments/v1"),
  clinic: specPath("clinic"),
  shelters: specPath("shelters"),
};
const METHODS = ["get", "put", "post", "delete", "patch"];
const MB = 1024 * 1024;

const problem = (status, title, detail) =>
  Response.json(
    { title, status, ...(detail && { detail }) },
    { status, headers: { "content-type": "application/problem+json" } },
  );
const pointer = (...parts) =>
  parts.map((part) => encodeURIComponent(part.replaceAll("~", "~0").replaceAll("/", "~1"))).join("/");

/** Every operation of a spec, with $refs of its parameters followed. */
export function operationsOf(doc) {
  const follow = (value) =>
    value.$ref ? value.$ref.slice(2).split("/").reduce((node, part) => node[part], doc) : value;
  return Object.entries(doc.paths).flatMap(([path, item]) =>
    METHODS.filter((method) => item[method]).map((method) => ({
      path,
      method,
      ...item[method],
      parameters: (item[method].parameters ?? []).map(follow),
      security: item[method].security ?? doc.security ?? [],
    })),
  );
}

function createVerifier(issuer, audience) {
  let keys;
  return async (token) => {
    if (!keys) {
      const res = await fetch(`${issuer.replace(/\/$/, "")}/.well-known/openid-configuration`);
      if (!res.ok) throw new Error(`The issuer answers ${res.status}`);
      keys = createRemoteJWKSet(new URL((await res.json()).jwks_uri));
    }
    const { payload } = await jwtVerify(token, keys, { issuer, audience, algorithms: ["RS256"] });
    return new Set([...(payload.permissions ?? []), ...String(payload.scope ?? "").split(" ")]);
  };
}

export async function createApp({
  issuer = ISSUER,
  audience = AUDIENCE,
  store = createStore(),
  log = () => {},
  pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
} = {}) {
  const app = new Hono();
  const verify = createVerifier(issuer, audience);
  const ajv = new Ajv({ strict: false, validateSchema: false, allErrors: true, logger: false });
  addFormats(ajv);

  app.use(async (c, next) => {
    await next();
    log(`${c.req.method} ${c.req.path} → ${c.res.status}`);
  });
  app.use(cors({ origin: "*", exposeHeaders: ["*"], maxAge: 600 }));
  app.use(
    bodyLimit({ maxSize: MB, onError: () => problem(413, "Too large", "This demo takes up to 1 MB.") }),
  );

  /** Who is calling: `{ key }` names their copy of the data (null: the shared one). Throws a Problem. */
  async function authorize(c, security) {
    const header = c.req.header("authorization");
    const oauth = security.find((option) => option.oauth2);
    if (header && oauth) {
      const token = /^bearer\s+(\S+)$/i.exec(header)?.[1];
      let granted;
      try {
        granted = await verify(token);
      } catch (error) {
        // jose's own errors carry a code; anything else is the issuer being out of reach
        if (token && !error.code) throw new Problem(503, "Sign-in can't be checked right now");
        throw new Problem(401, "The token is not valid", "It may have expired: sign in again.");
      }
      const missing = oauth.oauth2.filter((scope) => !granted.has(scope));
      if (missing.length) {
        throw new Problem(403, "You are signed in, but may not do this", `It needs ${missing.join(", ")}.`);
      }
      return createHash("sha256").update(token).digest("hex");
    }
    if (security.some((option) => option.partnerKey) && c.req.header("x-partner-key") === PARTNER_KEY) return null;
    if (security.some((option) => !Object.keys(option).length)) return null;
    throw new Problem(401, "Sign in to call this", "Send an access token in the Authorization header.");
  }

  function check(validate, value, what) {
    if (validate(value)) return;
    const [error] = validate.errors;
    throw new Problem(400, `The ${what} is not valid`, `${error.instancePath} ${error.message}`.trim());
  }

  for (const [api, file] of Object.entries(SPECS)) {
    const doc = parse(fs.readFileSync(file, "utf8"));
    ajv.addSchema(doc, api);
    for (const operation of operationsOf(doc)) {
      const { path, method, operationId, parameters, security, responses } = operation;
      const handler = handlers[api][operationId];
      if (!handler) throw new Error(`${api}: no handler for ${operationId}`);
      const success = Number(Object.keys(responses).find((status) => status.startsWith("2")));
      if (!success) throw new Error(`${api}: ${operationId} has no success response`);
      const queries = parameters
        .filter((parameter) => parameter.in === "query")
        .map(({ name, required, schema }) => ({ name, required, schema, validate: ajv.compile(schema) }));
      const content = operation.requestBody?.content;
      const body =
        content?.["application/json"] &&
        ajv.compile({
          $ref: `${api}#/${pointer("paths", path, method, "requestBody", "content", "application/json", "schema")}`,
        });

      const route = `/${api}${path.replace(/{(\w+)}/g, ":$1")}`;
      app.on(method.toUpperCase(), route, async (c) => {
        const key = await authorize(c, security);
        const data = store.copyFor(key);
        const params = {};
        for (const { name, in: where, schema } of parameters) {
          if (where === "path") params[name] = schema.type === "integer" ? Number(c.req.param(name)) : c.req.param(name);
        }
        const query = {};
        for (const { name, required, schema, validate } of queries) {
          const values = c.req.queries(name);
          if (values) query[name] = schema.type === "array" ? values.flatMap((v) => v.split(",")) : values[0];
          else if (required) throw new Problem(400, `Send the query parameter ${name}`);
          if (values) check(validate, query[name], `query parameter ${name}`);
        }
        const request = { data, params, query, store, key, pause, signal: c.req.raw.signal };
        if (body) {
          const text = await c.req.text();
          if (text || operation.requestBody.required) {
            try {
              request.body = JSON.parse(text);
            } catch {
              throw new Problem(400, "The body is not JSON");
            }
            check(body, request.body, "body");
            if (key) data.bytes += Buffer.byteLength(text);
            if (data.bytes > store.limits.bytes) {
              throw new Problem(429, "Your copy of the data is full", "Call Reset my data to start again.");
            }
          }
        } else if (content?.["multipart/form-data"]) {
          request.form = await c.req.formData().catch(() => {
            throw new Problem(400, "The body is not multipart/form-data");
          });
        } else if (content) {
          request.bytes = new Uint8Array(await c.req.arrayBuffer());
        }
        const result = await handler(request);
        if (result instanceof Response) return result;
        return result === undefined ? c.body(null, success) : c.json(result, success);
      });
    }
  }

  // RapiMock's own pages (/__mock) are not passed on: they can change how it answers
  const mock = await createMockApp({
    apis: [{ id: "billing", fullPath: specPath("billing") }],
    issuer,
    audience,
    log: () => {},
  });
  app.all("/billing/*", (c) => mock.app.fetch(c.req.raw));

  app.get("/", (c) =>
    c.json({ name: "The API of the RapiDoc Petstore demo", docs: "https://petstore.rapidocui.com", apis: [...Object.keys(SPECS), "billing"] }),
  );
  app.notFound(() => problem(404, "There is nothing here"));
  app.onError((error) => {
    if (error instanceof Problem) return problem(error.status, error.message, error.detail);
    console.error(error);
    return problem(500, "Something went wrong in the demo");
  });
  return app;
}
