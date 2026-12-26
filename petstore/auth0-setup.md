# Auth0 setup for the Petstore demo

A checklist for the `rapidocui` Auth0 tenant (`https://rapidocui.us.auth0.com/`). It reuses what the earlier Rapid Parcels demo set up: the API, the application, the default audience and the Action that puts roles in the ID token. It takes about 15 minutes.

- **Roles** go in the ID token, and decide what the portal lets you **read** (`access:` in `rapidoc.config.yaml`).
- **Permissions** go in the access token, and decide what the API lets you **call**.

## 1. Permissions

**Applications → APIs →** the API with the identifier `https://api.rapidocui.com` **→ Permissions.** Add these nine:

| Permission | Description |
| :--- | :--- |
| `write:pets` | Add, change and remove pets |
| `write:users` | Manage the store's users |
| `read:appointments` | See vets, slots and bookings |
| `write:appointments` | Book and cancel |
| `read:records` | See owners, patients and their records |
| `write:records` | Change records |
| `write:listings` | List pets and have them adopted |
| `read:billing` | See invoices |
| `write:billing` | Take payments and refund them |

- [ ] Nine permissions added.
- [ ] On the API's **Settings**: **Enable RBAC** and **Add Permissions in the Access Token** are still on.

## 2. The portal's addresses

**Applications →** the portal's application (`Rapid Parcels Portal`; rename it to `Petstore Portal` if you like) **→ Settings.** Add, and keep what is there:

- [ ] Allowed Callback URLs: `https://petstore.rapidocui.com/_rapidoc/auth/callback`
- [ ] Allowed Logout URLs: `https://petstore.rapidocui.com/`

The `http://localhost:8090` addresses of the earlier demo work for this one too.

## 3. Roles

**User Management → Roles.** Create the five roles, then **Permissions → Add Permissions** on each. `reviewer` exists already and has none, which is right.

| Role | Permissions |
| :--- | :--- |
| `pet-owner` | `read:appointments`, `write:appointments`, `read:records` |
| `vet` | `read:appointments`, `write:appointments`, `read:records`, `write:records` |
| `shelter-partner` | `write:pets`, `write:users`, `write:listings` |
| `reviewer` | *none* |
| `store-manager` | `write:pets`, `write:users`, `read:appointments`, `write:appointments`, `read:records`, `write:records`, `write:listings`, `read:billing`, `write:billing` |

- [ ] Five roles with their permissions.

## 4. Test accounts

**User Management → Users.** One role each. The password is the part of the email before the `@` (`owner`, `vet`, ...). The passwords are published on the portal's sign-in page, so use them nowhere else.

| Account | Role | |
| :--- | :--- | :--- |
| `owner@rapidocui.com` | `pet-owner` | create |
| `vet@rapidocui.com` | `vet` | create |
| `partner@rapidocui.com` | `shelter-partner` | exists; replace its old role |
| `review@rapidocui.com` | `reviewer` | exists |
| `manager@rapidocui.com` | `store-manager` | exists; replace its old role |

- [ ] Five accounts, one role each, with those passwords.
- [ ] The same passwords in the table of `docs/sign-in-as.markdoc`.
- [ ] Visitors can't change it for the others: **Authentication → Database → Username-Password-Authentication → Disable Sign Ups** is on, and `owner@`, `vet@`, `partner@`, `review@` and `manager@` are mailboxes only you can read, because the sign-in page's **Forgot password** sends its link there.

## 5. Check it

- [ ] Sign in as each account, and compare with the table in `docs/behind/how-access-works.md`.
- [ ] As the pet owner, **Add a vaccination** answers `403`; as the vet, `201`.

When Rapid Parcels is off its server, its roles, its nine permissions and the accounts `ship@`, `track@` and `finance@` can go.
