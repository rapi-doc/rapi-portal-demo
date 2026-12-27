# The demo server

The Petstore runs on a managed VPS sponsored by [Simafri](https://www.simafri.com/en/managed-vps/) (Ubuntu 24.04, 2 vCPU, 4 GB): `petstore.rapidocui.com` is the portal with sign-in (`rapidoc serve`), and `mockdemo.rapidocui.com` the API behind its **Try** button (`petstore/backend`). The other example is static and stays on GitHub Pages.

> **Until `go-live.sh` has run**, the server still has the earlier demo, Rapid Parcels.

## Going live

Once, in this order:

1. [ ] `petstore/auth0-setup.md`: permissions, addresses, roles, test accounts, and the password in the sign-in page.
2. [ ] GoDaddy: `petstore` with an A record to `46.105.38.83` and an AAAA record to `2001:41d0:203:e39c::1001`.
3. [ ] Simafri's client area, **Your domains**: add `petstore.rapidocui.com`.
4. [x] `deploy/package.json` has `@rapidoc/portal` 2.3.0 or newer. An older one rejects the config: `auth.picture`, the footer links and the animated workflows are new in 2.3.0.
5. [ ] On `main`, with all of the above:

   ```bash
   ssh -p 23001 root@46.105.38.83 'cd /srv/rapidoc-demo && runuser -u deploy -- git fetch -q origin main && runuser -u deploy -- git show origin/main:deploy/server/go-live.sh > /root/go-live.sh && bash /root/go-live.sh'
   ```

   It builds first and switches last, so a failed build leaves Rapid Parcels running. `parcels.rapidocui.com` then leads to the Petstore.
6. [ ] The repository variable `PETSTORE_LIVE` set to `true`: from then on, a push to `main` deploys.

**Back to Rapid Parcels**, if something is wrong: `systemctl disable --now petstore petstore-api`, `git reset --hard fd162e6` and a build of `rapid-parcels` in the checkout, `systemctl enable --now rapid-parcels rapidoc-mock`, and the Caddy and sudo files from `/root/before-petstore`.

## What is on the server

| Path | What |
| :--- | :--- |
| `/srv/rapidoc-demo` | A checkout of this repository, owned by the `deploy` user |
| `/etc/rapidoc-demo/petstore.env` | The portal's settings: Auth0 client ID and secret, session key, public URL, port 8090. Readable by root and `deploy` only |
| `/etc/rapidoc-demo/petstore-api.env` | Whose tokens the API accepts (public values), and its port, 4010 |
| `/etc/systemd/system/petstore.service`, `petstore-api.service` | The two services, on 127.0.0.1; copies of `systemd/` here |
| `/etc/caddy/Caddyfile`, `/etc/caddy/sites/` | Caddy: HTTPS and Let's Encrypt certificates, one file per domain; copies of `caddy/` here |
| `/usr/local/bin/rapidoc-demo-deploy` | What a deploy runs (below) |
| `/etc/sudoers.d/rapidoc-demo` | Lets `deploy` restart and inspect the two services, nothing else; a copy of `sudoers` here |

The firewall (ufw) allows SSH, 80 and 443; SSH takes keys only. Simafri's front end forwards port 23001 to the server's SSH.

## Deploys

`.github/workflows/deploy-server.yml` runs on a push to `main` that touches `petstore/` or `deploy/`. It connects as `deploy` with the key in the repository secret `DEPLOY_SSH_KEY`. On the server that key is tied to one command (`command=` in `~deploy/.ssh/authorized_keys`): `/usr/local/bin/rapidoc-demo-deploy` moves the checkout to the pushed commit, which must be on `origin/main`, and runs `deploy/server/deploy.sh`. The key cannot open a shell or run anything else. `known_hosts` here is the server's host key, which the workflow requires.

To deploy by hand: Actions → Deploy Petstore → Run workflow.

## By hand, as an administrator

```bash
ssh -p 23001 root@46.105.38.83
systemctl status petstore petstore-api caddy
journalctl -u petstore-api -n 50
```

- **Change a secret**: edit `/etc/rapidoc-demo/petstore.env`, then `systemctl restart petstore`.
- **Clear everyone's data**: `systemctl restart petstore-api`.
- **Another Node.js version**: the NodeSource package `nodejs` (`/etc/apt/sources.list.d/nodesource.list`).
