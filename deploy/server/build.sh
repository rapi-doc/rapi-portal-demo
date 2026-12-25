#!/usr/bin/env bash
# Installs the pinned packages and builds the Petstore portal, in the checkout this file is in.
set -euo pipefail
cd "$(dirname "$0")/../.."
if grep -rq PASSWORD_NOT_SET_YET petstore/docs; then
  echo "petstore/docs/sign-in-as.markdoc has no password for the test accounts yet (petstore/auth0-setup.md, step 4)." >&2
  exit 1
fi
npm ci --prefix deploy --no-audit --no-fund
npm ci --prefix petstore/backend --omit=dev --no-audit --no-fund
deploy/node_modules/.bin/rapidoc build petstore
