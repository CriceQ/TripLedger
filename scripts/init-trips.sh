#!/usr/bin/env bash
set -euo pipefail

EMAIL="${PB_ADMIN_EMAIL:?}"
PASS="${PB_ADMIN_PASS:?}"
BASE="http://127.0.0.1:8090"

AUTH=$(curl -fsS -X POST "$BASE/api/collections/_superusers/auth-with-password" \
  -H 'Content-Type: application/json' \
  -d "{\"identity\":\"$EMAIL\",\"password\":\"$PASS\"}")
TOKEN=$(printf '%s' "$AUTH" | sed -n 's/.*"token":"\([^"]*\)".*/\1/p')
if [ -z "$TOKEN" ]; then
  echo "failed to get admin token" >&2
  echo "$AUTH" >&2
  exit 1
fi

EXISTING=$(curl -fsS -H "Authorization: $TOKEN" "$BASE/api/collections")
if printf '%s' "$EXISTING" | grep -q '"name":"trips"'; then
  echo "trips collection already exists"
else
  curl -fsS -X POST "$BASE/api/collections" \
    -H "Authorization: $TOKEN" \
    -H 'Content-Type: application/json' \
    -d '{
      "name": "trips",
      "type": "base",
      "listRule": "@request.auth.id != \"\"",
      "viewRule": "@request.auth.id != \"\"",
      "createRule": "@request.auth.id != \"\"",
      "updateRule": "@request.auth.id != \"\"",
      "deleteRule": "@request.auth.id != \"\"",
      "fields": [
        {"name": "name", "type": "text", "required": true, "unique": true}
      ]
    }' >/tmp/pb-trips-create.json
  echo "TRIPS_CREATED"
fi

curl -fsS -H "Authorization: $TOKEN" "$BASE/api/collections/trips" | head -c 500
echo
echo "TRIPS_INIT_OK"
