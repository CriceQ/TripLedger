#!/usr/bin/env python3
"""Minimal Capgo-compatible self-hosted update API for 拾旅."""

from __future__ import annotations

import json
import re
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path('/var/www/shilv-updates')
LATEST = ROOT / 'latest.json'
HOST = '127.0.0.1'
PORT = 8092


def parse_semver(value: str) -> tuple[int, int, int] | None:
    text = (value or '').strip().lstrip('vV')
    match = re.match(r'^(\d+)\.(\d+)\.(\d+)', text)
    if not match:
        return None
    return int(match.group(1)), int(match.group(2)), int(match.group(3))


def is_newer(latest: str, current: str) -> bool:
    current = (current or '').strip()
    if not current or current in {'builtin', 'default'}:
        return True
    latest_parts = parse_semver(latest)
    current_parts = parse_semver(current)
    if latest_parts is None:
        return False
    if current_parts is None:
        return True
    return latest_parts > current_parts


class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt: str, *args) -> None:  # quieter journal
        return

    def _cors(self) -> None:
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', '*')
        self.send_header('Cache-Control', 'no-cache')

    def do_OPTIONS(self) -> None:  # noqa: N802
        self.send_response(204)
        self._cors()
        self.end_headers()

    def do_GET(self) -> None:  # noqa: N802
        self._handle()

    def do_POST(self) -> None:  # noqa: N802
        self._handle()

    def _read_body(self) -> dict:
        length = int(self.headers.get('Content-Length') or 0)
        if length <= 0:
            return {}
        raw = self.rfile.read(length)
        try:
            data = json.loads(raw.decode('utf-8'))
            return data if isinstance(data, dict) else {}
        except Exception:
            return {}

    def _handle(self) -> None:
        path = self.path.split('?', 1)[0].rstrip('/') or '/'
        if path not in {'', '/', '/updates/api', '/api'}:
            self.send_response(404)
            self._cors()
            self.end_headers()
            return

        if not LATEST.exists():
            payload = {
                'message': 'No new version available',
                'error': 'latest.json missing',
                'version': '',
            }
            self._json(200, payload)
            return

        latest = json.loads(LATEST.read_text(encoding='utf-8'))
        body = self._read_body() if self.command == 'POST' else {}
        current = str(
            body.get('version_name')
            or body.get('versionName')
            or body.get('version')
            or ''
        )
        version = str(latest.get('version') or '').strip()
        url = str(latest.get('url') or '').strip()
        checksum = str(latest.get('checksum') or '').strip()

        if version and url and is_newer(version, current):
            payload = {'version': version, 'url': url}
            if checksum:
                payload['checksum'] = checksum
            self._json(200, payload)
            return

        # Capgo rejects bare `message` responses; `kind: up_to_date` resolves cleanly.
        self._json(
            200,
            {
                'kind': 'up_to_date',
                'message': 'No new version available',
                'version': version or current or '',
            },
        )

    def _json(self, status: int, payload: dict) -> None:
        data = json.dumps(payload, ensure_ascii=False).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self._cors()
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)


def main() -> None:
    ROOT.mkdir(parents=True, exist_ok=True)
    server = ThreadingHTTPServer((HOST, PORT), Handler)
    print(f'shilv-update-api listening on http://{HOST}:{PORT}', flush=True)
    server.serve_forever()


if __name__ == '__main__':
    main()
