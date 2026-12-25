#!/usr/bin/env bash
# Builds and restarts the Petstore demo on its server (petstore.rapidocui.com, mockdemo.rapidocui.com).
# Runs on the server as the `deploy` user, from the checkout in /srv/rapidoc-demo, after that checkout was
# moved to the commit being deployed (see deploy/server/README.md). Not for a developer machine.
set -euo pipefail
cd "$(dirname "$0")/../.."

echo "Deploying $(git log --oneline -1)"
bash deploy/server/build.sh

# The deploy user may restart these two services and nothing else (/etc/sudoers.d/rapidoc-demo)
sudo -n /usr/bin/systemctl restart petstore-api.service
sudo -n /usr/bin/systemctl restart petstore.service

sleep 3
curl --fail --silent --show-error --output /dev/null http://127.0.0.1:4010/petstore/pet/1
curl --fail --silent --show-error --output /dev/null http://127.0.0.1:8090/
echo "Both services answer."
