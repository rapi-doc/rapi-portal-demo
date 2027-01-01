---
title: Tune your own portal
description: What to check in RapiDoc Portal for a large OpenAPI spec, and how to measure it.
---

Start with the defaults: this demo runs on them. Then check these four things, in this order.

## 1. Look at your tags

Tags decide what a page is, so they matter more than any setting.

| Your spec | What to do |
| :--- | :--- |
| Has no tags | Add them, or let the portal group operations by path with `generate-missing-tags` |
| Has a tag with over 100 operations | Split it. Group the parts with `x-tagGroups`, so the sidebar stays tidy |
| Has webhooks without tags | Give each event, or each family of events, a tag |

In this demo, only Stripe's spec has no tags, so only that API has the setting:

```yaml title="rapidoc.config.yaml"
apis:
  - id: stripe
    spec: ./specs/stripe.yaml
    rapidoc:
      generate-missing-tags: true
```

Nothing else about the two specs is changed.

## 2. Check that the spec is split

A spec file over 1 MB is split by default, but not when:

- the spec is a URL, or is in several files;
- `render-style` is not `tag`, its default;
- `show-components` or `mcp` is on, since both need the whole API;
- one tag has more than half of the spec.

To find out why yours isn't, set `splitByTag: true`. `rapidoc build` then tells you.

```yaml title="rapidoc.config.yaml"
apis:
  - id: orders
    spec: ./specs/orders.yaml
    splitByTag: true
```

## 3. Read what the build says

`rapidoc build` names the pages that have less than everything in their HTML. To give such a page all of its content, split its tag.

## 4. Watch the size of the site

Every page has the sidebar of the whole API, about 1 MB for one as large as GitHub's, so more tags mean a larger site. Check your host's limit: GitHub Pages allows 1 GB.

## Measure it

1. Build with `rapidoc build`, and serve the `dist/` folder.
2. In Chrome's DevTools, open **Network**, tick **Disable cache** and choose a slower connection. Without that, everything looks fast on your own computer.
3. In **Performance**, record a page load.
4. Change one thing, build again and compare.

Every setting is described in the [RapiDoc Portal docs](https://portal.rapidocui.com/docs/api-reference/reference-pages/#large-specs).
