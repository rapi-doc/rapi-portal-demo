import http from "node:http";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

// The packages are the backend's (backend/package.json)
const require = createRequire(new URL("../backend/package.json", import.meta.url));
export const load = async (name) => import(pathToFileURL(require.resolve(name)));
export const PETSTORE = fileURLToPath(new URL("..", import.meta.url));
export const AUDIENCE = "https://api.rapidocui.com";

/** The permissions of each Auth0 role (auth0-setup.md): who may call what. */
export const ROLES = {
  "pet-owner": ["read:appointments", "write:appointments", "read:records"],
  vet: ["read:appointments", "write:appointments", "read:records", "write:records"],
  "shelter-partner": ["write:pets", "write:users", "write:listings"],
  reviewer: [],
  "store-manager": [
    "write:pets", "write:users", "read:appointments", "write:appointments", "read:records", "write:records",
    "write:listings", "read:billing", "write:billing",
  ], // prettier-ignore
};

/**
 * A sign-in service on this machine that signs real tokens, as Auth0 does: roles in the ID token,
 * permissions in the access token. Whoever comes to sign in is the role set with `signInAs()`.
 */
export async function startIssuer() {
  const { SignJWT, exportJWK, generateKeyPair } = await load("jose");
  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const jwk = { ...(await exportJWK(publicKey)), kid: "test", alg: "RS256", use: "sig" };
  let role = null;
  let count = 0;
  const codes = new Map();
  const sign = (claims, subject, audience, expires = "1h") =>
    new SignJWT(claims)
      .setProtectedHeader({ alg: "RS256", kid: "test" })
      .setIssuer(issuer)
      .setAudience(audience)
      .setSubject(subject)
      .setIssuedAt()
      .setExpirationTime(expires)
      .sign(privateKey);
  /** An access token for a role of the demo. */
  const tokenFor = (who, { audience = AUDIENCE, expires } = {}) =>
    sign({ permissions: ROLES[who], jti: String(++count) }, who, audience, expires);

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, issuer);
    const json = (body) => res.setHeader("content-type", "application/json").end(JSON.stringify(body));
    if (url.pathname === "/jwks") return json({ keys: [jwk] });
    if (url.pathname === "/authorize") {
      const code = String(++count);
      codes.set(code, { role, nonce: url.searchParams.get("nonce"), client: url.searchParams.get("client_id") });
      const back = new URL(url.searchParams.get("redirect_uri"));
      back.searchParams.set("code", code);
      back.searchParams.set("state", url.searchParams.get("state"));
      return res.writeHead(302, { location: back.href }).end();
    }
    if (url.pathname === "/token") {
      let body = "";
      for await (const chunk of req) body += chunk;
      const { role: who, nonce, client } = codes.get(new URLSearchParams(body).get("code"));
      const claims = { "https://rapidoc/roles": [who], email: `${who}@example.com`, name: who, ...(nonce && { nonce }) };
      return json({
        token_type: "Bearer",
        expires_in: 3600,
        id_token: await sign(claims, who, client),
        access_token: await tokenFor(who),
      });
    }
    json({
      issuer,
      jwks_uri: `${issuer}jwks`,
      authorization_endpoint: `${issuer}authorize`,
      token_endpoint: `${issuer}token`,
      end_session_endpoint: `${issuer}logout`,
      response_types_supported: ["code"],
      subject_types_supported: ["public"],
      id_token_signing_alg_values_supported: ["RS256"],
      code_challenge_methods_supported: ["S256"],
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const issuer = `http://localhost:${server.address().port}/`;
  return {
    issuer,
    tokenFor,
    signInAs: (who) => (role = who),
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}
