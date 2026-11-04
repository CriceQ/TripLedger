#!/usr/bin/env bash
# 用途：upsert 超管，若还没有 expenses 集合则创建，并把 users 规则改成可注册、仅本人可读写。
# 前置环境变量：PB_ADMIN_EMAIL、PB_ADMIN_PASS（必填）。PocketBase 需已在本机 127.0.0.1:8090 监听。
# 危险操作：会修改超管密码；expenses 已存在则跳过，但 users 的 create/list/view/update/delete 每次都会被覆盖。
# 已收紧过用户规则的库不要重跑。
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
# Why: 没有 token 就不能改集合，继续执行只会打出未授权请求。
if [ -z "$TOKEN" ]; then
  echo "failed to get admin token" >&2
  echo "$AUTH" >&2
  exit 1
fi
echo "AUTH_OK"

EXISTING=$(curl -fsS -H "Authorization: $TOKEN" "$BASE/api/collections" || true)
# Why: 集合已存在则不重建，避免覆盖线上字段和规则。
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

# Why: 空 createRule 允许自助注册，list/view 收成仅本人，避免新库把用户列表公开。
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
