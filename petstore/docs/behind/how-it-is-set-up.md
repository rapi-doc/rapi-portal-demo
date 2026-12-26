---
title: How it is set up
description: Where the data comes from, where the users live, and what we set in the config.
---

A portal connects three things you mostly have already:

| Part | In this demo | In yours |
| :--- | :--- | :--- |
| **Data** | A small API of our own, and RapiMock for the Billing API | Your APIs, or RapiMock until they exist |
| **Users and roles** | Auth0 | Your own identity provider |
| **Portal** | One config file and a stylesheet | The same |

## Where the data comes from

**Our own API** answers for the store, the appointments, the clinic and the shelters. It is [a few hundred lines](https://github.com/rapi-doc/rapi-portal-demo/tree/main/petstore/backend) and keeps everything in memory, so you can change what you like:

- **Signed in**, you get your own copy of the data. It is deleted after an hour without use, or at once with [Reset my data](/apis/petstore/demo/).
- **Not signed in**, everyone shares one copy, where only orders can change. It starts over every hour.

**RapiMock: the Billing API has no code.** [RapiMock](https://mock.rapidocui.com) reads its OpenAPI spec, makes up the invoices and still checks who may call it. Do the same with an API you haven't built yet: publish its docs with a **Try** that works, and get feedback before you write the code.

**See it:** [find a pet](/docs/store/find-a-pet/) without an account. For the Billing API, [sign in](/docs/sign-in-as/) as the store manager and [list the invoices](/apis/billing/invoices/).

## Where the users and roles live

In your identity provider, never in the portal. This demo uses Auth0. In your company it is whatever you sign in with today: Okta, Microsoft Entra ID, Keycloak or any other OpenID Connect provider.

The portal keeps no list of users and never sees a password. It only knows where to send people:

```yaml title="rapidoc.config.yaml"
auth:
  issuer: https://rapidocui.us.auth0.com/
```

Put your provider's address there instead. People then use the account they already have, and someone who leaves the company loses the portal with it. That is **single sign-on**.

Roles come from the same place. The provider says "this is a vet", and the portal decides which pages a vet may read.

**See it:** [How access works](/docs/behind/how-access-works/) follows one request from sign-in to answer.

## What we set in the config

The rest is one file, [`rapidoc.config.yaml`](https://github.com/rapi-doc/rapi-portal-demo/blob/main/petstore/rapidoc.config.yaml). These are the decisions behind it.

### Anyone can look around first

A visitor who meets a sign-in page leaves. So the portal is public, and rules protect parts of it:

```yaml title="rapidoc.config.yaml"
access:
  default: public
```

**See it:** the [Petstore API](/apis/petstore/) opens without an account. The others show a lock, so readers know there is more.

### Call your APIs from the portal, without copying a token

You sign in to the portal once, and **Try** and **Run workflow** send that sign-in's token:

```yaml title="rapidoc.config.yaml"
  audience: https://api.rapidocui.com
  tryIt: true
```

Both go under `auth`. `audience` tells Auth0 which API the token is for. Without it, Auth0 returns a token our API can't check.

**See it:** [sign in](/docs/sign-in-as/) and open any API. The authentication panel says whose sign-in it uses.

### Two versions side by side

Version 1 still has users, so its docs stay. They are one click away, and marked:

```yaml title="rapidoc.config.yaml"
    versions:
      - spec: ./specs/appointments/v2.yaml
        version: v2
        label: v2 (current)
      - spec: ./specs/appointments/v1.yaml
        version: v1
        label: v1 (deprecated)
```

The first one is the default. **See it:** the version menu of the [Appointments API](/apis/appointments/).

### Workflows that run in the portal

Reference pages explain one call. Booking takes three, in two APIs. We describe such a task once, as an Arazzo file:

```yaml title="rapidoc.config.yaml"
workflows:
  - file: ./workflows/order-a-pet.arazzo.yaml
  - file: ./workflows/book-a-checkup.arazzo.yaml
```

One tag puts it on a page as a diagram. The diagram plays by itself, every branch included, without sending a request. **Run workflow** then makes the calls:

- **With the real API**, as in this demo: it calls the first server in each OpenAPI spec.
- **With a mock server:** put [RapiMock](https://portal.rapidocui.com/docs/configuration/workflows/#run-against-the-mock) first in that list, and it runs before the API exists.

The same file is a test that runs on every change, and a tool for AI agents at `/mcp`.

**See it:** [Order a pet](/docs/store/order-a-pet/) works without an account. [Book a check-up](/docs/clinic/book-a-checkup/) needs one.

### A look of its own

An accent color and a stylesheet:

```yaml title="rapidoc.config.yaml"
theme:
  primary: "#8fa083"
  mode: auto
  css: ./theme.css
```

The stylesheet gives each part of the portal its colors, in light and in dark. The footer you see in light:

```css title="theme.css"
  --portal-footer-bg: #93a67f;
  --portal-footer-fg: #1f2a19;
  --portal-footer-border: #7d916a;
```

**See it:** switch between light and dark at the top of the page, then read [`theme.css`](https://github.com/rapi-doc/rapi-portal-demo/blob/main/petstore/theme.css).

## What we left alone

Search, dark mode, `llms.txt`, the page as Markdown and an **Edit page** link need no more than a line, or nothing. The [feature tour](/docs/behind/feature-tour/) has them all.
