---
title: How it is set up
description: Where the content, the data and the users come from, and what we set in the config.
---

A portal connects three things you mostly have already:

| Part | What it does | In this demo | In yours |
| :--- | :--- | :--- | :--- |
| **Documentation** | What people read | Markdown, Markdoc, OpenAPI specs and Arazzo workflows | Your own files, in the same formats |
| **APIs** | What answers when they call an API | A small API of our own, and RapiMock for the Billing API | Your APIs, or RapiMock until they exist |
| **Users and roles** | Who may read a page or call an API | Auth0 | Your own identity provider |

One config file and a stylesheet bring them together.

## Where the content and data come from

### Content: files in folders

- **`docs/`** has the guides, in Markdown or Markdoc
- **`specs/`** has the OpenAPI specs, for the API reference
- **`workflows/`** has the Arazzo files, for the diagrams you can run

Subfolders group the guides: `docs/store/`, `docs/clinic/`, `docs/staff/`. A page's address follows its folder, so one access rule can protect a whole group.

**Markdoc** is Markdown with tags. One line puts a call that readers can try in the middle of a guide:

```markdoc title="docs/store/order-a-pet.mdoc"
{% api-operation api-id="petstore" path="/store/order" method="post" title="Order a pet" /%}
```

[Other tags](https://portal.rapidocui.com/docs/writing/markdoc/) add workflows, steps and tabs. Calls are drawn by RapiDoc Mini, workflows by RapiFlow.

**See it:** [Order a pet](/docs/store/order-a-pet/) explains a task and lets you do it on the same page.

### Data: a real API or a mock

**Our own API** answers for the store, the appointments, the clinic and the shelters. It is [a few hundred lines](https://github.com/rapi-doc/rapi-portal-demo/tree/main/petstore/backend) and keeps everything in memory, so you can change what you like:

- **Signed in**, you get your own copy of the data. It is deleted after an hour without use, or at once with [Reset my data](/apis/petstore/demo/).
- **Not signed in**, everyone shares one copy, where only orders can change. It starts over every hour.

**RapiMock: the Billing API has no code.** [RapiMock](https://mock.rapidocui.com) reads its OpenAPI spec, makes up the invoices and still checks who may call it. Do the same with an API you haven't built yet: publish its docs with a **Try** that works, and get feedback before you write the code. Run `rapidoc mock` and list it as a server in the spec: [Mock server](https://portal.rapidocui.com/docs/tools/mock-server/) shows how.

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

### Theming

We changed:

- **Colors:** forest green on cream for the light theme, sage on brown for the dark theme
- **Logo:** one for each theme, and a tinted pair for the footer
- **Footer:** its own greens, a strip of grass on top and one line of [links](https://portal.rapidocui.com/docs/configuration/footer/)
- **Home page:** a single screen with our own picture, from [one Markdown file](https://github.com/rapi-doc/rapi-portal-demo/blob/main/petstore/docs/index.mdoc) ([how to write one](https://portal.rapidocui.com/docs/writing/markdown/))

Images go in the `public/` folder. The **logo** is set in the config under `site`, one file for each theme:

```yaml title="rapidoc.config.yaml"
  logo:
    src: { light: /logo-light.svg, dark: /logo-dark.svg }
```

So are the **accent color** and the stylesheet:

```yaml title="rapidoc.config.yaml"
theme:
  primary: "#8fa083"
  mode: auto
  css: ./theme.css
```

The stylesheet does the rest. The **footer's colors** are three variables, here for the light theme:

```css title="theme.css"
  --portal-footer-bg: #93a67f;
  --portal-footer-fg: #1f2a19;
  --portal-footer-border: #7d916a;
```

The **grass** is an image that repeats along the top of the footer:

```css title="theme.css"
[data-portal-region="footer"] {
  position: relative;
  margin-top: 5.25rem;
  border-top: 0;

  &::before {
    content: "";
    position: absolute;
    inset: auto 0 calc(100% - 1px);
    height: 84px;
    background: url("/grass-light.svg") 45% 100% / 1600px 84px repeat-x;
    pointer-events: none;
  }
}
```

**See it:** switch between light and dark at the top of the page, then read [`theme.css`](https://github.com/rapi-doc/rapi-portal-demo/blob/main/petstore/theme.css).

### Call your APIs from the portal, without copying a token

You sign in to the portal once, and **Try** and **Run workflow** send that sign-in's token:

```yaml title="rapidoc.config.yaml"
  audience: https://api.rapidocui.com
  tryIt: true
```

Both go under `auth`. `audience` tells Auth0 which API the token is for. Without it, Auth0 returns a token our API can't check. Other providers do this [in their own way](https://portal.rapidocui.com/docs/access/providers/#audience-for-try).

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

### Animate and run workflows from the portal

An API reference doesn't say which calls a task needs, or in what order. To book a check-up, you need three, listed in two different API references:

1. Find your pet, in the Clinic API
2. Find a free slot, in the Appointments API
3. Book it, also in the Appointments API, with the pet and the slot from the first two calls

An Arazzo file writes that down, with what each call passes to the next. Arazzo is the standard format for API workflows. List your files in the config:

```yaml title="rapidoc.config.yaml"
workflows:
  - file: ./workflows/order-a-pet.arazzo.yaml
  - file: ./workflows/book-a-checkup.arazzo.yaml
```

Then one [tag](https://portal.rapidocui.com/docs/writing/markdoc/#workflow) puts it on a page:

```markdoc
{% workflow arazzo-id="order-a-pet" workflow-id="orderPet" view="minimal" animate="tour" /%}
```

With `animate`, the diagram plays by itself, every branch included, without sending a request. **Run workflow** then makes the calls:

- **With the real API**, as in this demo: it calls the first server in each OpenAPI spec.
- **With a mock server:** put [RapiMock](https://portal.rapidocui.com/docs/configuration/workflows/#run-against-the-mock) first in that list, and it runs before the API exists.

The same file is a test that runs on every change, and a tool for AI agents at `/mcp`, through the Model Context Protocol. [Connect an agent](https://portal.rapidocui.com/docs/tools/mcp-server/#connect-an-agent) shows how to add it to yours.

**See it:** [Order a pet](/docs/store/order-a-pet/) works without an account. [Book a check-up](/docs/clinic/book-a-checkup/) needs one.

## What we left at the defaults

These work without any setting:

- **Search**, which hides what a reader can't open
- **A light and dark switch**
- **Copy page**, which copies a page as Markdown for an AI tool
- **`llms.txt`** and the **`/mcp`** tools, for AI agents

The [feature list](/docs/behind/feature-tour/) shows where to find them.
