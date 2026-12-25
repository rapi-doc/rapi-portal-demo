---
title: Errors
description: What the APIs answer when something is wrong, and what to do.
---

An error is a JSON object with a `title`, the `status` and often a `detail` that says what to do:

```json
{
  "title": "Biscuit is pending",
  "status": 409,
  "detail": "Find another pet that is available."
}
```

| Status | Means | Do this |
| :--- | :--- | :--- |
| `400` | The request doesn't match the spec | Read `detail`: it names the field |
| `401` | Not signed in, or the token has expired | Sign in again |
| `403` | Signed in, without the permission | `detail` names it; [another account](/docs/sign-in-as/) may have it |
| `404` | Nothing has that ID | List first, then use an ID from the list |
| `409` | Someone was faster | List again and take the next one |
| `413` | The upload is over 1 MB | Send a smaller image |
| `429` | Your copy of the data is full | Call [Reset my data](/apis/petstore/demo/) |
