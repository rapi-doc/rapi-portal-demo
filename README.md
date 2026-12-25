# RapiDoc Portal examples

Example developer portals built with [RapiDoc Portal](https://github.com/rapi-doc/rapi-portal-doc): `@rapidoc/cli`, `@rapidoc/portal`, `@rapidoc/server` and `@rapidoc/mock`. Each folder is a complete portal project; clone the repository, pick one, and run it.

**See them live:** [demo.rapidocui.com](https://demo.rapidocui.com/) lists every example.

| Example | What it shows |
| :--- | :--- |
| [`large-apis/`](large-apis/) | GitHub's and Stripe's APIs, over 7 MB of OpenAPI each: how the portal splits and pre-renders a large spec, with measurements and a side-by-side comparison. |

## Running an example

The examples run the CLI from a checkout of the [RapiDoc monorepo](https://github.com/rapi-doc/RapiDoc) next to this repository (`../rapidoc`), with its `rapidoc` package built (`npm run build:rapidoc` there):

```bash
cd large-apis
npm run dev        # http://localhost:4321
npm run build      # static site in dist/
npm run validate   # checks the specs
```

## Hosting

| What | Where | How |
| :--- | :--- | :--- |
| Landing page (`site/`), `large-apis/` | GitHub Pages at `demo.rapidocui.com` (`site/CNAME`), each portal in its own folder | `.github/workflows/pages.yml` runs `deploy/build-pages.mjs` on every push to `main` |

It builds with the **published** packages pinned in `deploy/package-lock.json`, not the monorepo checkout, so the hosted examples show what users get from npm. To try a newer release, bump the versions in `deploy/package.json` and run `npm install --prefix deploy`.

`deploy/build-pages.mjs` sets each portal's `site.url` to `<Pages URL>/<folder>` for that build only (the path of `site.url` is the portal's base path), so the committed configs and `npm run dev` keep serving at the root. Build the Pages site locally with:

```bash
npm ci --prefix deploy
node deploy/build-pages.mjs     # into _site/
```

## Layout

```text
large-apis/       rapidoc.config.yaml, docs/, specs/, components/, scripts/, data/measurements.json
site/             the landing page published at the root of GitHub Pages
deploy/           pinned @rapidoc packages and build-pages.mjs, used by the Pages workflow
deploy/server/    notes on the server for demos with sign-in; no example uses it now
```
