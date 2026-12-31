const viteEnv = import.meta.env || {};
const configuredBaseUrl = (viteEnv.VITE_API_URL || (viteEnv.PROD ? "" : "http://127.0.0.1:5000")).trim().replace(/\/$/, "");

function getBaseUrl() {
  if (!configuredBaseUrl) {
    throw new Error("VITE_API_URL is not set. Add the Render backend URL to this deployment's environment variables.");
  }
  let url;
  try {
    url = new URL(configuredBaseUrl);
  } catch {
    throw new Error("VITE_API_URL must be a full HTTP or HTTPS URL.");
  }
  if (!["http:", "https:"].includes(url.protocol)) {
    throw new Error("VITE_API_URL must use HTTP or HTTPS.");
  }
  if (viteEnv.PROD && url.protocol !== "https:") {
    throw new Error("VITE_API_URL must use HTTPS for production deployments.");
  }
  return configuredBaseUrl;
}

export async function request(path, options = {}) {
  let response;
  try {
    response = await fetch(`${getBaseUrl()}${path}`, {
      ...options,
      headers: {
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...options.headers,
      },
    });
  } catch {
    throw new Error("Could not reach the CampusConnect API. Check that the backend is running.");
  }
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || `Request failed (${response.status})`);
  return body;
}

export const api = {
  events: () => request("/api/events"),
  users: (role) => request(`/api/users?role=${encodeURIComponent(role)}`),
  registrations: (userId) => request(`/api/me/registrations?user_id=${encodeURIComponent(userId)}`),
  attendees: (eventId, organizerId) =>
    request(`/api/events/${eventId}/registrations?organizer_id=${encodeURIComponent(organizerId)}`),
  register: (userId, eventId) =>
    request("/api/registrations", { method: "POST", body: JSON.stringify({ user_id: userId, event_id: eventId }) }),
  deregister: (registrationId, userId) =>
    request(`/api/registrations/${registrationId}?user_id=${encodeURIComponent(userId)}`, { method: "DELETE" }),
  createEvent: (organizerId, values) =>
    request("/api/events", { method: "POST", body: JSON.stringify({ ...values, organizer_id: organizerId }) }),
  updateEvent: (eventId, organizerId, values) =>
    request(`/api/events/${eventId}`, { method: "PATCH", body: JSON.stringify({ ...values, organizer_id: organizerId }) }),
  deleteEvent: (eventId, organizerId) =>
    request(`/api/events/${eventId}?organizer_id=${encodeURIComponent(organizerId)}`, { method: "DELETE" }),
};

export function availableSeats(event) {
  if (event.available_seats != null) return Math.max(0, event.available_seats);
  if (event.capacity == null) return null;
  return Math.max(0, event.capacity - (event.registered_count || 0));
}

export function isEventOpen(event) {
  return !["closed", "cancelled", "canceled", "archived", "draft", "unpublished"].includes(String(event.status || "open").toLowerCase());
}

export function canRegister(event, alreadyRegistered) {
  return isEventOpen(event) && availableSeats(event) !== 0 && !alreadyRegistered;
}
