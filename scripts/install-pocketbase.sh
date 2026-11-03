#!/usr/bin/env bash
set -euo pipefail

mkdir -p /opt/pocketbase
cd /opt/pocketbase

VER="v0.40.6"
FILE="pocketbase_${VER#v}_linux_amd64.zip"
PRIMARY="https://github.com/pocketbase/pocketbase/releases/download/${VER}/${FILE}"
MIRROR="https://ghfast.top/${PRIMARY}"

echo "Downloading PocketBase ${VER}"
if [ -f "$FILE" ] && [ "$(stat -c%s "$FILE" 2>/dev/null || echo 0)" -gt 10000000 ]; then
  echo "zip already present"
else
  rm -f "$FILE"
  if ! curl -fL --retry 2 --connect-timeout 20 -o "$FILE" "$MIRROR"; then
    echo "mirror failed, trying GitHub"
    curl -fL --retry 3 --connect-timeout 20 -o "$FILE" "$PRIMARY"
  fi
fi

unzip -o "$FILE"
chmod +x ./pocketbase
./pocketbase --version
rm -f "$FILE" LICENSE.md CHANGELOG.md || true

cat >/etc/systemd/system/pocketbase.service <<'EOF'
[Unit]
Description=PocketBase
After=network.target

[Service]
Type=simple
User=root
WorkingDirectory=/opt/pocketbase
ExecStart=/opt/pocketbase/pocketbase serve --http=0.0.0.0:8090
Restart=always
RestartSec=3
LimitNOFILE=4096

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable pocketbase
systemctl restart pocketbase
sleep 1
systemctl --no-pager --full status pocketbase || true
ss -lntp | grep 8090 || true
echo "INSTALL_OK"
