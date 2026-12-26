"""Serve the three simulator apps to devices on the same Wi-Fi.

Run:  python serve.py      (stop with Ctrl+C)
"""
import http.server
import os
import socket
from functools import partial

PORT = 8000
ROOT = os.path.dirname(os.path.abspath(__file__))
APPS = {"trade-app": "Trade", "crypto-app": "Crypto", "broker-app": "Broker", "bank-app": "Demo bank"}
MENU = (
    '<!DOCTYPE html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
    '<title>Simulators</title><body style="background:#111;font:22px sans-serif;text-align:center;padding-top:80px">'
    + "".join(f'<p><a style="color:#fff" href="/{d}/">{n} simulator</a></p>' for d, n in APPS.items())
).encode()


class Handler(http.server.SimpleHTTPRequestHandler):
    def send_head(self):
        path = self.path.split("?")[0]
        if path == "/":
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(MENU)))
            self.end_headers()
            import io
            return io.BytesIO(MENU)
        # only the app folders are shared, nothing else next to this file
        real = os.path.realpath(self.translate_path(self.path))
        if not any(real == p or real.startswith(p + os.sep) for p in (os.path.join(ROOT, d) for d in APPS)):
            self.send_error(404)
            return None
        return super().send_head()

    def list_directory(self, path):
        self.send_error(404)
        return None

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")  # phones pick up new versions
        super().end_headers()


def lan_ip():
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
        try:
            s.connect(("10.255.255.255", 1))  # sends nothing, only picks the Wi-Fi interface
            return s.getsockname()[0]
        except OSError:
            return "127.0.0.1"


if __name__ == "__main__":
    server = http.server.ThreadingHTTPServer(("0.0.0.0", PORT), partial(Handler, directory=ROOT))
    print(f"On this computer: http://localhost:{PORT}")
    print(f"On your phone:    http://{lan_ip()}:{PORT}")
    print("Keep this window open. Ctrl+C to stop.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
