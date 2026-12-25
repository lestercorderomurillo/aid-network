# Aid Network

A small, working foundation for community support systems. Create initiatives with their own reports, starting with missing pets and missing people. The app, API messages, and documentation are in English.

## Run locally

Requires Python 3.10 or newer. No package installation, API keys, Node.js, or external services are needed to run the app.

```bash
cd /mnt/M2_1/Projects/Repositories/aid-network
python3 server.py
```

Open **http://127.0.0.1:8000**. Stop with `Ctrl+C`.

Optional settings:

```bash
python3 server.py --port 8080 --db ./data/my-community.db
```

The first run creates two initiatives, **Paws Back Home** and **People We’re Looking For**, with no fictional reports. You can rename or delete them and create more initiatives.

## Included

- Create, view, edit, and delete initiatives and reports.
- Initiative types: pets, people, and general support. Report types follow the selected initiative.
- Missing dogs, cats, other pets, and people, with name, description, last known location, date last seen, and contact information.
- One optional JPG, PNG, or WebP photo per report, up to 4 MB. Replace or remove it when editing.
- Search by name, location, or description, ignoring accents and letter case. Combine category, initiative, and status filters.
- Missing, spotted, and reunited statuses, plus a separate reunions view.
- Confirmation before deleting records. Initiatives with reports cannot be deleted or change their type; move or delete those reports first.
- Explicit authorization confirmation when saving a missing-person report.
- Responsive layout, keyboard-accessible dialogs, empty states, and recoverable error messages.
- SQLite persistence for records and photos. Fonts are included locally under the SIL Open Font License in `static/OFL.txt`.

## Storage and scope

The default database is `data/aid-network.db`; it is excluded from Git. Reports and photos stay on this computer and survive restarts. For a backup, stop the server and copy the database. A custom database path is supported through `--db`.

This is a **local CRUD MVP**, bound to `127.0.0.1`. It does not include user accounts, permissions, public hosting, notifications, maps, or AI image search. Anyone using this local installation can edit its records. Before a shared deployment, add authentication, ownership checks, moderation, and a production server. Keep sensitive personal information limited to what the family authorizes.

The current search uses report text. No AI service is called, and the app does not identify people from photos. See [the roadmap](docs/roadmap.md) for expansion options.

## Development

```text
server.py           Standard-library HTTP server, validation, JSON API, SQLite
static/index.html   App shell and accessible dialogs
static/app.js       Views, forms, uploads, filters, and API client
static/style.css    Responsive interface and local font definitions
tests/test_api.py   API integration and persistence tests
docs/               API reference, roadmap, design and verification notes
```

Run the API integration tests:

```bash
python3 -m unittest discover -s tests -v
```

The tests use temporary databases and loopback ports. No real reports are created in the app database.

The project is initialized as an independent local Git repository. No remote repository or deployment is configured.
