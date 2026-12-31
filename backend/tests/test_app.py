import threading
import unittest
from copy import deepcopy
from types import SimpleNamespace
from uuid import UUID

from postgrest import APIError

import app as api_app


STUDENT_1 = "00000000-0000-4000-8000-000000000001"
STUDENT_2 = "00000000-0000-4000-8000-000000000002"
ORGANIZER = "00000000-0000-4000-8000-000000000003"
EVENT_1 = "00000000-0000-4000-8000-000000000101"


def db_error(message, code="P0001"):
    return APIError({"message": message, "code": code, "details": None, "hint": None})


class FakeQuery:
    def __init__(self, db, table):
        self.db = db
        self.name = table
        self.filters = []
        self.operation = "select"
        self.values = None
        self.single = False
        self.limit_value = None
        self.count_requested = False
        self.selection = "*"

    def select(self, selection="*", count=None):
        self.selection = selection
        self.count_requested = count == "exact"
        return self

    def eq(self, field, value):
        self.filters.append((field, value))
        return self

    def in_(self, field, values):
        self.filters.append((field, set(values)))
        return self

    def order(self, _field):
        return self

    def maybe_single(self):
        self.single = True
        return self

    def limit(self, amount):
        self.limit_value = amount
        return self

    def insert(self, values):
        self.operation, self.values = "insert", values
        return self

    def update(self, values):
        self.operation, self.values = "update", values
        return self

    def delete(self):
        self.operation = "delete"
        return self

    def execute(self):
        rows = self.db.tables[self.name]
        if self.operation == "insert":
            row = dict(self.values)
            row.setdefault("id", str(UUID(int=200 + len(rows))))
            if self.name == "registrations":
                row.setdefault("created_at", "2026-12-31T10:00:00+00:00")
            rows.append(row)
            data = [deepcopy(row)]
        else:
            indexes = [i for i, row in enumerate(rows) if self._matches(row)]
            if self.operation == "delete":
                data = [deepcopy(rows[i]) for i in indexes]
                for i in reversed(indexes):
                    rows.pop(i)
            elif self.operation == "update":
                data = []
                for i in indexes:
                    rows[i].update(self.values)
                    data.append(deepcopy(rows[i]))
            else:
                data = [deepcopy(rows[i]) for i in indexes]
                if "events(*)" in self.selection:
                    for row in data:
                        row["events"] = deepcopy(next((e for e in self.db.tables["events"] if e["id"] == row["event_id"]), None))
                if "users(" in self.selection:
                    for row in data:
                        row["users"] = deepcopy(next((u for u in self.db.tables["users"] if u["id"] == row["user_id"]), None))
                if self.limit_value is not None:
                    data = data[: self.limit_value]
        count = len(data) if self.count_requested else None
        if self.single:
            data = data[0] if data else None
        return SimpleNamespace(data=data, count=count)

    def _matches(self, row):
        for field, value in self.filters:
            if isinstance(value, set):
                if row.get(field) not in value:
                    return False
            elif row.get(field) != value:
                return False
        return True


class FakeSupabase:
    def __init__(self):
        self.tables = {
            "users": [
                {"id": STUDENT_1, "email": "student.one@example.test", "role": "Attendee"},
                {"id": STUDENT_2, "email": "student.two@example.test", "role": "student"},
                {"id": ORGANIZER, "email": "organizer@example.test", "role": "Organizer"},
            ],
            "events": [{"id": EVENT_1, "organizer_id": ORGANIZER, "title": "Campus workshop", "capacity": 2, "status": "open"}],
            "registrations": [],
        }
        self.event_lock = threading.Lock()
        self.count_rpc_available = True
        self.atomic_rpcs_available = True

    def table(self, name):
        return FakeQuery(self, name)

    def rpc(self, name, args):
        return SimpleNamespace(execute=lambda: self._run_rpc(name, args))

    def _run_rpc(self, name, args):
        if name == "event_registration_counts":
            if not self.count_rpc_available:
                raise db_error("event_registration_counts function not found", "PGRST202")
            counts = {}
            for row in self.tables["registrations"]:
                counts[row["event_id"]] = counts.get(row["event_id"], 0) + 1
            return SimpleNamespace(data=[{"event_id": event_id, "registered_count": count} for event_id, count in counts.items()])
        if name == "register_for_event":
            if not self.atomic_rpcs_available:
                raise db_error("Could not find the function public.register_for_event in the schema cache", "PGRST202")
            with self.event_lock:
                student = next((u for u in self.tables["users"] if u["id"] == args["p_user_id"] and u["role"].lower() in {"student", "attendee"}), None)
                if not student:
                    raise db_error("student profile not found", "P0002")
                event = next((e for e in self.tables["events"] if e["id"] == args["p_event_id"]), None)
                if not event:
                    raise db_error("event not found", "P0002")
                if event["status"].lower() in {"closed", "cancelled", "canceled", "archived", "draft", "unpublished"}:
                    raise db_error("event is closed for registration")
                if any(r["user_id"] == args["p_user_id"] and r["event_id"] == event["id"] for r in self.tables["registrations"]):
                    raise db_error("user is already registered")
                count = sum(r["event_id"] == event["id"] for r in self.tables["registrations"])
                if event["capacity"] is not None and count >= event["capacity"]:
                    raise db_error("event is at capacity")
                row = {"id": str(UUID(int=300 + len(self.tables["registrations"]))), "event_id": event["id"], "user_id": args["p_user_id"], "created_at": "2026-12-31T10:00:00+00:00"}
                self.tables["registrations"].append(row)
                return SimpleNamespace(data=[deepcopy(row)])
        if name == "update_event_details":
            with self.event_lock:
                event = next((e for e in self.tables["events"] if e["id"] == args["p_event_id"]), None)
                if not event:
                    raise db_error("event not found", "P0002")
                if event["organizer_id"] != args["p_organizer_id"]:
                    raise db_error("only the event organizer can edit it")
                count = sum(r["event_id"] == event["id"] for r in self.tables["registrations"])
                if args.get("p_capacity") is not None and count > args["p_capacity"]:
                    raise db_error("capacity cannot be lower than current registrations")
                for field in ("title", "capacity", "status"):
                    if args.get(f"p_{field}") is not None:
                        event[field] = args[f"p_{field}"]
                return SimpleNamespace(data=[deepcopy(event)])
        if name == "delete_event_with_registrations":
            with self.event_lock:
                event = next((e for e in self.tables["events"] if e["id"] == args["p_event_id"]), None)
                if not event:
                    raise db_error("event not found", "P0002")
                if event["organizer_id"] != args["p_organizer_id"]:
                    raise db_error("only the event organizer can delete it")
                self.tables["registrations"] = [r for r in self.tables["registrations"] if r["event_id"] != event["id"]]
                self.tables["events"].remove(event)
                return SimpleNamespace(data=True)
        raise AssertionError(f"unexpected RPC {name}")


class ApiWorkflowTests(unittest.TestCase):
    def setUp(self):
        self.db = FakeSupabase()
        api_app.supabase = self.db
        api_app.app.config.update(TESTING=True)
        self.client = api_app.app.test_client()

    def test_user_switch_event_discovery_and_student_registration_lifecycle(self):
        users = self.client.get("/api/users?role=student")
        self.assertEqual(users.status_code, 200)
        self.assertEqual(len(users.json), 2)
        event = self.client.get(f"/api/events/{EVENT_1}")
        self.assertEqual(event.json["available_seats"], 2)
        created = self.client.post("/api/registrations", json={"user_id": STUDENT_1, "event_id": EVENT_1})
        self.assertEqual(created.status_code, 201)
        duplicate = self.client.post("/api/registrations", json={"user_id": STUDENT_1, "event_id": EVENT_1})
        self.assertEqual(duplicate.status_code, 409)
        registrations = self.client.get(f"/api/me/registrations?user_id={STUDENT_1}")
        self.assertEqual(registrations.status_code, 200)
        self.assertEqual(registrations.json[0]["events"]["available_seats"], 1)
        cancelled = self.client.delete(f"/api/registrations/{created.json['id']}?user_id={STUDENT_1}")
        self.assertEqual(cancelled.status_code, 200)
        self.assertEqual(self.client.get(f"/api/events/{EVENT_1}").json["available_seats"], 2)

    def test_full_and_closed_events_reject_registration(self):
        self.db.tables["events"][0]["capacity"] = 1
        self.db.tables["registrations"].append({"id": "registration-existing", "event_id": EVENT_1, "user_id": STUDENT_1})
        full = self.client.post("/api/registrations", json={"user_id": STUDENT_2, "event_id": EVENT_1})
        self.assertEqual(full.status_code, 409)
        self.db.tables["events"][0]["status"] = "closed"
        closed = self.client.post("/api/registrations", json={"user_id": STUDENT_2, "event_id": EVENT_1})
        self.assertEqual(closed.status_code, 409)

    def test_event_browse_falls_back_until_exact_count_migration_is_applied(self):
        self.db.count_rpc_available = False
        self.db.tables["registrations"].append({"id": "existing", "event_id": EVENT_1, "user_id": STUDENT_1})
        response = self.client.get("/api/events")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json[0]["registered_count"], 1)

    def test_registration_explains_when_the_required_migration_is_missing(self):
        self.db.atomic_rpcs_available = False
        response = self.client.post("/api/registrations", json={"user_id": STUDENT_1, "event_id": EVENT_1})
        self.assertEqual(response.status_code, 503)
        self.assertIn("registration_capacity.sql", response.json["error"])

    def test_simultaneous_requests_never_overbook(self):
        self.db.tables["events"][0]["capacity"] = 1
        barrier = threading.Barrier(2)
        statuses = []

        def register(user_id):
            client = api_app.app.test_client()
            barrier.wait()
            response = client.post("/api/registrations", json={"user_id": user_id, "event_id": EVENT_1})
            statuses.append(response.status_code)

        workers = [threading.Thread(target=register, args=(student,)) for student in (STUDENT_1, STUDENT_2)]
        for worker in workers:
            worker.start()
        for worker in workers:
            worker.join()
        self.assertCountEqual(statuses, [201, 409])
        self.assertEqual(len(self.db.tables["registrations"]), 1)

    def test_organizer_crud_attendees_and_ownership(self):
        created = self.client.post("/api/events", json={"organizer_id": ORGANIZER, "title": "New meetup", "capacity": 8, "status": "open"})
        self.assertEqual(created.status_code, 201)
        event_id = created.json["id"]
        self.assertEqual(self.client.post("/api/registrations", json={"user_id": STUDENT_1, "event_id": event_id}).status_code, 201)
        self.assertEqual(self.client.post("/api/registrations", json={"user_id": STUDENT_2, "event_id": event_id}).status_code, 201)
        self.assertEqual(len(self.db.tables["registrations"]), 2)
        attendees = self.client.get(f"/api/events/{event_id}/registrations?organizer_id={ORGANIZER}")
        self.assertEqual(attendees.status_code, 200)
        self.assertEqual(len(attendees.json), 2)
        self.assertEqual(attendees.json[0]["users"]["email"], "student.one@example.test")
        capacity_response = self.client.patch(f"/api/events/{event_id}", json={"organizer_id": ORGANIZER, "capacity": 1})
        self.assertEqual(capacity_response.status_code, 409)
        edited = self.client.patch(f"/api/events/{event_id}", json={"organizer_id": ORGANIZER, "title": "Updated meetup"})
        self.assertEqual(edited.json["title"], "Updated meetup")
        closed = self.client.patch(f"/api/events/{event_id}", json={"organizer_id": ORGANIZER, "status": "closed"})
        self.assertEqual(closed.json["status"], "closed")
        self.assertEqual(self.client.post("/api/registrations", json={"user_id": STUDENT_2, "event_id": event_id}).status_code, 409)
        forbidden = self.client.get(f"/api/events/{event_id}/registrations?organizer_id={STUDENT_1}")
        self.assertEqual(forbidden.status_code, 403)
        deleted = self.client.delete(f"/api/events/{event_id}?organizer_id={ORGANIZER}")
        self.assertEqual(deleted.status_code, 200)
        self.assertFalse(any(event["id"] == event_id for event in self.db.tables["events"]))
        self.assertFalse(any(row["event_id"] == event_id for row in self.db.tables["registrations"]))

    def test_validation_and_open_cors_preflight(self):
        self.assertEqual(self.client.post("/api/events", json={"title": "Missing organizer"}).status_code, 400)
        self.assertEqual(self.client.post("/api/registrations", json={"user_id": "bad", "event_id": EVENT_1}).status_code, 400)
        preflight = self.client.options("/api/events")
        self.assertIn(preflight.status_code, (200, 204))
        self.assertEqual(preflight.headers["Access-Control-Allow-Origin"], "*")
        self.assertIn("DELETE", preflight.headers["Access-Control-Allow-Methods"])


if __name__ == "__main__":
    unittest.main()
