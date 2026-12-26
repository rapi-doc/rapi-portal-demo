---
title: Run it yourself
description: Start a portal from your own specs, or run this demo with your own identity provider.
---

You need Node.js 22.12 or newer.

## Start from your own specs

```sh
npm create rapidoc@latest
```

It creates a portal from your OpenAPI files. The [RapiDoc Portal docs](https://portal.rapidocui.com/docs/getting-started/quickstart/) take it from there.

## Run this demo

### 1. Clone and start the API

```sh
git clone https://github.com/rapi-doc/rapi-portal-demo
cd rapi-portal-demo
npm ci --prefix deploy
npm ci --prefix petstore/backend
node petstore/backend/server.js
```

The API is on `http://localhost:4010`. In an API's page, pick the server **On your computer**.

### 2. Start the portal

In a second terminal:

```sh
deploy/node_modules/.bin/rapidoc dev petstore
```

The dev server shows every page: it doesn't ask anyone to sign in.

### 3. Add your own sign-in

[auth0-setup.md](https://github.com/rapi-doc/rapi-portal-demo/blob/main/petstore/auth0-setup.md) is the checklist we used. Okta, Microsoft Entra ID, Keycloak and any other OpenID Connect provider work too: [Identity providers](https://portal.rapidocui.com/docs/access/providers/).

Put your provider's address in `auth.issuer`, copy `petstore/.env.example` to `petstore/.env` and fill it in. Then build, and serve with sign-in:

```sh
deploy/node_modules/.bin/rapidoc build petstore
node --env-file=petstore/.env deploy/node_modules/.bin/rapidoc serve petstore/dist --port 8090
```
