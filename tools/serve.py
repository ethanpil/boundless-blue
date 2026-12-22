"""No-cache static dev server (browsers otherwise keep serving stale ES modules).
index.html asks for the bundles in dist/; this server sends those requests to the modules in src/, so an edit shows on
the next reload. With "built" as the third argument it serves dist/ as the live site does.
Usage: python tools/serve.py [port] [root] [built]   (defaults: 8100, repo root)"""
import functools, http.server, os, sys

built = len(sys.argv) > 3 and sys.argv[3] == 'built'

class Handler(http.server.SimpleHTTPRequestHandler):
    def do_GET(self):
        path = self.path.split('?')[0]
        if not built and path.startswith('/dist/'):
            self.send_response(302)
            self.send_header('Location', '/src/' + path[6:])
            self.end_headers()
        else:
            super().do_GET()
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()
    def log_message(self, *a):
        pass

port = int(sys.argv[1]) if len(sys.argv) > 1 else 8100
root = sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
http.server.ThreadingHTTPServer(('', port), functools.partial(Handler, directory=root)).serve_forever()
