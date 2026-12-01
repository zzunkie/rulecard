# Serves items.json to the local builder page and stores each run's result in runs/<id>.json.
import json
import re
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

HERE = Path(__file__).parent
RUNS = HERE / "runs"
RUNS.mkdir(exist_ok=True)


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def _cors(self):
        self.send_header("Access-Control-Allow-Origin", "http://127.0.0.1:8105")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")

    def do_OPTIONS(self):
        self.send_response(204)
        self._cors()
        self.end_headers()

    def do_GET(self):
        m = re.fullmatch(r"/has/([0-9]+)", self.path)
        if m:
            self.send_response(200 if (RUNS / f"{m.group(1)}.json").exists() else 404)
            self._cors()
            self.end_headers()
            return
        if self.path.split("?")[0] != "/items.json":
            self.send_response(404)
            self._cors()
            self.end_headers()
            return
        body = (HERE / "items.json").read_bytes()
        self.send_response(200)
        self._cors()
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        m = re.fullmatch(r"/result/([0-9]+)", self.path)
        if not m:
            self.send_response(404)
            self._cors()
            self.end_headers()
            return
        data = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        (RUNS / f"{m.group(1)}.json").write_text(json.dumps(data, indent=1, ensure_ascii=False))
        self.send_response(200)
        self._cors()
        self.end_headers()
        self.wfile.write(b"ok")


HTTPServer(("127.0.0.1", 8197), Handler).serve_forever()
