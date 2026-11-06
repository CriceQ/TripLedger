# Stage 1: build frontend
FROM node:22-alpine AS builder

WORKDIR /app

# 国内 npm 镜像，避免 registry.npmjs.org 卡住
RUN npm config set registry https://registry.npmmirror.com

COPY package.json package-lock.json ./
RUN npm ci --legacy-peer-deps

COPY . .
# Hosted web uses same-origin PocketBase (empty build-time URL).
ENV VITE_POCKETBASE_URL=
RUN npm run build

# Stage 2: PocketBase + static web
FROM alpine:latest

ARG PB_VERSION=0.40.6
# 默认走国内 GitHub 加速（ghfast）；需要官方直连时：
#   --build-arg PB_DOWNLOAD_URL=https://github.com/pocketbase/pocketbase/releases/download/v0.40.6/pocketbase_0.40.6_linux_amd64.zip
ARG PB_DOWNLOAD_URL=https://ghfast.top/https://github.com/pocketbase/pocketbase/releases/download/v${PB_VERSION}/pocketbase_${PB_VERSION}_linux_amd64.zip

RUN sed -i 's#https\?://dl-cdn.alpinelinux.org#https://mirrors.aliyun.com#g' /etc/apk/repositories \
  && apk add --no-cache ca-certificates curl unzip \
  && update-ca-certificates

WORKDIR /app

# 离线优先：把 zip 放到 offline/pocketbase_linux_amd64.zip 即可免下载
COPY offline/ /tmp/offline/
RUN set -eux; \
  if [ -f /tmp/offline/pocketbase_linux_amd64.zip ]; then \
    echo "Using offline/pocketbase_linux_amd64.zip"; \
    unzip -o /tmp/offline/pocketbase_linux_amd64.zip -d /app; \
  else \
    echo "Downloading PocketBase from ${PB_DOWNLOAD_URL}"; \
    curl -fL --retry 5 --retry-delay 2 --connect-timeout 30 --max-time 300 \
      -o /tmp/pb.zip "${PB_DOWNLOAD_URL}"; \
    unzip -o /tmp/pb.zip -d /app; \
    rm -f /tmp/pb.zip; \
  fi; \
  chmod +x /app/pocketbase; \
  rm -rf /tmp/offline /app/CHANGELOG.md /app/LICENSE.md; \
  /app/pocketbase --version

# Vite dist → PocketBase static hosting
COPY --from=builder /app/dist /app/pb_public

# Schema migrations：serve 启动时自动 migrate up（勿被空目录 volume 盖住）
COPY pb_migrations /app/pb_migrations

EXPOSE 8090

# 数据目录 /pb_data（由 compose 挂载）；迁移目录用镜像内 /app/pb_migrations
# serve 启动时自动对未应用迁移执行 migrate up
CMD ["./pocketbase", "serve", "--http=0.0.0.0:8090", "--dir=/pb_data", "--migrationsDir=/app/pb_migrations", "--publicDir=/app/pb_public"]
