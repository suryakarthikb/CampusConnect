import { useCallback, useEffect, useMemo, useState } from "react";
import { api, availableSeats, canRegister, isEventOpen } from "./api.js";

const ART = ["/event-showcase.png", "/event-hackathon.png"];

function Icon({ name, size = 18 }) {
  const paths = {
    compass: <><circle cx="12" cy="12" r="9" /><path d="m15.5 8.5-2.2 4.8-4.8 2.2 2.2-4.8 4.8-2.2Z" /></>,
    bookmark: <path d="M6 4.8A1.8 1.8 0 0 1 7.8 3h8.4A1.8 1.8 0 0 1 18 4.8V21l-6-3.5L6 21V4.8Z" />,
    plus: <><circle cx="12" cy="12" r="9" /><path d="M12 8v8M8 12h8" /></>,
    users: <><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="10" cy="7" r="4" /><path d="M20 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8" /></>,
    search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></>,
    close: <path d="m6 6 12 12M18 6 6 18" />,
    edit: <><path d="M12 20h9" /><path d="m16.5 3.5 4 4L8 20l-5 1 1-5Z" /></>,
    trash: <><path d="M3 6h18M8 6V4h8v2m3 0-1 15H6L5 6m4 4v7m6-7v7" /></>,
    download: <><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="m7 10 5 5 5-5M12 15V3" /></>,
    arrow: <><path d="M5 12h14M13 6l6 6-6 6" /></>,
    bolt: <path d="m13 2-3 8h7l-6 12 2-9H6l7-11Z" />,
    check: <path d="m5 12 4 4L19 6" />,
    chevron: <path d="m7 10 5 5 5-5" />,
  };
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{paths[name] || paths.compass}</svg>;
}

function getName(user) {
  if (!user?.email) return "Choose a profile";
  return user.email.split("@")[0].replace(/[._-]+/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function App() {
  const [role, setRole] = useState("student");
  const [view, setView] = useState("explore");
  const [users, setUsers] = useState([]);
  const [userId, setUserId] = useState(() => localStorage.getItem("campusconnect.student") || "");
  const [events, setEvents] = useState([]);
  const [registrations, setRegistrations] = useState([]);
  const [attendees, setAttendees] = useState([]);
  const [activeEvent, setActiveEvent] = useState(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [dialog, setDialog] = useState(null);
  const [draft, setDraft] = useState({ title: "", capacity: "", status: "open" });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const currentUser = users.find((user) => user.id === userId) || null;
  const registeredEventIds = useMemo(() => new Set(registrations.map((row) => row.event_id)), [registrations]);
  const ownedEvents = useMemo(() => events.filter((event) => event.organizer_id === userId), [events, userId]);

  const reload = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    setError("");
    try {
      const nextEvents = await api.events();
      setEvents(nextEvents);
      if (userId && role === "student") setRegistrations(await api.registrations(userId));
      else setRegistrations([]);
    } catch (caught) {
      setError(caught.message);
    } finally {
      if (!quiet) setLoading(false);
    }
  }, [role, userId]);

  useEffect(() => {
    let live = true;
    setUsers([]);
    setUserId("");
    setRegistrations([]);
    setError("");
    setLoading(true);
    api.users(role)
      .then((nextUsers) => {
        if (!live) return;
        setUsers(nextUsers);
        const saved = localStorage.getItem(`campusconnect.${role}`);
        setUserId(nextUsers.some((user) => user.id === saved) ? saved : (nextUsers[0]?.id || ""));
      })
      .catch((caught) => live && setError(caught.message))
      .finally(() => live && setLoading(false));
    setView(role === "student" ? "explore" : "manage");
    setActiveEvent(null);
    return () => { live = false; };
  }, [role]);

  useEffect(() => {
    reload();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") reload(true);
    }, 12000);
    const onFocus = () => reload(true);
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, [reload]);

  useEffect(() => {
    if (!activeEvent || role !== "organizer" || !userId) {
      setAttendees([]);
      return;
    }
    let live = true;
    api.attendees(activeEvent.id, userId)
      .then((rows) => live && setAttendees(rows))
      .catch((caught) => live && setError(caught.message));
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        api.attendees(activeEvent.id, userId).then((rows) => live && setAttendees(rows)).catch(() => {});
      }
    }, 12000);
    return () => { live = false; window.clearInterval(timer); };
  }, [activeEvent, role, userId]);

  useEffect(() => {
    if (!notice) return undefined;
    const timer = window.setTimeout(() => setNotice(""), 3200);
    return () => window.clearTimeout(timer);
  }, [notice]);

  function switchRole(nextRole) {
    if (nextRole === role) return;
    if (userId) localStorage.setItem(`campusconnect.${role}`, userId);
    setUsers([]);
    setUserId("");
    setRegistrations([]);
    setRole(nextRole);
  }

  function switchUser(nextId) {
    setUserId(nextId);
    if (nextId) localStorage.setItem(`campusconnect.${role}`, nextId);
  }

  async function register(event) {
    if (!currentUser) return setError("Choose a student profile before registering.");
    setSaving(true);
    setError("");
    try {
      await api.register(currentUser.id, event.id);
      setNotice("Registration confirmed. Your seat is reserved.");
      await reload(true);
    } catch (caught) {
      setError(caught.message);
    } finally {
      setSaving(false);
    }
  }

  async function deregister(registration) {
    if (!currentUser) return;
    setSaving(true);
    setError("");
    try {
      await api.deregister(registration.id, currentUser.id);
      setNotice("Registration cancelled. The seat is available again.");
      await reload(true);
    } catch (caught) {
      setError(caught.message);
    } finally {
      setSaving(false);
    }
  }

  function openCreate() {
    setDraft({ title: "", capacity: "", status: "open" });
    setDialog({ type: "create" });
  }

  function openEdit(event) {
    setDraft({ title: event.title, capacity: String(event.capacity ?? ""), status: isEventOpen(event) ? "open" : "closed" });
    setDialog({ type: "edit", event });
  }

  async function saveEvent(formEvent) {
    formEvent.preventDefault();
    if (!currentUser) return setError("Choose an organizer profile before managing events.");
    setSaving(true);
    setError("");
    const values = { title: draft.title.trim(), capacity: Number(draft.capacity), status: draft.status };
    try {
      if (dialog.type === "create") {
        await api.createEvent(currentUser.id, values);
        setNotice("Event created.");
      } else {
        await api.updateEvent(dialog.event.id, currentUser.id, values);
        setNotice("Event updated.");
      }
      setDialog(null);
      await reload(true);
    } catch (caught) {
      setError(caught.message);
    } finally {
      setSaving(false);
    }
  }

  async function toggleEvent(event) {
    setSaving(true);
    setError("");
    try {
      await api.updateEvent(event.id, currentUser.id, { status: isEventOpen(event) ? "closed" : "open" });
      setNotice(isEventOpen(event) ? "Registration closed for this event." : "Registration reopened.");
      await reload(true);
    } catch (caught) {
      setError(caught.message);
    } finally {
      setSaving(false);
    }
  }

  async function removeEvent(event) {
    if (!window.confirm(`Delete “${event.title}” and its registrations? This cannot be undone.`)) return;
    setSaving(true);
    setError("");
    try {
      await api.deleteEvent(event.id, currentUser.id);
      if (activeEvent?.id === event.id) setActiveEvent(null);
      setNotice("Event and its registrations deleted.");
      await reload(true);
    } catch (caught) {
      setError(caught.message);
    } finally {
      setSaving(false);
    }
  }

  function exportCsv() {
    const values = [["Email", "Registered at"], ...attendees.map((row) => [row.users?.email || "", row.created_at || ""])];
    const csv = values.map((row) => row.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `${(activeEvent?.title || "event-roster").toLowerCase().replace(/[^a-z0-9]+/g, "-")}-roster.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  const filteredEvents = events.filter((event) => {
    const matchesSearch = event.title.toLowerCase().includes(search.toLowerCase());
    const seats = availableSeats(event);
    const matchesFilter = filter === "all" || (filter === "open" && isEventOpen(event) && seats !== 0) ||
      (filter === "full" && seats === 0) || (filter === "closed" && !isEventOpen(event));
    return matchesSearch && matchesFilter;
  });

  return (
    <div className="app-shell">
      <header className="topbar">
        <button className="brand" onClick={() => setView(role === "student" ? "explore" : "manage")} aria-label="CampusConnect home">
          <span className="brand-mark"><Icon name="users" size={20} /></span>
          <span>CampusConnect</span>
        </button>
        <nav className="desktop-nav" aria-label="Main navigation">
          {role === "student" ? <>
            <NavButton active={view === "explore"} onClick={() => setView("explore")} icon="compass">Explore</NavButton>
            <NavButton active={view === "registrations"} onClick={() => setView("registrations")} icon="bookmark">My RSVPs</NavButton>
          </> : <>
            <NavButton active={view === "manage"} onClick={() => setView("manage")} icon="compass">Events</NavButton>
            <NavButton active={view === "roster"} onClick={() => setView("roster")} icon="users">Participants</NavButton>
          </>}
        </nav>
        <div className="account-tools">
          <div className="role-switch" aria-label="Switch user role">
            <button className={role === "student" ? "selected" : ""} onClick={() => switchRole("student")}>Student</button>
            <button className={role === "organizer" ? "selected" : ""} onClick={() => switchRole("organizer")}>Organizer</button>
          </div>
          <label className="profile-select-wrap">
            <span className="sr-only">Choose a {role} profile</span>
            <select className="profile-select" value={userId} onChange={(event) => switchUser(event.target.value)}>
              <option value="">{users.length ? "Choose profile" : `No ${role}s found`}</option>
              {users.map((user) => <option key={user.id} value={user.id}>{getName(user)} · {user.email}</option>)}
            </select>
            <Icon name="chevron" size={14} />
          </label>
        </div>
      </header>

      <main className="page-content">
        <label className="mobile-profile"><span>Using {role} profile</span><select value={userId} onChange={(event) => switchUser(event.target.value)}><option value="">{users.length ? "Choose profile" : `No ${role}s found`}</option>{users.map((user) => <option key={user.id} value={user.id}>{getName(user)} · {user.email}</option>)}</select></label>
        {error && <div className="alert" role="alert"><span>{error}</span><button aria-label="Dismiss error" onClick={() => setError("")}><Icon name="close" size={16} /></button></div>}
        {role === "student" ? view === "registrations" ? (
          <section className="page-section">
            <div className="eyebrow"><Icon name="bookmark" size={14} /> Your campus plans</div>
            <div className="heading-row"><div><h1>My RSVPs</h1><p className="lede">Your registrations, kept in sync with event capacity.</p></div><span className="count-pill">{registrations.length} registered</span></div>
            {!userId ? <Empty title="Choose a student profile" detail="Select an existing student profile in the top bar to see registrations." /> : loading ? <Loading /> : registrations.length === 0 ? <Empty title="Nothing on your calendar yet" detail="Browse events and reserve a seat when something catches your eye." action={<button className="button primary" onClick={() => setView("explore")}>Explore events</button>} /> :
              <div className="event-grid rsvp-grid">{registrations.map((registration, index) => registration.events && <EventCard key={registration.id} event={registration.events} index={index} registered onOpen={() => setDialog({ type: "detail", event: registration.events })} onDeregister={() => deregister(registration)} saving={saving} />)}</div>}
          </section>
        ) : (
          <section className="page-section">
            <div className="eyebrow"><Icon name="bolt" size={14} /> {events.length} {events.length === 1 ? "event" : "events"} in the directory</div>
            <div className="hero-copy"><h1>Discover what’s happening<br className="desktop-break" /> on campus</h1><p className="lede">Find your people, try something new, and save a seat in a few seconds.</p></div>
            <div className="event-toolbar"><label className="search-box"><Icon name="search" size={19} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search campus events" aria-label="Search events" /></label>
              <div className="filter-row" aria-label="Filter events">{[["all", "All events"], ["open", "Open"], ["full", "Full"], ["closed", "Closed"]].map(([value, label]) => <button key={value} className={`filter-chip ${filter === value ? "active" : ""}`} onClick={() => setFilter(value)}>{label}</button>)}</div>
            </div>
            {!userId && <div className="inline-note">Choose an existing student profile to register or view your RSVPs.</div>}
            {loading ? <Loading /> : filteredEvents.length ? <div className="event-grid">{filteredEvents.map((event, index) => <EventCard key={event.id} event={event} index={index} registered={registeredEventIds.has(event.id)} onOpen={() => setDialog({ type: "detail", event })} onRegister={() => register(event)} saving={saving} />)}</div> : <Empty title={events.length ? "No events match that search" : "No events have been published yet"} detail={events.length ? "Try another title or choose a different filter." : "When an organizer creates an event, it will appear here."} />}
          </section>
        ) : (
          <section className="page-section organizer-section">
            <div className="eyebrow"><Icon name="users" size={14} /> Organizer workspace · live roster</div>
            <div className="heading-row organizer-heading"><div><h1>{view === "roster" ? "Participants & capacity" : "Manage events"}</h1><p className="lede">Create an event, keep registration open, and follow every seat.</p></div><button className="button primary create-button" onClick={openCreate}><Icon name="plus" /> Create event</button></div>
            {!userId ? <Empty title="Choose an organizer profile" detail="Select an existing organizer profile in the top bar to manage events." /> : loading ? <Loading /> : ownedEvents.length === 0 ? <Empty title="Your event list is empty" detail="Create your first event to start collecting registrations." action={<button className="button primary" onClick={openCreate}><Icon name="plus" /> Create event</button>} /> :
              <div className="organizer-layout">
                <div className="managed-events">{ownedEvents.map((event, index) => <ManagedEvent key={event.id} event={event} index={index} selected={activeEvent?.id === event.id} onSelect={() => { setActiveEvent(event); setView("roster"); }} onEdit={() => openEdit(event)} onToggle={() => toggleEvent(event)} onDelete={() => removeEvent(event)} saving={saving} />)}</div>
                <Roster event={activeEvent && ownedEvents.find((event) => event.id === activeEvent.id)} attendees={attendees} onExport={exportCsv} loading={saving} />
              </div>}
          </section>
        )}
      </main>

      <nav className="mobile-dock" aria-label="Mobile navigation">
        {role === "student" ? <>
          <NavButton active={view === "explore"} onClick={() => setView("explore")} icon="compass">Explore</NavButton>
          <NavButton active={view === "registrations"} onClick={() => setView("registrations")} icon="bookmark">RSVPs</NavButton>
          <NavButton onClick={() => switchRole("organizer")} icon="plus">Create</NavButton>
          <NavButton onClick={() => switchRole("organizer")} icon="users">Roster</NavButton>
        </> : <>
          <NavButton active={view === "manage"} onClick={() => setView("manage")} icon="compass">Events</NavButton>
          <NavButton onClick={openCreate} icon="plus">Create</NavButton>
          <NavButton active={view === "roster"} onClick={() => setView("roster")} icon="users">Roster</NavButton>
          <NavButton onClick={() => switchRole("student")} icon="bookmark">Student</NavButton>
        </>}
      </nav>

      {dialog?.type === "detail" && <EventDetail event={dialog.event} registered={registeredEventIds.has(dialog.event.id)} registration={registrations.find((row) => row.event_id === dialog.event.id)} userId={userId} saving={saving} onClose={() => setDialog(null)} onRegister={() => register(dialog.event)} onDeregister={(registration) => deregister(registration)} />}
      {(dialog?.type === "create" || dialog?.type === "edit") && <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && setDialog(null)}><form className="event-form modal-panel" onSubmit={saveEvent}>
        <div className="modal-heading"><div><div className="eyebrow">Organizer tools</div><h2>{dialog.type === "create" ? "Create an event" : "Edit event"}</h2></div><button type="button" className="icon-button" onClick={() => setDialog(null)} aria-label="Close"><Icon name="close" /></button></div>
        <label className="field-label">Event title<input required maxLength="160" autoFocus value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} placeholder="Give your event a name" /></label>
        <label className="field-label">Seat capacity<input required type="number" min="1" step="1" value={draft.capacity} onChange={(event) => setDraft({ ...draft, capacity: event.target.value })} placeholder="How many students can attend?" /></label>
        <label className="field-label">Registration status<select value={draft.status} onChange={(event) => setDraft({ ...draft, status: event.target.value })}><option value="open">Open for registrations</option><option value="closed">Closed</option></select></label>
        <p className="form-hint">Only fields in your current database schema can be set here: title, capacity, and status.</p>
        <div className="form-actions"><button type="button" className="button secondary" onClick={() => setDialog(null)}>Cancel</button><button className="button primary" disabled={saving}>{saving ? "Saving…" : dialog.type === "create" ? "Create event" : "Save changes"}</button></div>
      </form></div>}

      {notice && <div className="toast" role="status"><Icon name="check" size={16} /> {notice}</div>}
    </div>
  );
}

function NavButton({ active, onClick, icon, children }) {
  return <button className={`nav-button ${active ? "active" : ""}`} onClick={onClick}><Icon name={icon} size={16} /><span>{children}</span></button>;
}

function EventCard({ event, index, registered, onOpen, onRegister, onDeregister, saving }) {
  const count = event.registered_count || 0;
  const seats = availableSeats(event);
  const open = isEventOpen(event);
  const available = canRegister(event, registered);
  return <article className="event-card">
    <button className="event-art-button" onClick={onOpen} aria-label={`View ${event.title}`}><div className="event-art" style={{ backgroundImage: `linear-gradient(180deg, transparent 24%, rgba(11,14,20,.92) 100%), url('${ART[index % ART.length]}')` }}><span className="status-tag">{open ? "Open" : "Closed"}</span><span className="event-art-title">{event.title}</span></div></button>
    <div className="event-card-body"><div className="event-capacity"><span>{count} registered</span><span>{event.capacity == null ? "No seat limit" : `${seats} ${seats === 1 ? "seat" : "seats"} left`}</span></div><div className="capacity-track"><span style={{ width: event.capacity ? `${Math.min(100, (count / event.capacity) * 100)}%` : "0%" }} /></div>
      <div className="event-card-foot"><button className="event-title-button" onClick={onOpen}>{event.title}</button><span className="event-subtitle">{event.capacity == null ? `${count} registered` : `${count} / ${event.capacity} seats`}</span>
        {registered ? <button className="button success-button" disabled={saving} onClick={onDeregister}><Icon name="check" size={15} /> Registered · Cancel</button> : <button className="button primary card-action" disabled={!available || saving} onClick={onRegister}>{!open ? "Closed" : seats === 0 ? "Full" : saving ? "Working…" : "Register"}</button>}</div>
    </div>
  </article>;
}

function ManagedEvent({ event, index, selected, onSelect, onEdit, onToggle, onDelete, saving }) {
  const count = event.registered_count || 0;
  const seats = availableSeats(event);
  return <article className={`managed-card ${selected ? "selected" : ""}`}>
    <div className="managed-art" style={{ backgroundImage: `linear-gradient(180deg, transparent 10%, rgba(11,14,20,.93) 100%), url('${ART[index % ART.length]}')` }}><span className={`status-tag ${isEventOpen(event) ? "" : "closed-tag"}`}>{isEventOpen(event) ? "Open" : "Closed"}</span><span className="managed-title">{event.title}</span></div>
    <div className="managed-details"><div className="managed-count"><strong>{count}</strong><span>registered</span><span className="capacity-separator">/</span><strong>{event.capacity ?? "∞"}</strong><span>capacity</span></div><div className="capacity-track"><span style={{ width: event.capacity ? `${Math.min(100, (count / event.capacity) * 100)}%` : "0%" }} /></div><p className="seat-summary">{seats == null ? "No seat limit" : `${seats} ${seats === 1 ? "seat" : "seats"} available`}</p>
      <div className="managed-actions"><button className={`button ${selected ? "primary" : "secondary"}`} onClick={onSelect}><Icon name="users" size={15} /> Participants</button><button className="icon-button" onClick={onEdit} title="Edit event" aria-label={`Edit ${event.title}`}><Icon name="edit" size={16} /></button><button className="icon-button" onClick={onToggle} disabled={saving} title={isEventOpen(event) ? "Close registration" : "Reopen registration"}>{isEventOpen(event) ? "Close" : "Reopen"}</button><button className="icon-button danger-icon" onClick={onDelete} disabled={saving} title="Delete event" aria-label={`Delete ${event.title}`}><Icon name="trash" size={16} /></button></div>
    </div>
  </article>;
}

function Roster({ event, attendees, onExport, loading }) {
  if (!event) return <section className="roster-panel roster-placeholder"><div className="roster-icon"><Icon name="users" size={22} /></div><h2>Pick an event to see its roster</h2><p>Applicant details and live seat counts appear here.</p></section>;
  return <section className="roster-panel"><div className="roster-topline"><div><div className="eyebrow">Live roster</div><h2>{event.title}</h2></div><button className="button secondary export-button" disabled={!attendees.length} onClick={onExport}><Icon name="download" size={15} /> CSV</button></div>
    <div className="roster-kpis"><div><span>Applicants</span><strong>{attendees.length}</strong></div><div><span>Capacity filled</span><strong>{event.capacity ? `${Math.round((attendees.length / event.capacity) * 100)}%` : "No limit"}</strong></div><div><span>Available seats</span><strong>{availableSeats({ ...event, registered_count: attendees.length }) ?? "—"}</strong></div></div>
    <div className="roster-list-head"><span>Student</span><span>Registered</span></div>
    {loading && attendees.length === 0 ? <Loading compact /> : attendees.length === 0 ? <p className="roster-empty">No students registered yet.</p> : <div className="roster-list">{attendees.map((row) => <div className="roster-row" key={row.id}><div className="student-cell"><span className="avatar">{(row.users?.email || "?").slice(0, 1).toUpperCase()}</span><span className="student-email">{row.users?.email || "User details unavailable"}</span></div><time>{row.created_at ? new Date(row.created_at).toLocaleString() : "—"}</time></div>)}</div>}
  </section>;
}

function EventDetail({ event, registered, registration, userId, saving, onClose, onRegister, onDeregister }) {
  const count = event.registered_count || 0;
  const seats = availableSeats(event);
  const open = isEventOpen(event);
  return <div className="modal-backdrop detail-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}><section className="detail-panel" role="dialog" aria-modal="true" aria-label={event.title}>
    <div className="detail-art" style={{ backgroundImage: `linear-gradient(180deg, rgba(11,14,20,.08) 10%, #191c22 100%), url('${ART[(event.id.charCodeAt(0) || 0) % ART.length]}')` }}><button className="icon-button detail-close" onClick={onClose} aria-label="Close details"><Icon name="close" /></button><span className={`status-tag ${open ? "" : "closed-tag"}`}>{open ? "Open for registration" : "Registration closed"}</span><h2>{event.title}</h2></div>
    <div className="detail-content"><div className="capacity-summary"><div><span>Live capacity</span><strong>{seats == null ? `${count} registered` : `${seats} spots left`}</strong></div><span className="mono">{event.capacity == null ? count : `${count} / ${event.capacity}`} registered</span><div className="capacity-track"><span style={{ width: event.capacity ? `${Math.min(100, (count / event.capacity) * 100)}%` : "0%" }} /></div></div>
      <div className="detail-text"><span className="eyebrow">Event details</span><p>Registration and seat availability update automatically as students join or cancel. Event details here reflect the fields saved by its organizer.</p></div>
      {!userId ? <div className="inline-note">Choose a student profile to manage registrations.</div> : registered ? <button className="button danger-button detail-cta" disabled={saving} onClick={() => onDeregister(registration)}>Cancel registration</button> : <button className="button primary detail-cta" disabled={!canRegister(event, registered) || saving} onClick={onRegister}>{!open ? "Registration closed" : seats === 0 ? "Event full" : saving ? "Working…" : "Register now · instant pass"}</button>}
    </div>
  </section></div>;
}

function Empty({ title, detail, action }) {
  return <div className="empty-state"><span className="empty-mark"><Icon name="compass" size={22} /></span><h2>{title}</h2><p>{detail}</p>{action}</div>;
}

function Loading({ compact = false }) {
  return <div className={`loading-state ${compact ? "compact" : ""}`} role="status"><span className="spinner" /> Loading live campus data…</div>;
}

export default App;
