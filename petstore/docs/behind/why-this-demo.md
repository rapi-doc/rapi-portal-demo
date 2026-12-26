---
title: Why this demo exists
description: What you can do in it, who can do what, and what it is made of.
---

Most demo portals have a page, a reference and nothing behind them. The questions you have before you build your own are about the rest: who sees what, what happens when they press **Try**, how you make it look like your own, and how much work it is.

So we built one with all of it, for a pet store that also runs a clinic. In short, you can:

- **Buy a pet:** [find one](/docs/store/find-a-pet/) and [order it](/docs/store/order-a-pet/)
- **See a vet:** [book a check-up](/docs/clinic/book-a-checkup/) and get [reminders](/docs/clinic/reminders/)
- **Keep health records:** visits, vaccinations and X-rays
- **Adopt a pet:** partner shelters list them, with photos
- **Handle the money:** invoices, payments and refunds

Anyone can browse the pets and order one. The rest depends on your role, and you can [sign in as](/docs/sign-in-as/) each of these:

| Role | What they can do |
| :--- | :--- |
| **Pet owner** | Book check-ups and read health records |
| **Vet** | The same, and complete visits, add vaccinations and upload X-rays |
| **Shelter partner** | List pets for adoption and update the store's pets |
| **Reviewer** | Read every page, but not call the protected APIs |
| **Store manager** | Everything, including invoices and refunds |

**The code is the portal.** It is a folder of Markdown, OpenAPI specs, one config file and a stylesheet. The API behind it is a few hundred lines we wrote for this demo, and the Billing API has none: RapiMock answers from its OpenAPI spec.

Continue with [how it is set up](/docs/behind/how-it-is-set-up/), or go straight to [how access works](/docs/behind/how-access-works/).
