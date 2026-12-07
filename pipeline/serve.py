"""No-cache static HTTP server for BD-Pedia (serves dist/ if built, else web/)."""
import argparse
import functools
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DIST_DIR = ROOT / "dist"
WEB_DIR = ROOT / "web"


class NoCacheHandler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
        self.send_header("Pragma", "no-cache")
        super().end_headers()


def main():
    parser = argparse.ArgumentParser(description="Serve BD-Pedia locally with no-cache headers.")
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--dir", type=str, default=None, help="Override static directory to serve")
    args = parser.parse_args()

    if args.dir:
        serve_dir = Path(args.dir).resolve()
    elif (DIST_DIR / "index.html").exists():
        serve_dir = DIST_DIR
    else:
        serve_dir = WEB_DIR

    handler = functools.partial(NoCacheHandler, directory=str(serve_dir))
    with ThreadingHTTPServer(("127.0.0.1", args.port), handler) as srv:
        print(f"Serving BD-Pedia ({serve_dir.name}/) on http://127.0.0.1:{args.port}/", flush=True)
        srv.serve_forever()


if __name__ == "__main__":
    main()
