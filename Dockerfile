# Offline-friendly image: frontend is prebuilt on the developer machine
# (`npm run build`), then copied in. No npm inside the container.
FROM alpine:latest

RUN sed -i 's#https\?://dl-cdn.alpinelinux.org#https://mirrors.aliyun.com#g' /etc/apk/repositories \
  && apk add --no-cache ca-certificates unzip \
  && update-ca-certificates

WORKDIR /app

# Offline PocketBase binary (linux_amd64 zip in build context).
COPY pocketbase_linux_amd64.zip /tmp/pb.zip
RUN unzip /tmp/pb.zip -d /app \
  && chmod +x /app/pocketbase \
  && rm -f /tmp/pb.zip /app/CHANGELOG.md /app/LICENSE.md

# Prebuilt web assets (Vite dist → PocketBase pb_public)
COPY dist /app/pb_public

EXPOSE 8090

CMD ["./pocketbase", "serve", "--http=0.0.0.0:8090"]
