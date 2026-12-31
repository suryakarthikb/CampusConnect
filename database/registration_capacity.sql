-- Apply once in the Supabase SQL Editor. Registration writes must use the
-- register_for_event RPC so every capacity check happens while a
-- transaction-scoped lock for that event is held. Keep event updates and
-- deletes routed through the matching RPCs below.

create unique index if not exists registrations_one_per_user_event
    on public.registrations (event_id, user_id);

create index if not exists registrations_user_id_idx
    on public.registrations (user_id);

-- The app uses the anon role by design. Let it create events and cancel
-- registrations through the Flask API. Registration inserts and event edits
-- remain available only through the atomic RPCs below.
grant select on public.users, public.events, public.registrations to anon;
revoke update, delete on public.events from anon;
revoke insert, update on public.registrations from anon;
grant insert on public.events to anon;
grant delete on public.registrations to anon;

drop policy if exists campusconnect_anon_event_create on public.events;
create policy campusconnect_anon_event_create
    on public.events for insert to anon
    with check (true);

drop policy if exists campusconnect_anon_registration_cancel on public.registrations;
create policy campusconnect_anon_registration_cancel
    on public.registrations for delete to anon
    using (true);

create or replace function public.register_for_event(p_user_id uuid, p_event_id uuid)
returns setof public.registrations
language plpgsql
security definer
set search_path = ''
as $$
declare
    event_capacity integer;
    event_status text;
    current_count bigint;
    created_registration public.registrations;
begin
    -- Serialize registration, capacity/status edits, and event deletion for
    -- this event, including requests handled by different API processes.
    perform pg_advisory_xact_lock(hashtextextended(p_event_id::text, 0));

    if not exists (
        select 1 from public.users
         where id = p_user_id and lower(role) in ('attendee', 'student')
    ) then
        raise exception 'student profile not found' using errcode = 'P0002';
    end if;

    select capacity, status
      into event_capacity, event_status
      from public.events
     where id = p_event_id;

    if not found then
        raise exception 'event not found' using errcode = 'P0002';
    end if;

    if lower(coalesce(event_status, 'open')) in ('closed', 'cancelled', 'canceled', 'archived', 'draft', 'unpublished') then
        raise exception 'event is closed for registration' using errcode = 'P0001';
    end if;

    if exists (
        select 1
          from public.registrations
         where user_id = p_user_id and event_id = p_event_id
    ) then
        raise exception 'user is already registered' using errcode = 'P0001';
    end if;

    select count(*)
      into current_count
      from public.registrations
     where event_id = p_event_id;

    if event_capacity is not null and current_count >= event_capacity then
        raise exception 'event is at capacity' using errcode = 'P0001';
    end if;

    insert into public.registrations (user_id, event_id)
    values (p_user_id, p_event_id)
    returning * into created_registration;

    return next created_registration;
    return;
end;
$$;

revoke all on function public.register_for_event(uuid, uuid) from public;
grant execute on function public.register_for_event(uuid, uuid) to anon;

create or replace function public.event_registration_counts()
returns table(event_id uuid, registered_count bigint)
language sql
stable
as $$
    select registrations.event_id, count(*)
      from public.registrations
     group by registrations.event_id;
$$;

revoke all on function public.event_registration_counts() from public;
grant execute on function public.event_registration_counts() to anon;

create or replace function public.delete_event_with_registrations(p_event_id uuid, p_organizer_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
    event_organizer uuid;
begin
    perform pg_advisory_xact_lock(hashtextextended(p_event_id::text, 0));

    select organizer_id
      into event_organizer
      from public.events
     where id = p_event_id;

    if not found then
        raise exception 'event not found' using errcode = 'P0002';
    end if;
    if event_organizer <> p_organizer_id then
        raise exception 'only the event organizer can delete it' using errcode = 'P0001';
    end if;

    delete from public.registrations where event_id = p_event_id;
    delete from public.events where id = p_event_id;
    return true;
end;
$$;

revoke all on function public.delete_event_with_registrations(uuid, uuid) from public;
grant execute on function public.delete_event_with_registrations(uuid, uuid) to anon;

create or replace function public.update_event_details(
    p_event_id uuid,
    p_organizer_id uuid,
    p_title text default null,
    p_capacity integer default null,
    p_status text default null
)
returns setof public.events
language plpgsql
security definer
set search_path = ''
as $$
declare
    event_organizer uuid;
    current_count bigint;
    updated_event public.events;
begin
    perform pg_advisory_xact_lock(hashtextextended(p_event_id::text, 0));

    select organizer_id
      into event_organizer
      from public.events
     where id = p_event_id;

    if not found then
        raise exception 'event not found' using errcode = 'P0002';
    end if;
    if event_organizer <> p_organizer_id then
        raise exception 'only the event organizer can edit it' using errcode = 'P0001';
    end if;

    if p_capacity is not null then
        if p_capacity < 1 then
            raise exception 'capacity must be a positive integer' using errcode = 'P0001';
        end if;
        select count(*) into current_count
          from public.registrations where event_id = p_event_id;
        if current_count > p_capacity then
            raise exception 'capacity cannot be lower than current registrations' using errcode = 'P0001';
        end if;
    end if;

    update public.events
       set title = coalesce(p_title, title),
           capacity = coalesce(p_capacity, capacity),
           status = coalesce(p_status, status)
     where id = p_event_id
     returning * into updated_event;

    return next updated_event;
    return;
end;
$$;

revoke all on function public.update_event_details(uuid, uuid, text, integer, text) from public;
grant execute on function public.update_event_details(uuid, uuid, text, integer, text) to anon;
