#!/bin/bash
# 将现网从 /opt/tripledger + /opt/pocketbase/pb_data 迁到标准路径 /opt/TripLedger
# 在服务器上以 root 执行：bash migrate-to-opt-TripLedger.sh
set -euo pipefail

OLD_CODE="${OLD_CODE:-/opt/tripledger}"
OLD_DATA="${OLD_DATA:-/opt/pocketbase/pb_data}"
NEW_ROOT="/opt/TripLedger"
NEW_DATA="${NEW_ROOT}/pb_data"
REPO_URL="${REPO_URL:-https://gitee.com/PencilSilent/trip-ledger.git}"

echo "==> stop old container"
docker stop tripledger 2>/dev/null || true
docker rm tripledger 2>/dev/null || true

echo "==> create ${NEW_ROOT}"
mkdir -p "${NEW_DATA}"

if [ ! -d "${NEW_ROOT}/.git" ]; then
  if [ -d "${OLD_CODE}" ] && [ -f "${OLD_CODE}/package.json" ]; then
    echo "==> copy code tree from ${OLD_CODE} (will git fetch next)"
    # 不覆盖已有 pb_data
    rsync -a --exclude pb_data --exclude node_modules "${OLD_CODE}/" "${NEW_ROOT}/"
  fi
  cd "${NEW_ROOT}"
  if [ ! -d .git ]; then
    echo "==> git clone into ${NEW_ROOT}"
    git clone "${REPO_URL}" /tmp/tripledger-clone
    rsync -a --exclude .git /tmp/tripledger-clone/ "${NEW_ROOT}/"
    mv /tmp/tripledger-clone/.git "${NEW_ROOT}/.git"
    rm -rf /tmp/tripledger-clone
  fi
fi

cd "${NEW_ROOT}"
git fetch origin || true
git checkout main || true
git pull --ff-only origin main || true

echo "==> migrate data ${OLD_DATA} -> ${NEW_DATA}"
if [ -d "${OLD_DATA}" ]; then
  # 备份标记
  if [ ! -f "${OLD_DATA}/.migrated-to-TripLedger" ]; then
    rsync -a "${OLD_DATA}/" "${NEW_DATA}/"
    date > "${OLD_DATA}/.migrated-to-TripLedger"
  else
    echo "old data already marked migrated; skip rsync (delete marker to force)"
  fi
else
  echo "WARN: ${OLD_DATA} missing"
fi

mkdir -p "${NEW_ROOT}/offline"
if [ -f /opt/tripledger/offline/pocketbase_linux_amd64.zip ]; then
  cp -n /opt/tripledger/offline/pocketbase_linux_amd64.zip "${NEW_ROOT}/offline/" || true
elif [ -f /opt/pocketbase/pocketbase ]; then
  echo "note: host pocketbase binary exists; prefer offline zip for Docker build"
fi

echo "==> build & start (standard compose)"
docker compose -f docker-compose.prod.yml up -d --build

sleep 3
curl -sf http://127.0.0.1:8090/api/health && echo
docker inspect tripledger --format '{{range .Mounts}}{{.Source}}->{{.Destination}}; {{end}}'
echo "==> done. Old data kept at ${OLD_DATA} (safe to archive after验证)."
