#!/usr/bin/env python3
"""Start Crownfield on your computer and print the address to open.

    python3 serve.py            # http://localhost:8080
    python3 serve.py 9000       # another port

Phones on the same Wi-Fi can open the "On your network" address in Safari/Chrome.
"""
import http.server, os, socket, sys

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8080
os.chdir(os.path.dirname(os.path.abspath(__file__)))


def lan_ip():
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(('10.255.255.255', 1))
        return s.getsockname()[0]
    except OSError:
        return None
    finally:
        s.close()


class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript', '.webp': 'image/webp', '.woff2': 'font/woff2'}

    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')
        super().end_headers()

    def log_message(self, *args):
        pass


if __name__ == '__main__':
    with http.server.ThreadingHTTPServer(('0.0.0.0', PORT), Handler) as httpd:
        print('Crownfield is running.')
        print(f'  On this computer : http://localhost:{PORT}')
        ip = lan_ip()
        if ip:
            print(f'  On your network  : http://{ip}:{PORT}   (open this on your iPhone, same Wi-Fi)')
        print('Press Ctrl+C to stop.')
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print('\nStopped.')
