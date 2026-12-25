---
title: Why this demo exists
description: What it shows, what is real and what is made up.
---

Most demo portals have a page, a reference and nothing behind them. The questions you have before you build your own are about the rest: who sees what, what happens when they press **Try**, and how much work it is.

So we built a small store with all of it. Everyone knows the Petstore API, and everyone understands a vet appointment, which leaves your attention for the portal.

| Real | Made up |
| :--- | :--- |
| Sign-in, through Auth0 | The store, its pets and its people |
| Roles that open and close pages | The invoices |
| An API that checks every token and permission | |
| Bookings, orders and records that change when you call | |

**The code is the portal.** It is a folder of Markdown, OpenAPI specs and one config file. The API behind it is a few hundred lines we wrote for this demo, and RapiMock answers for Billing from its spec alone.

Continue with [how it is set up](/docs/behind/how-it-is-set-up/), or go straight to [how access works](/docs/behind/how-access-works/).
