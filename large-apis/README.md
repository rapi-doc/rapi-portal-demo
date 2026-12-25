# Large APIs

Two of the largest public OpenAPI specs in one RapiDoc portal: GitHub (8.7 MB, 908 operations, 219 webhook events) and Stripe (7.3 MB, 644 operations). It shows how the portal splits a large spec by tag and writes the content into each page, what that gains and what it costs. Live at [demo.rapidocui.com/large-apis](https://demo.rapidocui.com/large-apis/).

An unofficial demo, not affiliated with GitHub or Stripe. **Try** is off, so nobody types a real key into it, and the site asks search engines not to list it (`noindex`), since it is a copy of other companies' docs.

```bash
npm run dev        # needs the RapiDoc checkout, see ../README.md
npm run build
npm run specs      # prepares specs/ from the originals (only when those change)
npm run measure    # measures again and writes data/measurements.json
```

| Path | What |
| :--- | :--- |
| `docs/` | The guides. Their numbers come from `data/figures.js`, never from the text |
| `components/Compare.astro` | The side-by-side comparison, timed in the reader's browser |
| `public/compare/` | The plain component it loads, and `ready.js`: when a page counts as shown and as ready |
| `scripts/prepare-specs.mjs` | Changes only the tags of the originals: see the comment at its top |
| `scripts/measure.mjs` | Builds the portal with other settings and times each in Chrome, with the packages of `../deploy` and the same `ready.js` |
| `data/measurements.json` | The last results. Measure again after a RapiDoc release that changes loading |

## The specs

The originals are the files behind the [performance tests](https://rapidocui.com/tests/performance/) on rapidocui.com: GitHub's REST API (Enterprise Server 3.9) from [github/rest-api-description](https://github.com/github/rest-api-description) and Stripe's from [stripe/openapi](https://github.com/stripe/openapi), both under the MIT License: see [`LICENSE-SPECS.md`](LICENSE-SPECS.md).
