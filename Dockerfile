# 国内默认走 DaoCloud 对 Docker Hub 的加速；可用 --build-arg 覆盖
ARG NODE_IMAGE=docker.m.daocloud.io/library/node:22-alpine
ARG ALPINE_IMAGE=docker.m.daocloud.io/library/alpine:latest

# Stage 1: build frontend
FROM ${NODE_IMAGE} AS builder

WORKDIR /app

# 国内 npm 镜像
RUN npm config set registry https://registry.npmmirror.com

COPY package.json package-lock.json ./
RUN npm ci --legacy-peer-deps

COPY . .
# Hosted web uses same-origin PocketBase (empty build-time URL).
ENV VITE_POCKETBASE_URL=
RUN npm run build

# Stage 2: PocketBase + static web
FROM ${ALPINE_IMAGE}

ARG PB_VERSION=0.40.6
# 默认走国内 GitHub 加速；可 build-arg 覆盖
ARG PB_DOWNLOAD_URL=https://ghfast.top/https://github.com/pocketbase/pocketbase/releases/download/v${PB_VERSION}/pocketbase_${PB_VERSION}_linux_amd64.zip

LABEL org.opencontainers.image.source="https://gitee.com/PencilSilent/trip-ledger" \
      org.opencontainers.image.title="TripLedger" \
      org.opencontainers.image.description="拾旅 TripLedger · PocketBase + Web"

RUN sed -i 's#https\?://dl-cdn.alpinelinux.org#https://mirrors.aliyun.com#g' /etc/apk/repositories \
  && apk add --no-cache ca-certificates curl unzip \
  && update-ca-certificates

WORKDIR /app

# 离线优先：offline/pocketbase_linux_amd64.zip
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

COPY --from=builder /app/dist /app/pb_public
COPY pb_migrations /app/pb_migrations
COPY pb_hooks /app/pb_hooks

EXPOSE 8090

CMD ["./pocketbase", "serve", "--http=0.0.0.0:8090", "--dir=/pb_data", "--migrationsDir=/app/pb_migrations", "--hooksDir=/app/pb_hooks", "--publicDir=/app/pb_public"]
