# Ops scripts

Schema / PocketBase maintenance helpers. **Do not put real passwords in these files.**

```bash
export PB_URL=http://127.0.0.1:8090
export ADMIN_EMAIL=admin@example.com
export ADMIN_PASSWORD=***
```

Common commands:

| Script | Purpose |
|--------|---------|
| `generate-icons.mjs` | Build app icons from `public/icon.svg` |
| `publish-ota.mjs` | Build + upload Capgo/HTTP OTA zip |
| `enable-space-cascade-delete.mjs` | Enable cascade delete on space relations |
| `enable-space-owner-and-leave-rules.mjs` | Owner field + leave/delete rules |
| `patch-spaces-owner-rules.mjs` | Restrict spaces update/delete to owner |
| `setup-pb.cjs` | Interactive PocketBase collection setup |
