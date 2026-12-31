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
    response.headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS"
    response.headers["Access-Control-Allow-Headers"] = "Content-Type"
    return response


@app.route("/api/<path:_path>", methods=["OPTIONS"])
def options(_path):
    return "", 204


def error(message, status):
    return jsonify({"error": message}), status


def valid_uuid(value):
    try:
        return str(UUID(str(value)))
    except (ValueError, TypeError, AttributeError):
        return None


@app.get("/")
def index():
    return jsonify({"service": "campusConnect API"})


@app.get("/api/events")
def list_events():
    try:
        result = supabase.table("events").select("*").execute()
        return jsonify(result.data)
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
        return jsonify(result.data)
    except APIError as exc:
        return error(exc.message, 500)


@app.post("/api/registrations")
def create_registration():
    payload = request.get_json(silent=True) or {}
    user_id = valid_uuid(payload.get("user_id"))
    event_id = valid_uuid(payload.get("event_id"))
    if not user_id or not event_id:
        return error("user_id and event_id must be valid UUIDs", 400)

    try:
        event_result = (
            supabase.table("events")
            .select("id,capacity")
            .eq("id", event_id)
            .maybe_single()
            .execute()
        )
        event = event_result.data
        if not event:
            return error("event not found", 404)
        existing_result = (
            supabase.table("registrations")
            .select("id")
            .eq("user_id", user_id)
            .eq("event_id", event_id)
            .limit(1)
            .execute()
        )
        if existing_result.data:
            return error("user is already registered for this event", 409)

        registrations_result = (
            supabase.table("registrations")
            .select("id", count="exact")
            .eq("event_id", event_id)
            .execute()
        )
        capacity = event.get("capacity")
        if capacity is not None and registrations_result.count is not None:
            if registrations_result.count >= capacity:
                return error("event is at capacity", 409)

        created = (
            supabase.table("registrations")
            .insert({"user_id": user_id, "event_id": event_id})
            .execute()
        )
        return jsonify(created.data[0]), 201
    except APIError as exc:
        # A database unique constraint can also prevent duplicate registrations
        # if two requests arrive at the same time.
        if "unique" in exc.message.lower() or "duplicate" in exc.message.lower():
            return error("user is already registered for this event", 409)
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
