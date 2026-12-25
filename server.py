"""Aid Network: local server, JSON API, and SQLite storage, without dependencies."""
import argparse
import base64
import binascii
from contextlib import contextmanager
from datetime import date, datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import sqlite3
from urllib.parse import urlsplit
import uuid

ROOT = Path(__file__).resolve().parent
MAX_PHOTO = 4 * 1024 * 1024
MAX_BODY = 6 * 1024 * 1024
KINDS = {"pets": {"dog", "cat", "other_pet"}, "people": {"person"}, "general": {"other"}}


class Invalid(ValueError):
    pass


def required(data, key, limit=200):
    value = data.get(key, "")
    if not isinstance(value, str) or not value.strip() or len(value.strip()) > limit:
        raise Invalid(f"The {key} field is required and allows up to {limit} characters.")
    return value.strip()


def optional(data, key, limit=200):
    value = data.get(key, "")
    if not isinstance(value, str) or len(value) > limit:
        raise Invalid(f"The {key} field allows up to {limit} characters.")
    return value.strip()


def photo_data(value):
    if value is None or value == "":
        return None, None
    if not isinstance(value, str) or "," not in value:
        raise Invalid("The photo is not valid.")
    header, encoded = value.split(",", 1)
    supported = {"data:image/jpeg;base64": "image/jpeg", "data:image/png;base64": "image/png", "data:image/webp;base64": "image/webp"}
    if header not in supported:
        raise Invalid("Use a JPG, PNG, or WebP photo.")
    try:
        raw = base64.b64decode(encoded, validate=True)
    except (ValueError, binascii.Error):
        raise Invalid("Could not read the photo.")
    valid = (header == "data:image/jpeg;base64" and raw.startswith(b"\xff\xd8\xff")) or (header == "data:image/png;base64" and raw.startswith(b"\x89PNG\r\n\x1a\n")) or (header == "data:image/webp;base64" and raw.startswith(b"RIFF") and raw[8:12] == b"WEBP")
    if not valid or len(raw) > MAX_PHOTO:
        raise Invalid("The photo must be JPG, PNG, or WebP and no larger than 4 MB.")
    return supported[header], raw


@contextmanager
def connect(path):
    db = sqlite3.connect(path, timeout=15)
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys = ON")
    try:
        with db:
            yield db
    finally:
        db.close()


def initialize(path):
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    with connect(path) as db:
        db.executescript("""
        PRAGMA journal_mode = WAL;
        CREATE TABLE IF NOT EXISTS initiatives (
            id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL,
            category TEXT NOT NULL CHECK(category IN ('pets','people','general')),
            created_at TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS reports (
            id TEXT PRIMARY KEY, initiative_id TEXT NOT NULL REFERENCES initiatives(id),
            name TEXT NOT NULL, kind TEXT NOT NULL, status TEXT NOT NULL,
            location TEXT NOT NULL, last_seen TEXT NOT NULL, description TEXT NOT NULL,
            contact TEXT NOT NULL, photo_mime TEXT, photo BLOB,
            created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
        CREATE INDEX IF NOT EXISTS reports_initiative ON reports(initiative_id);
        """)
        now = datetime.now(timezone.utc).isoformat()
        if db.execute("PRAGMA user_version").fetchone()[0] == 0:
            db.executemany("INSERT OR IGNORE INTO initiatives VALUES (?,?,?,?,?)", [
                ("pets", "Paws Back Home", "Helping missing dogs and cats find their way home.", "pets", now),
                ("people", "People We’re Looking For", "Missing-person information shared by families.", "people", now),
            ])
            db.execute("PRAGMA user_version = 1")


class Handler(BaseHTTPRequestHandler):
    server_version = "AidNetwork/0.1"

    def respond(self, status, value, mime="application/json; charset=utf-8"):
        body = json.dumps(value, ensure_ascii=False).encode() if mime.startswith("application/json") else value
        self.send_response(status)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Security-Policy", "default-src 'self'; img-src 'self' data: blob:; style-src 'self'; font-src 'self'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
        self.end_headers()
        self.wfile.write(body)

    def read_json(self):
        if self.headers.get("Origin") and urlsplit(self.headers["Origin"]).netloc != self.headers.get("Host"):
            raise Invalid("Request origin not allowed.")
        if self.headers.get_content_type() != "application/json":
            raise Invalid("JSON is required.")
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 < size <= MAX_BODY:
                raise Invalid("The request is empty or exceeds the 6 MB limit.")
            data = json.loads(self.rfile.read(size))
        except (ValueError, UnicodeDecodeError) as error:
            raise Invalid("The JSON request is invalid.") from error
        if not isinstance(data, dict):
            raise Invalid("Expected a JSON object.")
        return data

    def do_GET(self):
        self.dispatch("GET")

    def do_POST(self):
        self.dispatch("POST")

    def do_PUT(self):
        self.dispatch("PUT")

    def do_DELETE(self):
        self.dispatch("DELETE")

    def dispatch(self, method):
        try:
            self.route(method)
        except Invalid as error:
            self.respond(400, {"error": str(error)})
        except sqlite3.IntegrityError:
            self.respond(409, {"error": "The operation conflicts with existing data."})
        except Exception:
            import traceback
            traceback.print_exc()
            self.respond(500, {"error": "Could not complete the operation. Please try again."})

    def route(self, method):
        path = urlsplit(self.path).path
        if not path.startswith("/api/"):
            files = {"/": "index.html", "/app.js": "app.js", "/style.css": "style.css", "/font-400.ttf": "font-400.ttf", "/font-500.ttf": "font-500.ttf", "/font-600.ttf": "font-600.ttf"}
            target = ROOT / "static" / files.get(path, "missing")
            if method != "GET" or path not in files or not target.is_file():
                return self.respond(404, {"error": "Not found."})
            mime = {".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".ttf": "font/ttf"}[target.suffix]
            return self.respond(200, target.read_bytes(), mime)
        parts = path.strip("/").split("/")
        resource = parts[1] if len(parts) > 1 else ""
        key = parts[2] if len(parts) > 2 else None
        if resource not in {"initiatives", "reports"} or len(parts) > 4:
            return self.respond(404, {"error": "Not found."})
        with connect(self.server.db_path) as db:
            if method == "GET" and resource == "reports" and len(parts) == 4 and parts[3] == "photo":
                row = db.execute("SELECT photo, photo_mime FROM reports WHERE id=?", (key,)).fetchone()
                if row and row["photo"]:
                    return self.respond(200, row["photo"], row["photo_mime"])
                return self.respond(404, {"error": "Photo not found."})
            if len(parts) > 3:
                return self.respond(404, {"error": "Not found."})
            columns = "*" if resource == "initiatives" else "id, initiative_id, name, kind, status, location, last_seen, description, contact, created_at, updated_at, (photo IS NOT NULL) AS has_photo"
            if method == "GET":
                rows = db.execute(f"SELECT {columns} FROM {resource}" + (" WHERE id=?" if key else " ORDER BY created_at DESC, id"), (key,) if key else ()).fetchall()
                if key and not rows:
                    return self.respond(404, {"error": "Not found."})
                return self.respond(200, dict(rows[0]) if key else [dict(row) for row in rows])
            existing = db.execute(f"SELECT id FROM {resource} WHERE id=?", (key,)).fetchone() if key else None
            if method in {"PUT", "DELETE"} and not existing:
                return self.respond(404, {"error": "Not found."})
            if method == "DELETE":
                # DELETE requires a JSON body as a cross-origin request safeguard.
                self.read_json()
                if resource == "initiatives" and db.execute("SELECT 1 FROM reports WHERE initiative_id=?", (key,)).fetchone():
                    return self.respond(409, {"error": "Delete or move the reports before deleting the initiative."})
                db.execute(f"DELETE FROM {resource} WHERE id=?", (key,))
                db.commit()
                return self.respond(200, {"deleted": key})
            if method not in {"POST", "PUT"} or (method == "POST" and key):
                return self.respond(405, {"error": "Method not allowed."})
            data = self.read_json()
            now = datetime.now(timezone.utc).isoformat()
            key = key or uuid.uuid4().hex
            if resource == "initiatives":
                name = required(data, "name", 80)
                description = optional(data, "description", 500)
                category = required(data, "category")
                if category not in KINDS:
                    raise Invalid("Choose pets, people, or general.")
                previous = db.execute("SELECT category FROM initiatives WHERE id=?", (key,)).fetchone()
                if previous and previous[0] != category and db.execute("SELECT 1 FROM reports WHERE initiative_id=?", (key,)).fetchone():
                    raise Invalid("You cannot change the type of an initiative with reports.")
                if method == "POST":
                    db.execute("INSERT INTO initiatives VALUES (?,?,?,?,?)", (key, name, description, category, now))
                else:
                    db.execute("UPDATE initiatives SET name=?,description=?,category=? WHERE id=?", (name, description, category, key))
            else:
                initiative_id = required(data, "initiative_id")
                initiative = db.execute("SELECT category FROM initiatives WHERE id=?", (initiative_id,)).fetchone()
                if not initiative:
                    raise Invalid("The initiative does not exist.")
                kind = required(data, "kind")
                if kind not in KINDS[initiative[0]]:
                    raise Invalid("The report type does not match this initiative.")
                status = required(data, "status")
                if status not in {"missing", "spotted", "reunited"}:
                    raise Invalid("Invalid status.")
                last_seen = required(data, "last_seen")
                try:
                    when = date.fromisoformat(last_seen)
                except ValueError:
                    raise Invalid("Invalid date.")
                if when > date.today():
                    raise Invalid("The date cannot be in the future.")
                if initiative[0] == "people" and data.get("consent") is not True:
                    raise Invalid("Confirm that you have authorization to share this person’s report.")
                values = (initiative_id, required(data, "name", 100), kind, status, required(data, "location", 200), last_seen, required(data, "description", 3000), required(data, "contact", 200))
                if method == "POST":
                    mime, photo = photo_data(data.get("photo"))
                    db.execute("INSERT INTO reports VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)", (key, *values, mime, photo, now, now))
                else:
                    db.execute("UPDATE reports SET initiative_id=?,name=?,kind=?,status=?,location=?,last_seen=?,description=?,contact=?,updated_at=? WHERE id=?", (*values, now, key))
                    if "photo" in data:
                        mime, photo = photo_data(data["photo"])
                        db.execute("UPDATE reports SET photo_mime=?,photo=? WHERE id=?", (mime, photo, key))
            db.commit()
            return self.respond(201 if method == "POST" else 200, {"id": key})


def make_server(db_path, host="127.0.0.1", port=8000):
    initialize(db_path)
    server = ThreadingHTTPServer((host, port), Handler)
    server.db_path = str(db_path)
    return server


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Aid Network — local community support app")
    parser.add_argument("--port", type=int, default=8000)
    parser.add_argument("--db", default=str(ROOT / "data" / "aid-network.db"))
    args = parser.parse_args()
    server = make_server(args.db, port=args.port)
    print(f"Aid Network: http://127.0.0.1:{server.server_port}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
