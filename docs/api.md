# Local API

All requests use the same origin as the app. Write requests require `Content-Type: application/json`. Responses are JSON except report photos. Errors return `{ "error": "Human-readable message" }` with a non-2xx status.

| Method | Endpoint | Behavior |
| --- | --- | --- |
| GET | `/api/initiatives` | List initiatives |
| GET | `/api/initiatives/{id}` | Read one initiative |
| POST | `/api/initiatives` | Create; returns `{ "id": "…" }` |
| PUT | `/api/initiatives/{id}` | Replace editable fields |
| DELETE | `/api/initiatives/{id}` | Delete an empty initiative; send `{}` |
| GET | `/api/reports` | List report metadata without photo bytes |
| GET | `/api/reports/{id}` | Read one report |
| POST | `/api/reports` | Create; returns `{ "id": "…" }` |
| PUT | `/api/reports/{id}` | Replace editable fields |
| DELETE | `/api/reports/{id}` | Delete report and photo; send `{}` |
| GET | `/api/reports/{id}/photo` | Original photo bytes, or 404 |

## Initiative fields

```json
{
  "name": "Neighborhood Paws",
  "description": "Help missing pets return home.",
  "category": "pets"
}
```

`name`: required, up to 80 characters. `description`: optional, up to 500. `category`: `pets`, `people`, or `general`. Categories cannot change while the initiative has reports.

## Report fields

```json
{
  "initiative_id": "pets",
  "name": "Luna",
  "kind": "cat",
  "status": "missing",
  "location": "San Rafael, Heredia",
  "last_seen": "2026-01-01",
  "description": "Gray cat with a green collar.",
  "contact": "family@example.test"
}
```

Required fields: `initiative_id`, `name` (100 characters), `kind`, `status`, `location` (200), `last_seen` (ISO date, not in the future), `description` (3,000), and `contact` (200). Whitespace-only required values are rejected.

| Initiative category | Allowed report kinds |
| --- | --- |
| `pets` | `dog`, `cat`, `other_pet` |
| `people` | `person` |
| `general` | `other` |

Statuses: `missing`, `spotted`, `reunited`. A people report also requires `"consent": true` on every save.

Optional `photo`: a base64 data URL with MIME type `image/jpeg`, `image/png`, or `image/webp`. The decoded file must be at most 4 MB, and its file signature must match the declared type. The request body limit is 6 MB. These basic checks do not re-encode or fully decode images.

On update, omit `photo` to preserve the existing photo; send `null` to remove it. List and detail responses include `has_photo`, `created_at`, and `updated_at` instead of the binary photo. Photo reads are separate to avoid loading all original photos in JSON.

Success statuses are 200 or 201. Validation errors use 400, missing resources 404, unsupported operations 405, and attempts to delete a nonempty initiative 409. Multi-field updates roll back when validation fails.

This API has no authentication and is intended for the loopback-only application.
