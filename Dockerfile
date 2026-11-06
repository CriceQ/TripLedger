# Stage 1: build frontend
FROM node:22-alpine AS builder

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --legacy-peer-deps

COPY . .
# Hosted web uses same-origin PocketBase (empty build-time URL).
ENV VITE_POCKETBASE_URL=
RUN npm run build

# Stage 2: PocketBase + static web
FROM alpine:latest

ARG PB_VERSION=0.40.6

RUN sed -i 's#https\?://dl-cdn.alpinelinux.org#https://mirrors.aliyun.com#g' /etc/apk/repositories \
  && apk add --no-cache ca-certificates curl unzip \
  && update-ca-certificates

WORKDIR /app

RUN curl -fsSL \
    "https://github.com/pocketbase/pocketbase/releases/download/v${PB_VERSION}/pocketbase_${PB_VERSION}_linux_amd64.zip" \
    -o /tmp/pb.zip \
  && unzip /tmp/pb.zip -d /app \
  && chmod +x /app/pocketbase \
  && rm -f /tmp/pb.zip /app/CHANGELOG.md /app/LICENSE.md

# Vite dist → PocketBase static hosting
COPY --from=builder /app/dist /app/pb_public

# Schema migrations：serve 启动时自动 migrate up（勿被空目录 volume 盖住）
COPY pb_migrations /app/pb_migrations

EXPOSE 8090

# serve 会自动执行 pb_migrations 中尚未应用的迁移
CMD ["./pocketbase", "serve", "--http=0.0.0.0:8090"]
