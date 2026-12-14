#!/usr/bin/env python3
"""Local preview with the same public URLs as production.

    python3 core/server/dev.py

Then open http://127.0.0.1:3000/
"""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlparse
import json
import os
import subprocess

ROOT = Path(__file__).resolve().parent.parent.parent
PORT = int(os.environ.get("PORT", "3000"))
HOST = os.environ.get("HOST", "127.0.0.1").strip() or "127.0.0.1"

TYPES = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".webmanifest": "application/manifest+json; charset=utf-8",
    ".png": "image/png",
    ".svg": "image/svg+xml",
    ".woff2": "font/woff2",
    ".txt": "text/plain; charset=utf-8",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".gif": "image/gif",
    ".webp": "image/webp",
    ".mp4": "video/mp4",
    ".mov": "video/quicktime",
    ".wav": "audio/wav",
    ".aac": "audio/aac",
}

EXACT = {
    "/purchase-passes": "applications/studio/pages/purchase-passes.html",
    "/beta-reads": "applications/studio/pages/beta-reads.html",
    "/beta-read-document": "applications/studio/pages/beta-read-document.html",
    "/moderation": "applications/moderation/pages/moderation.html",
    "/moderation-inbox": "applications/moderation/pages/inbox.html",
    "/sw.js": "applications/main-site/public/sw.js",
    "/manifest.webmanifest": "applications/main-site/public/manifest.webmanifest",
    "/robots.txt": "applications/main-site/public/robots.txt",
    "/Alysum-3.png": "applications/main-site/public/Alysum-3.png",
    "/discord-logo.png": "applications/main-site/public/discord-logo.png",
}

PAGES = {
    "/worldbuilding": "applications/worldbuilding/pages/encyclopedia.html",
    "/tutorial": "applications/tutorial/pages/guide.html",
    "/story-bible-selection-preview": "applications/editor/pages/story-bible-preview.html",
    "/story-bible": "applications/encyclopedia/pages/story-bible.html",
    "/connections": "applications/connections/pages/connections.html",
    "/author": "applications/library/pages/author.html",
    "/inbox": "applications/notifications/pages/inbox.html",
    "/reader": "applications/reader/pages/home.html",
    "/reader/discover": "applications/library/pages/library.html",
    "/reader/shelf": "applications/library/pages/library.html",
    "/reader/profile": "applications/main-site/pages/overview.html",
    "/reader/settings": "applications/main-site/pages/settings.html",
    "/reader/updates": "applications/updates/pages/updates.html",
    "/reader/inbox": "applications/notifications/pages/inbox.html",
    "/reader/connections": "applications/connections/pages/connections.html",
    "/updates": "applications/updates/pages/updates.html",
    "/write-update": "applications/updates/pages/write-update.html",
    "/studio": "applications/studio/pages/studio.html",
    "/editor": "applications/editor/pages/editor.html",
    "/book-invite": "applications/editor/pages/book-invite.html",
    "/word-wars-lobby": "applications/word-wars/pages/word-wars-lobby.html",
    "/word-wars": "applications/word-wars/pages/word-wars.html",
    "/library": "applications/library/pages/library.html",
    "/shared-section": "applications/excerpts/pages/read.html",
    "/book": "applications/library/pages/book.html",
    "/read": "applications/library/pages/read.html",
    "/publish": "applications/studio/pages/publish.html",
    "/login": "applications/main-site/pages/login.html",
    "/signup": "applications/main-site/pages/signup.html",
    "/settings": "applications/main-site/pages/settings.html",
    "/overview": "applications/main-site/pages/overview.html",
    "/editor-preview": "applications/main-site/pages/editor-preview.html",
    "/reset-password": "applications/main-site/pages/reset-password.html",
    "/privacy-policy": "applications/main-site/pages/privacy-policy.html",
    "/terms-of-service": "applications/main-site/pages/terms-of-service.html",
    "/statistics-spec": "applications/main-site/pages/statistics-spec.html",
    "/roadmap": "applications/main-site/pages/roadmap-handoff.html",
    "/artist": "applications/artist/pages/hub.html",
    "/artist-gallery": "applications/artist/pages/gallery.html",
    "/artist-character": "applications/artist/pages/character.html",
    "/artist-profile": "applications/artist/pages/profile.html",
    "/art-marketplace": "applications/main-site/pages/art-marketplace.html",
    "/artist-shop": "applications/artist/pages/shop.html",
    "/character": "applications/artist/pages/public-character.html",
}


def public_to_file(url_path: str) -> Path:
    clean = unquote(urlparse(url_path).path)
    if clean in ("/", "/index.html"):
        return ROOT / "applications/main-site/pages/index.html"
    if clean in EXACT:
        return ROOT / EXACT[clean]
    if clean.startswith("/js/signup/"):
        return ROOT / "applications/main-site/signup" / clean[len("/js/signup/") :]
    if clean.startswith("/js/settings/"):
        return ROOT / "applications/main-site/settings" / clean[len("/js/settings/") :]
    if clean.startswith("/js/studio/"):
        return ROOT / "applications/studio/page-ui" / clean[len("/js/studio/") :]
    if clean.startswith("/js/artist/"):
        return ROOT / "applications/artist/page-ui" / clean[len("/js/artist/") :]
    if clean.startswith("/js/editor/"):
        return ROOT / "applications/editor/page-ui" / clean[len("/js/editor/") :]
    if clean.startswith("/js/word-wars/"):
        return ROOT / "applications/word-wars/page-ui" / clean[len("/js/word-wars/") :]
    if clean.startswith("/js/library/"):
        return ROOT / "applications/library/page-ui" / clean[len("/js/library/") :]
    if clean.startswith("/js/statistics-ui/"):
        return ROOT / "applications/main-site/statistics-ui" / clean[len("/js/statistics-ui/") :]
    if clean.startswith("/js/"):
        name = clean[len("/js/") :]
        if name.startswith("homepage"):
            return ROOT / "applications/main-site/homepage" / name
        if name.startswith("login"):
            return ROOT / "applications/main-site/login" / name
        return ROOT / "applications/main-site/page-ui" / name
    if clean.startswith("/css/homepage/"):
        return ROOT / "applications/main-site/homepage/homepage-css" / clean[len("/css/homepage/") :]
    if clean.startswith("/css/login/"):
        return ROOT / "applications/main-site/login/login-css" / clean[len("/css/login/") :]
    if clean.startswith("/css/signup/"):
        return ROOT / "applications/main-site/signup/signup-css" / clean[len("/css/signup/") :]
    if clean.startswith("/css/settings/"):
        return ROOT / "applications/main-site/settings/settings-css" / clean[len("/css/settings/") :]
    if clean.startswith("/css/studio/"):
        return ROOT / "applications/studio/studio-css" / clean[len("/css/studio/") :]
    if clean.startswith("/css/artist/"):
        return ROOT / "applications/artist/artist-css" / clean[len("/css/artist/") :]
    if clean.startswith("/css/editor/"):
        return ROOT / "applications/editor/editor-css" / clean[len("/css/editor/") :]
    if clean.startswith("/css/word-wars/"):
        return ROOT / "applications/word-wars/word-wars-css" / clean[len("/css/word-wars/") :]
    if clean.startswith("/css/library/"):
        return ROOT / "applications/library/library-css" / clean[len("/css/library/") :]
    if clean.startswith("/css/statistics-ui/"):
        return ROOT / "applications/main-site/statistics-ui" / clean[len("/css/statistics-ui/") :]
    if clean.startswith("/css/"):
        return ROOT / "applications/main-site/pages-css" / clean[len("/css/") :]
    if clean.startswith("/assets/"):
        return ROOT / "applications/main-site/assets" / clean[len("/assets/") :]
    if clean.startswith(("/site-appearance/", "/core/")):
        return ROOT / clean[1:]
    if clean in PAGES:
        return ROOT / PAGES[clean]
    if clean == "/studio.html":
        return ROOT / "applications/studio/pages/studio.html"
    if clean == "/editor.html":
        return ROOT / "applications/editor/pages/editor.html"
    if clean == "/book-invite.html":
        return ROOT / "applications/editor/pages/book-invite.html"
    if clean == "/word-wars-lobby.html":
        return ROOT / "applications/word-wars/pages/word-wars-lobby.html"
    if clean == "/word-wars.html":
        return ROOT / "applications/word-wars/pages/word-wars.html"
    if clean == "/roadmap.html":
        return ROOT / "applications/main-site/pages/roadmap-handoff.html"
    if clean.endswith(".html") and "/" not in clean[1:]:
        return ROOT / "applications/main-site/pages" / clean[1:]
    return ROOT / clean[1:]


REDIRECTS = {}


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        parsed = urlparse(self.path)
        path = unquote(parsed.path)
        clean = path.rstrip("/") or "/"
        if clean in REDIRECTS:
            dest = REDIRECTS[clean]
            if parsed.query:
                dest = f"{dest}?{parsed.query}"
            self.send_response(301)
            self.send_header("Location", dest)
            self.end_headers()
            return
        if path.endswith(".html") and "/" not in path[1:]:
            dest = "/" if path in ("/index.html", "/") else path[: -len(".html")]
            # Pretty-URL 308 through the service worker fails the first click
            # into editor/studio ("connection fails"; reload then works).
            if dest not in PAGES and dest != "/":
                if parsed.query:
                    dest = f"{dest}?{parsed.query}"
                self.send_response(308)
                self.send_header("Location", dest)
                self.end_headers()
                return
        file_path = public_to_file(self.path)
        try:
            file_path.resolve().relative_to(ROOT)
        except ValueError:
            self.send_error(403)
            return
        if not file_path.is_file():
            self.send_error(404)
            return
        data = file_path.read_bytes()
        content_type = TYPES.get(file_path.suffix, "application/octet-stream")
        self.send_response(200)
        self.send_header("Content-Type", content_type)
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_POST(self):
        path = unquote(urlparse(self.path).path)
        name = path[5:].split("/")[0] if path.startswith("/api/") else ""
        api_js = ROOT / "api" / f"{name}.js"
        runner = ROOT / "core/server/run-api.js"
        if not name or not api_js.is_file() or not runner.is_file():
            self.send_error(404)
            return
        length = int(self.headers.get("Content-Length") or 0)
        raw = self.rfile.read(length) if length else b"{}"
        try:
            parsed_body = json.loads(raw.decode("utf-8") or "{}")
        except Exception:
            parsed_body = {}
        payload = json.dumps({
            "headers": {str(k).lower(): v for k, v in self.headers.items()},
            "body": parsed_body,
        }).encode("utf-8")
        try:
            proc = subprocess.run(
                ["node", str(runner), str(api_js)],
                input=payload,
                capture_output=True,
                cwd=str(ROOT),
                timeout=60,
            )
        except FileNotFoundError:
            data = b'{"error":"Node is required for /api locally."}'
            self.send_response(501)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
            return
        except subprocess.TimeoutExpired:
            data = b'{"error":"API timed out."}'
            self.send_response(504)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
            return
        out = proc.stdout.decode("utf-8", errors="replace").strip()
        try:
            msg = json.loads(out or "{}")
            status = int(msg.get("status") or 500)
            text = msg.get("body")
            data = (text if isinstance(text, str) else json.dumps(text or "")).encode("utf-8")
        except Exception:
            err = (proc.stderr.decode("utf-8", errors="replace") or "API handler failed.")[:400]
            status = 500
            data = json.dumps({"error": err}).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def log_message(self, format, *args):
        print("%s - %s" % (self.address_string(), format % args))


if __name__ == "__main__":
    server = ThreadingHTTPServer((HOST, PORT), Handler)
    print(f"Alysum local preview: http://127.0.0.1:{PORT}/", flush=True)
    if HOST not in ("127.0.0.1", "::1", "localhost"):
        print(f"LAN (phone/other devices): http://{HOST}:{PORT}/ — use this PC's IP if HOST is 0.0.0.0", flush=True)
    server.serve_forever()
