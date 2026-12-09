-- Existing traffic analytics table (matches PDF-Date-FIller)
create table if not exists public.analytics_events (
    id bigint generated always as identity primary key,
    created_at timestamptz not null default now(),
    event_type text not null check (event_type in ('session', 'job')),
    session_id uuid not null,
    properties jsonb not null default '{}'::jsonb
);

create index if not exists analytics_events_created_at_idx
    on public.analytics_events (created_at desc);

alter table public.analytics_events enable row level security;
revoke all on public.analytics_events from anon, authenticated;
grant all on public.analytics_events to service_role;
grant usage, select on sequence public.analytics_events_id_seq to service_role;

-- Separate keep-alive table so scheduled pings never pollute analytics graphs
create table if not exists public.keepalive_pings (
    id bigint generated always as identity primary key,
    pinged_at timestamptz not null default now(),
    note text not null default 'Automated keep-alive ping to prevent Supabase free-tier pause'
);

create index if not exists keepalive_pings_pinged_at_idx
    on public.keepalive_pings (pinged_at desc);

alter table public.keepalive_pings enable row level security;
revoke all on public.keepalive_pings from anon, authenticated;
grant all on public.keepalive_pings to service_role;
grant usage, select on sequence public.keepalive_pings_id_seq to service_role;
