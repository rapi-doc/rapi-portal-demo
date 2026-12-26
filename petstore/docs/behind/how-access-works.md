---
title: How access works
description: One request, from sign-in to 403, and who decides at each step.
---

A pet owner and a vet both open [Add a vaccination](/apis/clinic/vaccinations/) and press **Try**. The vet gets `201`, the owner `403`. Three questions were answered on the way, by three different parties:

| Question | Who decides | Set up in | Pet owner | Vet |
| :--- | :--- | :--- | :--- | :--- |
| Who are you? | Auth0 | `auth.issuer` | Signed in | Signed in |
| May you **read** the Clinic API? | The portal | A role in Auth0, and an `access` rule | Yes | Yes |
| May you **call** this operation? | The API | A permission in Auth0, and the scope in the spec | No: `403` | Yes: `201` |

## 1. Who are you?

The portal sends you to Auth0 and gets back two tokens. The **ID token** says who you are and which roles you have. The **access token** is for the API.

```yaml title="rapidoc.config.yaml"
auth:
  issuer: https://rapidocui.us.auth0.com/
  claims:
    groups: https://rapidoc/roles
```

`claims.groups` is where the roles are. Auth0 doesn't send them by itself: a four-line Action adds them.

## 2. May you read it?

The portal's server compares your roles with the rules before it sends a page, a spec or a search result:

```yaml title="rapidoc.config.yaml"
    - path: /apis/clinic/**
      allow: { groups: [pet-owner, vet, reviewer, store-manager] }
```

## 3. May you call it?

The spec says what the operation needs:

```yaml title="specs/clinic.yaml"
      security:
        - oauth2: [write:records]
```

The API looks for `write:records` in your access token. Auth0 put it there for the vet's role and not for the owner's. The portal has no say in this.

## Who may do what

| | Visitor | Pet owner | Vet | Shelter partner | Reviewer | Store manager |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Petstore** | browse, order | browse, order | browse, order | all | browse, order | all |
| **Appointments** | locked | all | all | locked | read only | all |
| **Clinic** | locked | GETs | all | locked | read only | all |
| **Shelters** | locked | locked | locked | all | read only | all |
| **Billing** | locked | locked | locked | locked | read only | all |
| **Staff guides** | locked | locked | read | locked | read | read |
| **Partner guides** | locked | locked | locked | read | read | read |

"Read only" means the docs: every call that needs a permission gets `403`.

## Mistakes to avoid

- **Hiding a page does not protect the API.** Anyone can send a request without your docs. The API has to check permissions itself.
- **`/apis/clinic` is not `/apis/clinic/**`.** The first protects the overview and leaves its tag pages open. `rapidoc build` stops with an error when that happens.
- **The first matching rule wins.** Put the exception above the general rule, as this portal does for one staff guide:

```yaml title="rapidoc.config.yaml"
    - path: /docs/staff/adopt-and-vaccinate # uses the Shelters API, which vets can't read
      allow: { groups: [reviewer, store-manager] }
    - path: /docs/staff/**
      allow: { groups: [vet, reviewer, store-manager] }
```

- **Secrets never go in the config.** It is in your repository. The client secret and the session key are environment variables of the server.
- **Titles are public.** A locked page still shows its name in the menu, so readers know to ask.
