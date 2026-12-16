#!/usr/bin/env python3
"""Serves the built Mediatic site and proxies the API and the local Supabase.

The preview runs on one origin so the browser never makes a cross-origin
request: the site is served from the build directory, /api goes to the API on
port 4000, and /supabase goes to the local Supabase gateway on port 9999.
"""
import http.server
import os
import socketserver
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(os.environ.get("PREVIEW_ROOT", "/data/home/mediatic-preview"))
API_TARGET = "http://127.0.0.1:4000"
SUPABASE_TARGET = "http://127.0.0.1:9999"
PORT = int(os.environ.get("PREVIEW_PORT", "8090"))


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def log_message(self, *args):
        pass

    def _proxy(self, target, path, method, body, headers):
        request = urllib.request.Request(target + path, data=body, method=method)
        for key, value in headers.items():
            if key.lower() in ("host", "content-length", "connection"):
                continue
            request.add_header(key, value)
        try:
            with urllib.request.urlopen(request) as response:
                payload = response.read()
                self.send_response(response.status)
                for key, value in response.headers.items():
                    if key.lower() in ("transfer-encoding", "connection", "content-length"):
                        continue
                    self.send_header(key, value)
                self.send_header("Content-Length", str(len(payload)))
                self.end_headers()
                self.wfile.write(payload)
        except urllib.error.HTTPError as error:
            payload = error.read()
            self.send_response(error.code)
            self.send_header("Content-Length", str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)
        except Exception as error:
            import traceback
            print("proxy error", traceback.format_exc(), flush=True)
            self.send_response(502)
            self.send_header("Content-Length", 0)
            self.end_headers()

    def do_GET(self):
        if self.path.startswith("/api/"):
            self._proxy(API_TARGET, self.path[4:], "GET", None, self.headers)
            return
        if self.path.startswith("/supabase/"):
            self._proxy(SUPABASE_TARGET, self.path[9:], "GET", None, self.headers)
            return
        self.serve_static()

    def do_POST(self):
        length = int(self.headers.get("Content-Length") or 0)
        body = self.rfile.read(length) if length else None
        if self.path.startswith("/api/"):
            self._proxy(API_TARGET, self.path[4:], "POST", body, self.headers)
            return
        if self.path.startswith("/supabase/"):
            self._proxy(SUPABASE_TARGET, self.path[9:], "POST", body, self.headers)
            return
        self.send_response(405)
        self.send_header("Content-Length", 0)
        self.end_headers()

    def do_PUT(self):
        self.do_POST()

    def do_PATCH(self):
        self.do_POST()

    def do_DELETE(self):
        self.do_POST()

    def serve_static(self):
        path = self.path.split("?")[0]
        target = (ROOT / path.lstrip("/")).resolve()
        if not str(target).startswith(str(ROOT.resolve())):
            self.send_response(403)
            self.send_header("Content-Length", 0)
            self.end_headers()
            return
        if target.is_dir():
            target = target / "index.html"
        if not target.exists():
            target = ROOT / "index.html"
        if not target.exists():
            self.send_response(404)
            self.send_header("Content-Length", 0)
            self.end_headers()
            return
        data = target.read_bytes()
        types = {
            ".html": "text/html; charset=utf-8",
            ".js": "text/javascript",
            ".css": "text/css",
            ".json": "application/json",
            ".png": "image/png",
            ".svg": "image/svg+xml",
            ".map": "application/json",
        }
        self.send_response(200)
        self.send_header("Content-Type", types.get(target.suffix, "application/octet-stream"))
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)


class Server(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True


if __name__ == "__main__":
    os.makedirs(ROOT, exist_ok=True)
    with Server(("127.0.0.1", PORT), Handler) as server:
        server.serve_forever()
