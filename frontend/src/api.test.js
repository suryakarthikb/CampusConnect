import test from "node:test";
import assert from "node:assert/strict";
import { api, availableSeats, canRegister, isEventOpen, request } from "./api.js";

test("available seats follow live registration counts and never go below zero", () => {
  assert.equal(availableSeats({ capacity: 8, registered_count: 5 }), 3);
  assert.equal(availableSeats({ capacity: 8, registered_count: 10 }), 0);
  assert.equal(availableSeats({ capacity: null, registered_count: 5 }), null);
});

test("registration is disabled for duplicate, full, and closed events", () => {
  assert.equal(canRegister({ status: "open", capacity: 4, registered_count: 3 }, false), true);
  assert.equal(canRegister({ status: "open", capacity: 4, registered_count: 4 }, false), false);
  assert.equal(canRegister({ status: "closed", capacity: 4, registered_count: 1 }, false), false);
  assert.equal(canRegister({ status: "open", capacity: 4, registered_count: 1 }, true), false);
  assert.equal(isEventOpen({ status: "open" }), true);
});

test("student and organizer actions call the Flask API with the established routes", async () => {
  const calls = [];
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async (url, options = {}) => {
    calls.push({ url, options });
    return { ok: true, json: async () => ({ ok: true }) };
  };
  try {
    await api.events();
    await api.users("student");
    await api.registrations("student-id");
    await api.register("student-id", "event-id");
    await api.deregister("registration-id", "student-id");
    await api.createEvent("organizer-id", { title: "Workshop", capacity: 12, status: "open" });
    await api.updateEvent("event-id", "organizer-id", { status: "closed" });
    await api.attendees("event-id", "organizer-id");
    await api.deleteEvent("event-id", "organizer-id");

    assert.match(calls[0].url, /\/api\/events$/);
    assert.match(calls[1].url, /\/api\/users\?role=student$/);
    assert.match(calls[2].url, /\/api\/me\/registrations\?user_id=student-id$/);
    assert.equal(calls[3].options.method, "POST");
    assert.deepEqual(JSON.parse(calls[3].options.body), { user_id: "student-id", event_id: "event-id" });
    assert.equal(calls[4].options.method, "DELETE");
    assert.equal(calls[5].options.method, "POST");
    assert.equal(calls[6].options.method, "PATCH");
    assert.match(calls[7].url, /\/api\/events\/event-id\/registrations\?organizer_id=organizer-id$/);
    assert.equal(calls[8].options.method, "DELETE");
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test("API errors show the server message and connection failures are explained", async () => {
  const previousFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => ({ ok: false, status: 409, json: async () => ({ error: "event is at capacity" }) });
    await assert.rejects(request("/api/registrations"), /event is at capacity/);
    globalThis.fetch = async () => { throw new Error("offline"); };
    await assert.rejects(request("/api/events"), /Could not reach the CampusConnect API/);
  } finally {
    globalThis.fetch = previousFetch;
  }
});
