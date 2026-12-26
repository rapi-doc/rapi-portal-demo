---
title: Feature list
description: Each feature of this portal, where to see it, and the file it comes from.
---

Source links go to the [`petstore/`](https://github.com/rapi-doc/rapi-portal-demo/tree/main/petstore) folder on GitHub.

| Feature | See it | Source |
| :--- | :--- | :--- |
| Live operation in a guide | [Find a pet](/docs/store/find-a-pet/) | [find-a-pet.markdoc](https://github.com/rapi-doc/rapi-portal-demo/blob/main/petstore/docs/store/find-a-pet.markdoc) |
| Workflow across two APIs, with a way back | [Book a check-up](/docs/clinic/book-a-checkup/) | [book-a-checkup.arazzo.yaml](https://github.com/rapi-doc/rapi-portal-demo/blob/main/petstore/workflows/book-a-checkup.arazzo.yaml) |
| Workflow with a branch | [Adopt and vaccinate](/docs/staff/adopt-and-vaccinate/) | [adopt-and-vaccinate.arazzo.yaml](https://github.com/rapi-doc/rapi-portal-demo/blob/main/petstore/workflows/adopt-and-vaccinate.arazzo.yaml) |
| Two versions, webhooks, a stream | [Appointments API](/apis/appointments/) | [appointments/v2.yaml](https://github.com/rapi-doc/rapi-portal-demo/blob/main/petstore/specs/appointments/v2.yaml) |
| Nested tags, one schema for dogs, cats and birds | [Clinic API](/apis/clinic/patients/) | [clinic.yaml](https://github.com/rapi-doc/rapi-portal-demo/blob/main/petstore/specs/clinic.yaml) |
| Key or sign-in, uploads, a callback | [Shelters API](/apis/shelters/) | [shelters.yaml](https://github.com/rapi-doc/rapi-portal-demo/blob/main/petstore/specs/shelters.yaml) |
| Answers made up from schemas by RapiMock | [Billing API](/apis/billing/) | [billing.yaml](https://github.com/rapi-doc/rapi-portal-demo/blob/main/petstore/specs/billing.yaml) |
| Markdown, Markdoc and MDX | [Errors](/docs/errors/), [Quickstart](/docs/quickstart/), [Pet statuses](/docs/store/pet-statuses/) | [docs/](https://github.com/rapi-doc/rapi-portal-demo/tree/main/petstore/docs) |
| Catalog with categories and locks | [API Catalog](/catalog/) | `apis:` in the config |
| Search that hides what you can't read | Search for "parvo" signed out, then as the vet | `access:` in the config |
| Light and dark | The switch at the top of every page | On by default |
| A page as Markdown | **Copy page**, next to the title of any guide | On by default |
| Pages for AI tools | [llms.txt](/llms.txt) | On by default |
| Tools for AI agents | `/mcp`: pick **Connect an AI agent** in the menu under your name ([how](https://portal.rapidocui.com/docs/tools/mcp-server/#connect-an-agent)) | On by default |
