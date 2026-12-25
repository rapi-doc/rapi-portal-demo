---
title: Tune your own portal
description: Which RapiDoc Portal settings to use for a large OpenAPI spec, and how to check that they help.
---

Start with the defaults. They are the settings this demo runs on, and they switch themselves on when a spec is large. Then check these four things, in this order.

## 1. Look at your tags

Tags decide what a page is, so they matter more than any setting.

| Your spec | What to do |
| :--- | :--- |
| Has no tags | Add them, or let the portal group operations by path with `generate-missing-tags` |
| Has a tag with over 100 operations | Split it. Group the parts with `x-tagGroups`, so the sidebar stays tidy |
| Has webhooks without tags | Give each event, or each family of events, a tag |

```yaml title="rapidoc.config.yaml"
rapidoc:
  generate-missing-tags: "true"
```

This demo changes the tags in the specs instead, with [a small script](https://github.com/rapi-doc/rapi-portal-demo/blob/main/large-apis/scripts/prepare-specs.mjs). That gives you control over the names.

## 2. Keep the `tag` style

It is the default. `read` draws the whole API at once, and also turns splitting off.

```yaml title="rapidoc.config.yaml"
rapidoc:
  render-style: tag   # the default
```

## 3. Let the portal split the spec

`splitByTag: auto` splits a spec file over 1 MB. These keep it from doing so:

- the spec is a URL, or is in several files;
- `show-components` or `mcp` is on, since both need the whole API;
- one tag has more than half of the spec.

Set `splitByTag: true` and `rapidoc build` tells you why a spec isn't split.

```yaml title="rapidoc.config.yaml"
apis:
  - id: orders
    spec: ./specs/orders.yaml
    splitByTag: true   # auto (default), true or false
```

## 4. Decide how much goes in the HTML

| `prerender` | Use it when |
| :--- | :--- |
| `auto` (default) | Search engines and AI tools should find your API. Pages stay small enough for them to read to the end |
| `true` | Your own crawler reads pages of any size |
| `false` | The site must be as small as possible, and every reader has JavaScript |

`rapidoc build` names the pages that have less than everything. To give such a page all of its content, split its tag.

## Watch the size of the site

Each of these settings trades disk space for speed. A tag's page also has the sidebar of the whole API, about 1 MB for one as large as GitHub's, so more tags mean a larger site. Check it against your host's limit: GitHub Pages allows 1 GB.

## Measure it

1. Build with `rapidoc build` and serve the `dist/` folder.
2. Open a tag's page in Chrome, and open DevTools.
3. In **Network**, tick **Disable cache** and choose a slower connection. On your own machine without that, every setting looks fast.
4. In **Performance**, record a page load.
5. Change one setting, build again and compare. Load each page a few times and take the middle value.

To measure several settings at once, start from [the script this demo uses](https://github.com/rapi-doc/rapi-portal-demo/blob/main/large-apis/scripts/measure.mjs).

Every setting is described in the [RapiDoc Portal docs](https://portal.rapidocui.com/docs/api-reference/reference-pages/#large-specs).
