# campusConnect API

Flask API for browsing campus events and managing registrations. Data is stored in Supabase.

## Run locally

Use Python 3.12 or newer. From the repository root:

```powershell
cd backend
py -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
```

Set `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` in `backend/.env`, then start the server:

```powershell
flask --app app run --debug
```

## API routes

| Method | Route | Notes |
| --- | --- | --- |
| GET | `/api/events` | List events |
| GET | `/api/events/<event_id>` | Get one event |
| POST | `/api/registrations` | JSON body: `user_id`, `event_id`; returns 201 or 409 |
| GET | `/api/me/registrations?user_id=<uuid>` | List registrations for the supplied user |
| GET | `/api/events/<event_id>/registrations?organizer_id=<uuid>` | List attendees after checking organizer ID |

CORS is enabled for all origins. No authentication is implemented; user and organizer IDs are supplied by the caller.

## Deploy on Render

The repository includes `render.yaml`. In Render, create a Blueprint from the GitHub repository and set these environment variables for the web service:

- `SUPABASE_URL`
- `SUPABASE_PUBLISHABLE_KEY`

The Blueprint uses `backend/` as the service root, installs `backend/requirements.txt`, and starts the app with Gunicorn.

Because the API uses the Supabase publishable key without user authentication, the Supabase tables must have grants and Row Level Security policies that allow the intended `anon` operations. Keep the service-role key out of this app and out of GitHub.
