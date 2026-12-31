import os
from uuid import UUID

from dotenv import load_dotenv
from flask import Flask, jsonify, request
from postgrest import APIError
from supabase import Client, create_client

load_dotenv()

app = Flask(__name__)

supabase_url = os.environ.get("SUPABASE_URL")
supabase_key = os.environ.get("SUPABASE_PUBLISHABLE_KEY")
if not supabase_url or not supabase_key:
    raise RuntimeError("SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY must be set")

supabase: Client = create_client(supabase_url, supabase_key)


@app.after_request
def allow_cross_origin_requests(response):
    response.headers["Access-Control-Allow-Origin"] = "*"
    response.headers["Access-Control-Allow-Methods"] = "GET, POST, PATCH, DELETE, OPTIONS"
    response.headers["Access-Control-Allow-Headers"] = "Content-Type"
    return response


@app.route("/api/<path:_path>", methods=["OPTIONS"])
def options(_path):
    return "", 204


def error(message, status):
    return jsonify({"error": message}), status


def migration_required(exc):
    message = str(getattr(exc, "message", "")).lower()
    code = str(getattr(exc, "code", ""))
    return code == "PGRST202" or "schema cache" in message


def valid_uuid(value):
    try:
        return str(UUID(str(value)))
    except (ValueError, TypeError, AttributeError):
        return None


def find_user(user_id, role=None):
    query = supabase.table("users").select("id,email,role").eq("id", user_id)
    user = query.maybe_single().execute().data
    if user and role:
        actual_role = str(user.get("role", "")).lower()
        accepted_roles = {"student", "attendee"} if role.lower() == "student" else {role.lower()}
        if actual_role not in accepted_roles:
            return None
    return user


def event_with_count(event, registration_counts):
    count = registration_counts.get(event["id"], 0)
    capacity = event.get("capacity")
    return {
        **event,
        "registered_count": count,
        "available_seats": max(capacity - count, 0) if capacity is not None else None,
    }


def event_counts(event_ids):
    if not event_ids:
        return {}
    wanted = set(event_ids)
    try:
        rows = supabase.rpc("event_registration_counts", {}).execute().data
        return {
            row["event_id"]: row["registered_count"]
            for row in rows
            if row["event_id"] in wanted
        }
    except APIError:
        # Keep browse/detail reads working before the migration is applied.
        # The RPC is needed for exact unbounded totals; this fallback is fine
        # for smaller lists and disappears once the migration is installed.
        rows = (
            supabase.table("registrations")
            .select("event_id")
            .in_("event_id", event_ids)
            .execute()
            .data
        )
        counts = {}
        for row in rows:
            counts[row["event_id"]] = counts.get(row["event_id"], 0) + 1
        return counts


@app.get("/")
def index():
    return jsonify({"service": "campusConnect API"})


@app.get("/api/events")
def list_events():
    try:
        result = supabase.table("events").select("*").execute()
        counts = event_counts([event["id"] for event in result.data])
        return jsonify([event_with_count(event, counts) for event in result.data])
    except APIError as exc:
        return error(exc.message, 500)


@app.get("/api/users")
def list_users():
    role = request.args.get("role", "").strip().lower()
    if role not in {"student", "organizer"}:
        return error("role must be student or organizer", 400)
    try:
        result = (
            supabase.table("users")
            .select("id,email,role")
            .order("email")
            .execute()
        )
        accepted_roles = {"student", "attendee"} if role == "student" else {role}
        return jsonify([user for user in result.data if str(user.get("role", "")).lower() in accepted_roles])
    except APIError as exc:
        return error(exc.message, 500)


@app.get("/api/events/<event_id>")
def get_event(event_id):
    event_id = valid_uuid(event_id)
    if not event_id:
        return error("event id must be a valid UUID", 400)
    try:
        result = (
            supabase.table("events")
            .select("*")
            .eq("id", event_id)
            .maybe_single()
            .execute()
        )
        if not result.data:
            return error("event not found", 404)
        counts = event_counts([event_id])
        return jsonify(event_with_count(result.data, counts))
    except APIError as exc:
        return error(exc.message, 500)


@app.post("/api/registrations")
def create_registration():
    payload = request.get_json(silent=True) or {}
    if not isinstance(payload, dict):
        return error("request body must be a JSON object", 400)
    user_id = valid_uuid(payload.get("user_id"))
    event_id = valid_uuid(payload.get("event_id"))
    if not user_id or not event_id:
        return error("user_id and event_id must be valid UUIDs", 400)

    try:
        created = supabase.rpc(
            "register_for_event", {"p_user_id": user_id, "p_event_id": event_id}
        ).execute()
        row = created.data
        if isinstance(row, list):
            row = row[0] if row else None
        if not row:
            return error("registration could not be created", 500)
        return jsonify(row), 201
    except APIError as exc:
        message = exc.message.lower()
        if migration_required(exc):
            return error("Apply database/registration_capacity.sql in Supabase before using registration writes.", 503)
        if any(reason in message for reason in ("already registered", "at capacity", "closed", "unique", "duplicate")):
            return error(exc.message, 409)
        if "not found" in message:
            return error(exc.message, 404)
        return error(exc.message, 500)


@app.delete("/api/registrations/<registration_id>")
def delete_registration(registration_id):
    registration_id = valid_uuid(registration_id)
    user_id = valid_uuid(request.args.get("user_id"))
    if not registration_id or not user_id:
        return error("registration id and user_id must be valid UUIDs", 400)
    try:
        registration = (
            supabase.table("registrations")
            .select("id,user_id")
            .eq("id", registration_id)
            .maybe_single()
            .execute()
            .data
        )
        if not registration:
            return error("registration not found", 404)
        if registration["user_id"] != user_id:
            return error("registration does not belong to this user", 403)
        supabase.table("registrations").delete().eq("id", registration_id).execute()
        return jsonify({"deleted": True})
    except APIError as exc:
        return error(exc.message, 500)


@app.post("/api/events")
def create_event():
    payload = request.get_json(silent=True) or {}
    if not isinstance(payload, dict):
        return error("request body must be a JSON object", 400)
    organizer_id = valid_uuid(payload.get("organizer_id"))
    title = payload.get("title")
    capacity = payload.get("capacity")
    status = str(payload.get("status", "open")).lower()
    if not organizer_id or not isinstance(title, str) or not title.strip():
        return error("organizer_id and a non-empty title are required", 400)
    if not isinstance(capacity, int) or isinstance(capacity, bool) or capacity < 1:
        return error("capacity must be a positive integer", 400)
    if status not in {"open", "closed"}:
        return error("status must be open or closed", 400)
    try:
        organizer = find_user(organizer_id, "organizer")
        if not organizer:
            return error("organizer not found", 404)
        created = (
            supabase.table("events")
            .insert({"organizer_id": organizer_id, "title": title.strip(), "capacity": capacity, "status": status})
            .execute()
        )
        return jsonify(event_with_count(created.data[0], {})), 201
    except APIError as exc:
        return error(exc.message, 500)


@app.patch("/api/events/<event_id>")
def update_event(event_id):
    event_id = valid_uuid(event_id)
    payload = request.get_json(silent=True) or {}
    if not isinstance(payload, dict):
        return error("request body must be a JSON object", 400)
    organizer_id = valid_uuid(payload.get("organizer_id"))
    if not event_id or not organizer_id:
        return error("event id and organizer_id are required and must be valid UUIDs", 400)
    changes = {}
    if "title" in payload:
        title = payload["title"]
        if not isinstance(title, str) or not title.strip():
            return error("title must not be empty", 400)
        changes["title"] = title.strip()
    if "capacity" in payload:
        capacity = payload["capacity"]
        if not isinstance(capacity, int) or isinstance(capacity, bool) or capacity < 1:
            return error("capacity must be a positive integer", 400)
        changes["capacity"] = capacity
    if "status" in payload:
        status = str(payload["status"]).lower()
        if status not in {"open", "closed"}:
            return error("status must be open or closed", 400)
        changes["status"] = status
    if not changes:
        return error("provide title, capacity, or status to update", 400)
    try:
        event = (
            supabase.table("events")
            .select("id,organizer_id")
            .eq("id", event_id)
            .maybe_single()
            .execute()
            .data
        )
        if not event:
            return error("event not found", 404)
        if event["organizer_id"] != organizer_id:
            return error("only the event organizer can edit it", 403)
        updated = supabase.rpc(
            "update_event_details",
            {
                "p_event_id": event_id,
                "p_organizer_id": organizer_id,
                "p_title": changes.get("title"),
                "p_capacity": changes.get("capacity"),
                "p_status": changes.get("status"),
            },
        ).execute()
        counts = event_counts([event_id])
        row = updated.data[0] if isinstance(updated.data, list) else updated.data
        return jsonify(event_with_count(row, counts))
    except APIError as exc:
        message = exc.message.lower()
        if migration_required(exc):
            return error("Apply database/registration_capacity.sql in Supabase before editing events.", 503)
        if "capacity" in message:
            return error(exc.message, 409)
        if "not found" in message:
            return error(exc.message, 404)
        if "only the event organizer" in message:
            return error(exc.message, 403)
        return error(exc.message, 500)


@app.delete("/api/events/<event_id>")
def delete_event(event_id):
    event_id = valid_uuid(event_id)
    organizer_id = valid_uuid(request.args.get("organizer_id"))
    if not event_id or not organizer_id:
        return error("event id and organizer_id must be valid UUIDs", 400)
    try:
        event = (
            supabase.table("events")
            .select("id,organizer_id")
            .eq("id", event_id)
            .maybe_single()
            .execute()
            .data
        )
        if not event:
            return error("event not found", 404)
        if event["organizer_id"] != organizer_id:
            return error("only the event organizer can delete it", 403)
        supabase.rpc(
            "delete_event_with_registrations",
            {"p_event_id": event_id, "p_organizer_id": organizer_id},
        ).execute()
        return jsonify({"deleted": True})
    except APIError as exc:
        message = exc.message.lower()
        if migration_required(exc):
            return error("Apply database/registration_capacity.sql in Supabase before deleting events.", 503)
        if "not found" in message:
            return error(exc.message, 404)
        if "only the event organizer" in message:
            return error(exc.message, 403)
        return error(exc.message, 500)


@app.get("/api/me/registrations")
def my_registrations():
    user_id = valid_uuid(request.args.get("user_id"))
    if not user_id:
        return error("user_id query parameter must be a valid UUID", 400)
    try:
        result = (
            supabase.table("registrations")
            .select("*, events(*)")
            .eq("user_id", user_id)
            .execute()
        )
        event_ids = [row["events"]["id"] for row in result.data if row.get("events")]
        counts = event_counts(event_ids)
        for row in result.data:
            if row.get("events"):
                row["events"] = event_with_count(row["events"], counts)
        return jsonify(result.data)
    except APIError as exc:
        return error(exc.message, 500)


@app.get("/api/events/<event_id>/registrations")
def event_registrations(event_id):
    event_id = valid_uuid(event_id)
    organizer_id = valid_uuid(request.args.get("organizer_id"))
    if not event_id or not organizer_id:
        return error("event id and organizer_id query parameter must be valid UUIDs", 400)
    try:
        event_result = (
            supabase.table("events")
            .select("id,organizer_id")
            .eq("id", event_id)
            .maybe_single()
            .execute()
        )
        event = event_result.data
        if not event:
            return error("event not found", 404)
        if event["organizer_id"] != organizer_id:
            return error("only the event organizer can view its registrations", 403)

        result = (
            supabase.table("registrations")
            .select("*, users(id,email,role)")
            .eq("event_id", event_id)
            .execute()
        )
        return jsonify(result.data)
    except APIError as exc:
        return error(exc.message, 500)


if __name__ == "__main__":
    app.run(debug=True)
