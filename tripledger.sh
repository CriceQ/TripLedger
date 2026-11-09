#!/usr/bin/env bash
# 拾旅服务端管理脚本（随安装包分发；服务器上勿 docker build / npm build）
set -euo pipefail
cd "$(dirname "$0")"

TAR="tripledger.tar"
# 与 APK 对齐：同目录 .env 的 TRIPLEDGER_VERSION（默认 latest）
if [[ -f .env ]]; then
  set -a
  # shellcheck disable=SC1091
  . ./.env
  set +a
fi
TRIPLEDGER_VERSION="${TRIPLEDGER_VERSION:-latest}"
IMAGE_REPO="crpi-pufgcnkw5cd3g9j0.cn-shenzhen.personal.cr.aliyuncs.com/circe/app"
IMAGE="${TRIPLEDGER_IMAGE:-${IMAGE_REPO}:${TRIPLEDGER_VERSION}}"
SUPERUSER_EMAIL="${TRIPLEDGER_ADMIN_EMAIL:-admin@tripledger.local}"
# 密码：环境变量优先；首次 bootstrap 时若未设置则随机生成 8 位
SUPERUSER_PASSWORD="${TRIPLEDGER_ADMIN_PASSWORD:-}"
BOOTSTRAP_MARKER="pb_data/.tripledger_bootstrapped"

# ANSI（无 TTY 时降级为空）
if [[ -t 1 ]]; then
  C_GREEN=$'\033[1;32m'
  C_YELLOW=$'\033[1;33m'
  C_RED=$'\033[1;31m'
  C_RESET=$'\033[0m'
else
  C_GREEN='' C_YELLOW='' C_RED='' C_RESET=''
fi

usage() {
  cat <<'EOF'
用法: ./tripledger.sh <命令>

  start              加载镜像（tar 或本机已有）并启动；空库自动建超管 + AppURL
  update             在线升级：按 .env 的 TRIPLEDGER_VERSION pull 后重建（保留 pb_data）
  upgrade            同 update（兼容旧名称）
  stop               停止并移除容器（保留 pb_data）
  restart            重启
  logs               跟踪日志
  enable-migrations  兼容旧流程（现已默认启用迁移，一般无需再跑）
EOF
  exit 1
}

need_compose() {
  if ! docker compose version >/dev/null 2>&1; then
    echo "错误: 未找到 docker compose，请先安装 Docker。"
    exit 1
  fi
}

load_tar() {
  if [[ -f "$TAR" ]]; then
    echo "==> docker load -i $TAR"
    docker load -i "$TAR"
  else
    echo "警告: 当前目录没有 $TAR；将尝试使用本机已有镜像 $IMAGE"
  fi
}

wait_health() {
  echo "==> 等待健康检查…"
  local i
  for i in $(seq 1 30); do
    if curl -sf http://127.0.0.1:8090/api/health >/dev/null 2>&1; then
      return 0
    fi
    sleep 1
  done
  return 1
}

# 探测局域网 IPv4；失败返回 127.0.0.1
detect_lan_ip() {
  local ip=""
  if command -v hostname >/dev/null 2>&1; then
    ip="$(hostname -I 2>/dev/null | awk '{print $1}' || true)"
  fi
  if [[ -z "$ip" ]] && command -v ip >/dev/null 2>&1; then
    ip="$(ip -4 route get 1 2>/dev/null | awk '{for(i=1;i<=NF;i++) if($i=="src"){print $(i+1); exit}}' || true)"
  fi
  if [[ -z "$ip" ]] && command -v hostname >/dev/null 2>&1; then
    ip="$(hostname -i 2>/dev/null | awk '{print $1}' || true)"
  fi
  if [[ -z "$ip" || "$ip" == "127.0.0.1" ]]; then
    echo "127.0.0.1"
  else
    echo "$ip"
  fi
}

random_password() {
  local pass=""
  if [[ -r /dev/urandom ]]; then
    pass="$(tr -dc 'A-Za-z0-9' </dev/urandom | head -c 8 || true)"
  fi
  if [[ ${#pass} -lt 8 ]]; then
    pass="$(printf '%s' "$(date +%s%N 2>/dev/null || date +%s)$RANDOM" | tr -dc 'A-Za-z0-9' | head -c 8)"
  fi
  while [[ ${#pass} -lt 8 ]]; do
    pass="${pass}x"
  done
  echo "${pass:0:8}"
}

# 写 JSON 到临时文件再 curl，避免各平台 shell 对 \" 转义不一致导致空 body
_json_file() {
  local path="$1"
  shift
  printf '%s' "$*" >"$path"
}

_auth_superuser() {
  local tmp auth
  tmp="$(mktemp)"
  _json_file "$tmp" "{\"identity\":\"${SUPERUSER_EMAIL}\",\"password\":\"${SUPERUSER_PASSWORD}\"}"
  auth=$(curl -sf -X POST http://127.0.0.1:8090/api/collections/_superusers/auth-with-password \
    -H 'Content-Type: application/json' \
    --data-binary @"$tmp") || { rm -f "$tmp"; return 1; }
  rm -f "$tmp"
  printf '%s' "$auth"
}

# 迁移里部分成员规则在空库不可解析；超管就绪后用 API 收紧
apply_member_rules() {
  local auth token tmp
  auth=$(_auth_superuser) || return 0
  token=$(printf '%s' "$auth" | sed -n 's/.*"token":"\([^"]*\)".*/\1/p')
  [[ -z "$token" ]] && return 0
  local member='space.space_members_via_space.user ?= @request.auth.id'
  local via_expense='expense.space.space_members_via_space.user ?= @request.auth.id'
  local col
  tmp="$(mktemp)"
  for col in expenses trips; do
    _json_file "$tmp" "{\"listRule\":\"${member}\",\"viewRule\":\"${member}\",\"createRule\":\"${member}\",\"updateRule\":\"${member}\",\"deleteRule\":\"${member}\"}"
    curl -sf -X PATCH "http://127.0.0.1:8090/api/collections/${col}" \
      -H "Authorization: ${token}" \
      -H 'Content-Type: application/json' \
      --data-binary @"$tmp" \
      >/dev/null || true
  done
  _json_file "$tmp" "{\"listRule\":\"${via_expense}\",\"viewRule\":\"${via_expense}\",\"createRule\":\"${via_expense} && user = @request.auth.id\",\"updateRule\":null,\"deleteRule\":\"${via_expense}\"}"
  curl -sf -X PATCH "http://127.0.0.1:8090/api/collections/expense_logs" \
    -H "Authorization: ${token}" \
    -H 'Content-Type: application/json' \
    --data-binary @"$tmp" \
    >/dev/null || true
  local owner='@request.auth.id = owner'
  _json_file "$tmp" "{\"updateRule\":\"${owner}\",\"deleteRule\":\"${owner}\"}"
  curl -sf -X PATCH "http://127.0.0.1:8090/api/collections/spaces" \
    -H "Authorization: ${token}" \
    -H 'Content-Type: application/json' \
    --data-binary @"$tmp" \
    >/dev/null || true
  rm -f "$tmp"
}

# 首次写入 Application URL（仅 bootstrap 调用，避免覆盖用户已改的公网域名）
patch_app_url() {
  local app_url="$1"
  local auth token
  auth=$(_auth_superuser) || return 0
  token=$(printf '%s' "$auth" | sed -n 's/.*"token":"\([^"]*\)".*/\1/p')
  [[ -z "$token" ]] && return 0

  if command -v python3 >/dev/null 2>&1; then
    APP_URL="$app_url" TOKEN="$token" python3 - <<'PY' 2>/dev/null || true
import json, os, urllib.request
token = os.environ["TOKEN"]
app_url = os.environ["APP_URL"]
req = urllib.request.Request(
    "http://127.0.0.1:8090/api/settings",
    headers={"Authorization": token},
)
settings = json.load(urllib.request.urlopen(req, timeout=15))
meta = dict(settings.get("meta") or {})
meta["appURL"] = app_url
if not meta.get("appName") or meta.get("appName") in ("Acme", "Support"):
    meta["appName"] = "拾旅"
body = json.dumps({"meta": meta}).encode()
patch = urllib.request.Request(
    "http://127.0.0.1:8090/api/settings",
    data=body,
    headers={"Authorization": token, "Content-Type": "application/json"},
    method="PATCH",
)
urllib.request.urlopen(patch, timeout=15).read()
print("appURL", app_url)
PY
  else
    # 无 python3 时直接 PATCH meta（PocketBase 会合并字段）
    local tmp
    tmp="$(mktemp)"
    _json_file "$tmp" "{\"meta\":{\"appURL\":\"${app_url}\",\"appName\":\"拾旅\"}}"
    curl -sf -X PATCH "http://127.0.0.1:8090/api/settings" \
      -H "Authorization: ${token}" \
      -H 'Content-Type: application/json' \
      --data-binary @"$tmp" \
      >/dev/null || true
    rm -f "$tmp"
    echo "appURL ${app_url}"
  fi
}

print_success_banner() {
  local app_url="$1"
  local ip_fallback="$2"

  echo
  echo "${C_GREEN}==================================================${C_RESET}"
  echo "${C_GREEN}  部署成功！${C_RESET}"
  echo "${C_GREEN}==================================================${C_RESET}"
  echo "${C_YELLOW}  后台管理地址：${app_url}/_/${C_RESET}"
  echo "${C_YELLOW}  管理员账号：  ${SUPERUSER_EMAIL}${C_RESET}"
  echo "${C_YELLOW}  管理员密码：  ${SUPERUSER_PASSWORD}${C_RESET}"
  echo "${C_GREEN}==================================================${C_RESET}"
  if [[ "$ip_fallback" == "1" ]]; then
    echo "${C_RED}  警告：未能探测到局域网 IP，已回退 127.0.0.1。${C_RESET}"
    echo "${C_RED}  请登录后台 → Settings → Application URL，改为手机能访问的地址！${C_RESET}"
  fi
  echo "${C_YELLOW}  重要提示：${C_RESET}"
  echo "  1. 公网云 / 域名访问时，请到后台 Settings → Application URL"
  echo "     改为公网地址（当前为内网探测：${app_url}）。"
  echo "  2. 请务必登录后台 Settings → Mail 配置 SMTP，"
  echo "     否则用户无法收到注册验证邮件。"
  echo "${C_GREEN}==================================================${C_RESET}"
  echo
}

# 仅首次（无 marker）：随机密码建超管、成员规则、AppURL、横幅；已有库不改密码
ensure_superuser() {
  if [[ -f "$BOOTSTRAP_MARKER" ]]; then
    return 0
  fi

  echo "==> 首次初始化：创建超级管理员"
  local lan_ip app_url ip_fallback=0
  if [[ -n "${TRIPLEDGER_APP_URL:-}" ]]; then
    app_url="${TRIPLEDGER_APP_URL%/}"
    lan_ip="${app_url#http://}"
    lan_ip="${lan_ip#https://}"
    lan_ip="${lan_ip%%:*}"
  else
    lan_ip="$(detect_lan_ip)"
    if [[ "$lan_ip" == "127.0.0.1" ]]; then
      ip_fallback=1
    fi
    app_url="http://${lan_ip}:8090"
  fi

  if [[ -z "$SUPERUSER_PASSWORD" ]]; then
    SUPERUSER_PASSWORD="$(random_password)"
  fi

  # PocketBase 注意两点：
  # 1) 全局参数 --dir 必须在子命令之前，否则写入容器内 /app/pb_data（非挂载）并丢失。
  # 2) 不可与正在 serve 的进程并发写 SQLite；且 compose run 退出前需 sync，否则 Docker Desktop 卷可能未落盘。
  echo "==> 写入超管账号（暂停服务 → upsert → 启动）"
  docker compose stop tripledger >/dev/null 2>&1 || true
  if ! docker compose run --rm --no-deps \
    -e "TL_EMAIL=${SUPERUSER_EMAIL}" \
    -e "TL_PASS=${SUPERUSER_PASSWORD}" \
    --entrypoint sh tripledger -c \
    './pocketbase --dir=/pb_data superuser upsert "$TL_EMAIL" "$TL_PASS" && sync && sleep 1'; then
    echo "警告: 超管创建失败，尝试启动后请打开 /_/ 手动创建。" >&2
    docker compose up -d >/dev/null 2>&1 || true
    return 1
  fi
  docker compose up -d >/dev/null
  if ! wait_health; then
    echo "警告: 超管写入后健康检查失败。" >&2
    return 1
  fi

  # 确认可用新密码登录，再继续写规则 / AppURL
  local auth_probe
  auth_probe=$(_auth_superuser) || {
    echo "警告: 超管已写入但无法登录，请打开 /_/ 检查。" >&2
    return 1
  }
  if ! printf '%s' "$auth_probe" | grep -q '"token"'; then
    echo "警告: 超管登录未返回 token。" >&2
    return 1
  fi

  apply_member_rules || true
  echo "==> 写入 Application URL: ${app_url}"
  patch_app_url "$app_url" || true
  touch "$BOOTSTRAP_MARKER"
  print_success_banner "$app_url" "$ip_fallback"
}

cmd_start() {
  need_compose
  mkdir -p pb_data
  load_tar
  rm -f docker-compose.override.yml
  touch .use-migrations
  echo "==> docker compose up -d（启用镜像内 pb_migrations）"
  docker compose up -d

  if wait_health; then
    ensure_superuser || true
    if [[ -f "$BOOTSTRAP_MARKER" ]]; then
      echo "OK  http://127.0.0.1:8090/  (Admin: /_/)"
    fi
  else
    echo "容器已拉起；若不可访问请执行: ./tripledger.sh logs"
  fi
}

cmd_enable_migrations() {
  need_compose
  touch .use-migrations
  rm -f docker-compose.override.yml
  echo "==> 切换为正式迁移并重启（兼容旧安装）"
  load_tar
  docker compose up -d --force-recreate
  if wait_health; then
    ensure_superuser || true
    docker compose logs --tail=30
    curl -sf http://127.0.0.1:8090/api/health && echo
  else
    echo "健康检查未通过，请执行: ./tripledger.sh logs" >&2
  fi
}

cmd_stop() {
  need_compose
  docker compose down
  echo "已停止（./pb_data 数据保留）"
}

cmd_restart() {
  need_compose
  docker compose restart
}

cmd_logs() {
  need_compose
  docker compose logs -f --tail=100
}

cmd_update() {
  need_compose
  mkdir -p pb_data
  if [[ -f "$TAR" ]]; then
    echo "提示: 目录里有 $TAR。在线 update 仍会 docker pull；若要用离线包，请覆盖 tar 后执行: ./tripledger.sh start"
  fi
  echo "==> docker pull $IMAGE"
  if ! docker pull "$IMAGE"; then
    echo "错误: docker pull 失败。若仓库非公开，请先: docker login ${IMAGE%%/*}" >&2
    exit 1
  fi
  rm -f docker-compose.override.yml
  touch .use-migrations
  echo "==> docker compose up -d --force-recreate"
  docker compose up -d --force-recreate
  if wait_health; then
    ensure_superuser || true
    echo "OK  http://127.0.0.1:8090/  (Admin: /_/)"
    if curl -sf http://127.0.0.1:8090/server_version.json >/dev/null 2>&1; then
      echo -n "    server_version: "
      curl -sf http://127.0.0.1:8090/server_version.json || true
      echo
    fi
  else
    echo "容器已拉起；若不可访问请执行: ./tripledger.sh logs" >&2
  fi
}

case "${1:-}" in
  start) cmd_start ;;
  update|upgrade) cmd_update ;;
  stop) cmd_stop ;;
  restart) cmd_restart ;;
  logs) cmd_logs ;;
  enable-migrations) cmd_enable_migrations ;;
  *) usage ;;
esac
