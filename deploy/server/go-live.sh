#!/usr/bin/env bash
# Run once, as root on the demo server: replaces Rapid Parcels with the Petstore. It builds everything first,
# so a failure there leaves Rapid Parcels running. Before it: petstore/auth0-setup.md, and the domain
# petstore.rapidocui.com (deploy/server/README.md, "Going live").
#
# The client secret and the session key stay on the server: they are copied from parcels.env to petstore.env.
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo "Run this as root." >&2; exit 1; }
cd /srv/rapidoc-demo

if ! getent ahosts petstore.rapidocui.com >/dev/null; then
  echo "petstore.rapidocui.com has no DNS record yet, so Caddy could not get its certificate." >&2
  exit 1
fi

runuser -u deploy -- git fetch --quiet origin main
runuser -u deploy -- git reset --quiet --hard origin/main
runuser -u deploy -- bash deploy/server/build.sh

umask 027
sed 's#^RAPIDOC_PUBLIC_URL=.*#RAPIDOC_PUBLIC_URL=https://petstore.rapidocui.com#' \
  /etc/rapidoc-demo/parcels.env > /etc/rapidoc-demo/petstore.env
grep -q '^RAPIDOC_PUBLIC_URL=https://petstore.rapidocui.com$' /etc/rapidoc-demo/petstore.env
{ grep '^RAPIDOC_MOCK_' /etc/rapidoc-demo/mock.env; echo PORT=4010; } > /etc/rapidoc-demo/petstore-api.env
chgrp deploy /etc/rapidoc-demo/petstore.env /etc/rapidoc-demo/petstore-api.env

backup=/root/before-petstore
mkdir -p "$backup"
cp -a /etc/caddy/sites /etc/sudoers.d/rapidoc-demo "$backup/"
visudo --check --quiet --file=deploy/server/sudoers
install -m 440 deploy/server/sudoers /etc/sudoers.d/rapidoc-demo
install -m 644 deploy/server/systemd/*.service /etc/systemd/system/
systemctl daemon-reload

# The new services use the ports of the old ones
systemctl disable --now rapid-parcels.service rapidoc-mock.service
systemctl enable --now petstore-api.service petstore.service
install -m 644 deploy/server/caddy/*.caddy /etc/caddy/sites/
caddy validate --config /etc/caddy/Caddyfile >/dev/null
systemctl reload caddy

sleep 5
curl --fail --silent --show-error --output /dev/null http://127.0.0.1:4010/petstore/pet/1
curl --fail --silent --show-error --output /dev/null http://127.0.0.1:8090/
echo "The Petstore is live: https://petstore.rapidocui.com"
echo "The earlier Caddy and sudo settings are in $backup."
