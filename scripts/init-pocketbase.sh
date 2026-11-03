#!/usr/bin/env bash
set -euo pipefail

EMAIL="${PB_ADMIN_EMAIL:?}"
PASS="${PB_ADMIN_PASS:?}"
BASE="http://127.0.0.1:8090"

cd /opt/pocketbase
./pocketbase superuser upsert "$EMAIL" "$PASS"
echo "SUPERUSER_OK"

AUTH=$(curl -fsS -X POST "$BASE/api/collections/_superusers/auth-with-password" \
  -H 'Content-Type: application/json' \
  -d "{\"identity\":\"$EMAIL\",\"password\":\"$PASS\"}")
TOKEN=$(printf '%s' "$AUTH" | sed -n 's/.*"token":"\([^"]*\)".*/\1/p')
if [ -z "$TOKEN" ]; then
  echo "failed to get admin token" >&2
  echo "$AUTH" >&2
  exit 1
fi
echo "AUTH_OK"

EXISTING=$(curl -fsS -H "Authorization: $TOKEN" "$BASE/api/collections" || true)
if printf '%s' "$EXISTING" | grep -q '"name":"expenses"'; then
  echo "expenses collection already exists"
else
  curl -fsS -X POST "$BASE/api/collections" \
    -H "Authorization: $TOKEN" \
    -H 'Content-Type: application/json' \
    -d '{
      "name": "expenses",
      "type": "base",
      "listRule": "@request.auth.id != \"\"",
      "viewRule": "@request.auth.id != \"\"",
      "createRule": "@request.auth.id != \"\"",
      "updateRule": "@request.auth.id != \"\"",
      "deleteRule": "@request.auth.id != \"\"",
      "fields": [
        {"name": "date", "type": "text", "required": true},
        {"name": "time", "type": "text", "required": false},
        {"name": "location", "type": "text", "required": false},
        {"name": "category", "type": "text", "required": true},
        {"name": "item", "type": "text", "required": true},
        {"name": "amount", "type": "number", "required": true, "min": 0},
        {"name": "currency", "type": "text", "required": true},
        {"name": "paymentMethod", "type": "text", "required": false},
        {"name": "receipt", "type": "text", "required": false},
        {"name": "note", "type": "text", "required": false},
        {"name": "tripName", "type": "text", "required": true}
      ]
    }' >/tmp/pb-expenses-create.json
  echo "EXPENSES_CREATED"
fi

# Allow authenticated users to register (email/password) for couple sharing
USERS=$(curl -fsS -H "Authorization: $TOKEN" "$BASE/api/collections/users")
curl -fsS -X PATCH "$BASE/api/collections/users" \
  -H "Authorization: $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{
    "createRule": "",
    "listRule": "id = @request.auth.id",
    "viewRule": "id = @request.auth.id",
    "updateRule": "id = @request.auth.id",
    "deleteRule": "id = @request.auth.id"
  }' >/tmp/pb-users-patch.json
echo "USERS_RULES_OK"

curl -fsS -H "Authorization: $TOKEN" "$BASE/api/collections/expenses" | head -c 400
echo
echo "INIT_OK"
