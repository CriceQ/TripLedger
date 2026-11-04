#!/usr/bin/env bash
# 用途：在 Linux 上安装 PocketBase v0.40.6，写入 systemd 单元并重启服务（监听 0.0.0.0:8090）。
# 前置环境变量：无。需要 root，以及 curl、unzip、systemctl。下载先走镜像，失败再回源 GitHub。
# 危险操作：覆盖 /opt/pocketbase 下的二进制，改写 /etc/systemd/system/pocketbase.service 并 restart。
# 正在跑的实例会被打断。只在目标服务器执行。
set -euo pipefail

mkdir -p /opt/pocketbase
cd /opt/pocketbase

VER="v0.40.6"
FILE="pocketbase_${VER#v}_linux_amd64.zip"
PRIMARY="https://github.com/pocketbase/pocketbase/releases/download/${VER}/${FILE}"
MIRROR="https://ghfast.top/${PRIMARY}"

echo "Downloading PocketBase ${VER}"
# Why: 已有完整安装包就跳过下载，避免重复拉取大文件。
if [ -f "$FILE" ] && [ "$(stat -c%s "$FILE" 2>/dev/null || echo 0)" -gt 10000000 ]; then
  echo "zip already present"
else
  rm -f "$FILE"
  # Why: 镜像失败再回源 GitHub，国内网络下镜像通常更快。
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

# Why: 单元文件落盘后必须 daemon-reload 再 restart，否则 systemd 仍拉起旧进程。
systemctl daemon-reload
systemctl enable pocketbase
systemctl restart pocketbase
sleep 1
systemctl --no-pager --full status pocketbase || true
ss -lntp | grep 8090 || true
echo "INSTALL_OK"
