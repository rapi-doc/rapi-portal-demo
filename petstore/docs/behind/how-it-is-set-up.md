---
title: How it is set up
description: The config of this portal, one decision at a time.
---

Everything here comes from one file, [`rapidoc.config.yaml`](https://github.com/rapi-doc/rapi-portal-demo/blob/main/petstore/rapidoc.config.yaml). For each part: what we wanted, what we set, and where you can see it.

## Anyone can look around first

A visitor who meets a sign-in page leaves. So the portal is public, and rules protect parts of it:

```yaml
access:
  default: public
```

**See it:** the [Petstore API](/apis/petstore/) opens without an account. The others show a lock, so readers know there is more.

## Try works without copying a token

You sign in to the portal once, and **Try** and **Run workflow** send that sign-in's token:

```yaml
  audience: https://api.rapidocui.com
  tryIt: true
```

`audience` tells Auth0 which API the token is for. Without it, Auth0 returns a token our API can't check.

**See it:** [sign in](/docs/sign-in-as/) and open any API. The authentication panel says whose sign-in it uses.

## Two versions side by side

Version 1 still has users, so its docs stay. They are one click away, and marked:

```yaml
    versions:
      - spec: ./specs/appointments/v2.yaml
        version: v2
        label: v2 (current)
      - spec: ./specs/appointments/v1.yaml
        version: v1
        label: v1 (deprecated)
```

The first one is the default. **See it:** the version menu of the [Appointments API](/apis/appointments/).

## Workflows that run in a guide

Reference pages explain one call. Booking takes three, in two APIs. We describe that once, as an Arazzo file:

```yaml
workflows:
  - file: ./workflows/order-a-pet.arazzo.yaml
```

A guide draws it with one tag. The same file is a test that runs on every change, and a tool for AI agents at `/mcp`.

**See it:** [Order a pet](/docs/store/order-a-pet/).

## What we left alone

Search, dark mode, `llms.txt`, the page as Markdown and an **Edit page** link need no more than a line, or nothing. The [feature tour](/docs/behind/feature-tour/) has them all.
