# Petstore

A pet store that also runs a clinic: a RapiDoc portal with sign-in, five roles, five APIs, three workflows and an API that answers. The portal explains itself under **Behind this demo** (`docs/behind/`).

```text
petstore/
├── rapidoc.config.yaml   # the portal: navigation, APIs, sign-in, access rules
├── docs/                 # guides; clinic/, staff/ and partners/ are protected
├── specs/                # five APIs; they decide the backend's paths, checks and permissions too
├── workflows/            # three Arazzo files: drawn in guides, run as tests, offered to AI agents
├── backend/              # the API behind Try: data in memory, a private copy per sign-in
├── tests/                # npm test
└── auth0-setup.md        # permissions, roles and test accounts
```

## Run it

```bash
npm ci --prefix ../deploy && npm ci --prefix backend
npm run backend     # the API on http://localhost:4010
npm run dev         # the portal on http://localhost:4321, with every page open
npm test            # the backend, the workflows, the access rules, the links
```

`npm run dev`, `build` and `serve` use the RapiDoc checkout next to this repository (`../../rapidoc`); `npm test` uses the published packages in `../deploy` (`RAPIDOC_CLI=<path>` for another).

For sign-in, copy `.env.example` to `.env`, fill it in, then `npm run build` and `npm run serve`: http://localhost:8090.

## The backend

- **The specs are in charge.** `backend/app.js` reads each operation's path, parameters, body and permission from `specs/`. An operation without a handler, or a handler's answer that doesn't fit the spec, fails a test.
- **Data is in memory.** Visitors share one copy, where only orders can be written, and which starts over every hour. Each sign-in has a copy of its own, deleted after an hour without use. `backend/store.js` has the limits.
- **Uploads are checked and thrown away**, and it never calls an address someone typed.
- **Billing has no code.** RapiMock answers it from its spec. RapiMock's control pages can't be reached.

## Hosting

[`../deploy/server/README.md`](../deploy/server/README.md).
