"""Yerel geliştirme sunucusu: index.html'i ve /api/chat'i aynı anda sunar.

Kullanım:
    cp .env.example .env   # sonra .env'yi doldur
    python3 dev_server.py  # http://localhost:8000
"""

import json
import os
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent


def load_env(path):
    if not path.exists():
        return
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))


load_env(ROOT / ".env")
sys.path.insert(0, str(ROOT / "api"))
from chat import answer  # noqa: E402


HEADERS = {
    h["key"]: h["value"]
    for h in json.loads((ROOT / "vercel.json").read_text())["headers"][0]["headers"]
}


class DevHandler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=str(ROOT), **kw)

    def end_headers(self):
        for k, v in HEADERS.items():  # Vercel'deki güvenlik başlıklarının aynısı
            self.send_header(k, v)
        super().end_headers()

    def do_GET(self):
        # Yalnız arayüzü sun; .env, data/ ve kodu dışarı verme.
        path = self.path.split("?")[0]
        if path in ("/", "/index.html", "/app.js"):
            self.path = "/index.html" if path == "/" else path
            return super().do_GET()
        self.send_error(404)

    def do_POST(self):
        if self.path != "/api/chat":
            return self.send_error(404)
        if self.headers.get("Sec-Fetch-Site") not in (None, "same-origin", "none"):
            return self.send_error(403)
        try:
            length = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            length = 0
        if not 0 < length <= 20_000:
            return self.send_error(400)
        try:
            payload = json.loads(self.rfile.read(length))
        except (ValueError, RecursionError):
            payload = None
        status, obj = answer(payload)
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "8000"))
    if not os.environ.get("EVREN_API_KEY"):
        print("Uyarı: EVREN_API_KEY yok, sohbet 502 döner. .env dosyasını doldur.")
    print(f"http://localhost:{port}")
    ThreadingHTTPServer(("127.0.0.1", port), DevHandler).serve_forever()
