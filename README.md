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
| GET | `/api/users?role=student` | List profiles available for instant role switching |
| DELETE | `/api/registrations/<registration_id>?user_id=<uuid>` | Cancel a registration and return its seat |
| POST | `/api/events` | Create an event with `organizer_id`, `title`, `capacity`, and `status` |
| PATCH | `/api/events/<event_id>` | Edit title, capacity, or open/closed status |
| DELETE | `/api/events/<event_id>?organizer_id=<uuid>` | Delete an event and its registrations |

CORS is enabled for all origins. No authentication is implemented; user and organizer IDs are supplied by the caller. The UI's Student switch includes database users with the existing `attendee` role.

## Deploy on Render

The repository includes `render.yaml`. In Render, create a Blueprint from the GitHub repository and set these environment variables for the web service:

- `SUPABASE_URL`
- `SUPABASE_PUBLISHABLE_KEY`

The Blueprint uses `backend/` as the service root, installs `backend/requirements.txt`, and starts the app with Gunicorn.

## Frontend

The React/Vite app is in `frontend/` and the repository pins Node.js 22.12.0 for Render. For local development, start the Flask API, then run:

```powershell
cd frontend
npm ci
npm run dev
```

Copy `frontend/.env.example` to `frontend/.env` if the API is not at `http://127.0.0.1:5000`, and set `VITE_API_URL` to the backend base URL. The Render Blueprint also defines the frontend as a static site; set its `VITE_API_URL` to the deployed Flask service URL.

For Vercel, import the repository with **Root Directory** set to `frontend`. The included `frontend/vercel.json` sets Vite, `npm ci --include=dev`, `npm run build`, the `dist` output directory, and an SPA rewrite to `index.html`. Add `VITE_API_URL` in Vercel's Production and Preview environments with `https://campusconnect-4z3j.onrender.com` (the backend origin, without `/api`). The app refuses non-HTTPS API URLs in production and displays an actionable error if the variable is missing.

Before using registrations, apply [`database/registration_capacity.sql`](database/registration_capacity.sql) in the Supabase SQL Editor. It adds unique and lookup indexes, exact registration counts, atomic RPCs for registration, event edits, and event deletion, and the RLS/grants required by the no-login app. Registration inserts and event edits/deletes use atomic RPCs; the app uses the publishable key and does not authenticate users.

Run the local workflow checks with `npm test` from `frontend/` and `python -m unittest discover -s tests -v` from `backend/`.

Because the API uses the Supabase publishable key without user authentication, the Supabase `anon` role needs `SELECT` on `users`, `events`, and `registrations`, `INSERT` and `DELETE` on `registrations`, `INSERT`/`UPDATE`/`DELETE` on `events`, and `EXECUTE` on the three RPCs in the migration. Row Level Security policies must let the anonymous registration count read all event registrations; otherwise the API cannot enforce capacity correctly. Keep the service-role key out of this app and out of GitHub.
