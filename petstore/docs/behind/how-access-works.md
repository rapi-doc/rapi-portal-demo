---
title: How access works
description: One request, from sign-in to 403, and who decides at each step.
---

A pet owner and a vet both open [Add a vaccination](/apis/clinic/vaccinations/) and press **Try**. It works for the vet, but not for the owner. Three checks decide that:

| Check | Who decides | Pet owner | Vet |
| :--- | :--- | :--- | :--- |
| 1. Who are you? | Your identity provider (here Auth0) | Signed in | Signed in |
| 2. May you **read the docs** of the Clinic API? | The portal, based on your **role** | Yes | Yes |
| 3. May you **call** the operation "Add a vaccination"? | The API, based on your **permissions** | **No** (`403`): the Pet owner role doesn't have `write:records` | **Yes** (`201`): the Vet role has `write:records` |

## 1. Who are you?

You sign in once, and the identity provider returns two tokens, each for a different reader:

| | ID token | Access token |
| :--- | :--- | :--- |
| **Read by** | The portal | The API |
| **Says** | Your role, such as `vet` | Your permissions, such as `write:records` |
| **Decides** | Which pages you may open | Which calls you may make |

The portal needs to know where to send you, and where to find the roles:

```yaml title="rapidoc.config.yaml"
auth:
  issuer: https://rapidocui.us.auth0.com/
  claims:
    groups: https://rapidoc/roles
```

`claims.groups` names the part of the ID token that holds the roles. Some providers need a setting before they send them: [Groups](https://portal.rapidocui.com/docs/access/providers/#groups) has the steps for Auth0, Okta and others.

## 2. May you read the docs?

Each rule lists the roles that may open a part of the portal. The config calls them `groups`. This is the rule for the Clinic API:

```yaml title="rapidoc.config.yaml"
    - path: /apis/clinic/**
      allow: { groups: [pet-owner, vet, reviewer, store-manager] }
```

The portal's server checks your role against the rules before it sends a page, a spec or a search result. A page without a rule is public. For a pet owner:

| Page | Roles in its rule | Pet owner is one? | Result |
| :--- | :--- | :--- | :--- |
| Petstore API | No rule | Doesn't matter | Opens for everyone |
| Clinic API | Pet owner, Vet, Reviewer, Store manager | Yes | Opens |
| Billing API | Reviewer, Store manager | No | Stays locked |

Someone who isn't signed in is sent to the sign-in page first. To let a new role in, add its name to the rule.

## 3. May you call the operation?

The spec says what the operation needs:

```yaml title="specs/clinic.yaml"
      security:
        - oauth2: [write:records]
```

The API looks for `write:records` in your access token. The identity provider put it there for the Vet role and not for the Pet owner role. The portal has no say in this.

To let pet owners add vaccinations too, give their role `write:records` in your identity provider. Nothing changes in the portal.

## Who may do what

| | Visitor | Pet owner | Vet | Shelter partner | Reviewer | Store manager |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Petstore** | browse, order | browse, order | browse, order | all | browse, order | all |
| **Appointments** | locked | all | all | locked | read only | all |
| **Clinic** | locked | read data | all | locked | read only | all |
| **Shelters** | locked | locked | locked | all | read only | all |
| **Billing** | locked | locked | locked | locked | read only | all |
| **Staff guides** | locked | locked | all but one | locked | open | open |
| **Partner guides** | locked | locked | locked | open | open | open |

"Read data" means the calls that change nothing. "Read only" means the docs: every call that needs a permission gets `403`. The one staff guide vets can't open is Adopt and vaccinate.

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
