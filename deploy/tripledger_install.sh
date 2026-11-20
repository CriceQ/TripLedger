#!/usr/bin/env bash
# 拾旅 TripLedger · 一键安装服务端
# 用法（推荐）：
#   curl -fsSL https://gitee.com/PencilSilent/trip-ledger/raw/main/deploy/tripledger_install.sh | sudo bash
#
# 会创建 /opt/TripLedger、写入 compose/管理脚本、docker pull 并启动。
set -euo pipefail

INSTALL_DIR="${TRIPLEDGER_HOME:-/opt/TripLedger}"
TRIPLEDGER_VERSION="${TRIPLEDGER_VERSION:-latest}"
IMAGE_REPO="crpi-pufgcnkw5cd3g9j0.cn-shenzhen.personal.cr.aliyuncs.com/circe/app"
IMAGE="${TRIPLEDGER_IMAGE:-${IMAGE_REPO}:${TRIPLEDGER_VERSION}}"
# 脚本与 compose 的下载源（可用环境变量覆盖）
RAW_BASE="${TRIPLEDGER_RAW_BASE:-https://gitee.com/PencilSilent/trip-ledger/raw/main}"
RAW_FALLBACK="${TRIPLEDGER_RAW_FALLBACK:-https://raw.githubusercontent.com/CriceQ/TripLedger/main}"

SELF_DIR="$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")" 2>/dev/null && pwd || true)"

need_root() {
  if [[ "$(id -u)" -ne 0 ]]; then
    echo "请使用 root 运行：sudo bash $0"
    exit 1
  fi
}

need_docker() {
  if ! command -v docker >/dev/null 2>&1; then
    echo "错误: 未找到 docker。请先安装 Docker 后再执行本脚本。"
    exit 1
  fi
  if ! docker compose version >/dev/null 2>&1; then
    echo "错误: 未找到 docker compose 插件。请安装 Docker Compose v2。"
    exit 1
  fi
}

fetch_file() {
  local name="$1"
  local dest="$2"
  # 1) 与本脚本同目录（离线包扁平布局 / deploy/ 同级）
  if [[ -n "${SELF_DIR}" && -f "${SELF_DIR}/${name}" ]]; then
    cp -f "${SELF_DIR}/${name}" "${dest}"
    echo "  · 使用本地 ${SELF_DIR}/${name}"
    return 0
  fi
  # 2) 在线拉取：优先 deploy/，兼容旧根路径
  local rel url
  for rel in "deploy/${name}" "${name}"; do
    for url in "${RAW_BASE}/${rel}" "${RAW_FALLBACK}/${rel}"; do
      echo "  · 下载 ${url}"
      if curl -fsSL --connect-timeout 15 --max-time 120 "${url}" -o "${dest}"; then
        return 0
      fi
    done
  done
  echo "错误: 无法获取 ${name}。请检查网络，或把 docker-compose.yml、tripledger.sh 与本脚本放在同一目录再运行。"
  exit 1
}

write_compose_fallback() {
  # 仅当在线/本地都拿不到 compose 时写入内置最小 compose（版本由 .env 注入）
  cat >"${INSTALL_DIR}/docker-compose.yml" <<'EOF'
services:
  tripledger:
    image: crpi-pufgcnkw5cd3g9j0.cn-shenzhen.personal.cr.aliyuncs.com/circe/app:${TRIPLEDGER_VERSION:-latest}
    container_name: tripledger
    restart: unless-stopped
    ports:
      - "8090:8090"
    volumes:
      - ./pb_data:/pb_data
      - ./pb_hooks:/app/pb_hooks
EOF
}

write_env_file() {
  # 与 APK 对齐：改此文件中的版本号后 docker compose pull
  if [[ -f "${INSTALL_DIR}/.env" ]]; then
    echo "  · 保留已有 .env（TRIPLEDGER_VERSION=$(grep -E '^TRIPLEDGER_VERSION=' "${INSTALL_DIR}/.env" 2>/dev/null | cut -d= -f2- || echo '?')）"
    return 0
  fi
  cat >"${INSTALL_DIR}/.env" <<EOF
# 与手机 APK 版本严格对齐（不要带 v 前缀）。例：APK v1.5.2 → 1.5.2
TRIPLEDGER_VERSION=${TRIPLEDGER_VERSION}
EOF
  echo "  · 已写入 .env（TRIPLEDGER_VERSION=${TRIPLEDGER_VERSION}）"
}

need_root
need_docker

echo
echo "═══ 拾旅 TripLedger 一键安装 ═══"
echo "  目录: ${INSTALL_DIR}"
echo "  镜像: ${IMAGE}"
echo

mkdir -p "${INSTALL_DIR}"
cd "${INSTALL_DIR}"

# 仓库 deploy/ 的 compose 使用 ../pb_*；安装目录扁平，需改成 ./pb_*
flatten_compose() {
  local src="$1"
  local dest="$2"
  sed -e 's|- \.\./pb_data:|- ./pb_data:|g' \
    -e 's|- \.\./pb_hooks:|- ./pb_hooks:|g' \
    "${src}" >"${dest}"
}

echo "==> 安装管理文件"
compose_src=""
if [[ -n "${SELF_DIR}" && -f "${SELF_DIR}/docker-compose.yml" ]]; then
  compose_src="${SELF_DIR}/docker-compose.yml"
fi
if [[ -n "${compose_src}" ]]; then
  flatten_compose "${compose_src}" "${INSTALL_DIR}/docker-compose.yml"
  echo "  · 使用本地 ${compose_src}"
elif curl -fsSL --connect-timeout 15 --max-time 60 "${RAW_BASE}/deploy/docker-compose.yml" -o /tmp/tl-compose.yml \
  || curl -fsSL --connect-timeout 15 --max-time 60 "${RAW_FALLBACK}/deploy/docker-compose.yml" -o /tmp/tl-compose.yml \
  || curl -fsSL --connect-timeout 15 --max-time 60 "${RAW_BASE}/docker-compose.yml" -o /tmp/tl-compose.yml \
  || curl -fsSL --connect-timeout 15 --max-time 60 "${RAW_FALLBACK}/docker-compose.yml" -o /tmp/tl-compose.yml; then
  flatten_compose /tmp/tl-compose.yml "${INSTALL_DIR}/docker-compose.yml"
  rm -f /tmp/tl-compose.yml
  echo "  · 已下载 docker-compose.yml"
else
  echo "  · 使用内置 docker-compose.yml"
  write_compose_fallback
fi
if ! grep -q 'image:' "${INSTALL_DIR}/docker-compose.yml" 2>/dev/null; then
  write_compose_fallback
fi

fetch_file tripledger.sh "${INSTALL_DIR}/tripledger.sh"
chmod +x "${INSTALL_DIR}/tripledger.sh"
write_env_file

echo "==> docker pull ${IMAGE}"
if ! docker pull "${IMAGE}"; then
  echo "错误: 拉取镜像失败。若仓库改为私有，请先: docker login ${IMAGE%%/*}"
  exit 1
fi

echo "==> 启动"
bash "${INSTALL_DIR}/tripledger.sh" start

# 尽量让部署用户可写 pb_data（若通过 sudo -u 安装则保持 root）
if [[ -n "${SUDO_USER:-}" ]]; then
  chown -R "${SUDO_USER}:${SUDO_USER}" "${INSTALL_DIR}" 2>/dev/null || true
fi

echo
echo "安装流程结束。"
echo "  请查看上方「部署成功」横幅中的管理员账号与随机密码（请妥善保存）。"
echo "  请前往后台 Settings → Mail 配置 SMTP，否则用户无法收到注册验证邮件。"
echo "  升级:   cd ${INSTALL_DIR} && bash tripledger.sh update"
echo "  版本:   curl -s http://127.0.0.1:8090/server_version.json"
echo
