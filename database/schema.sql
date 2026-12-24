-- myLRT application tables for a fresh, empty local PostgreSQL database.
-- Run once in the public schema. This script contains no data or reset steps.

begin;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
    new.updated_at := now();
    return new;
end;
$$;

create table public.users (
    id                   uuid primary key default gen_random_uuid(),
    full_name            varchar(80)  not null,
    email                varchar(254) not null unique,
    password_hash        text         not null,
    role                 text         not null default 'member',
    created_at           timestamptz  not null default now(),
    updated_at           timestamptz  not null default now(),
    security_question    text,
    security_answer_hash text,

    constraint users_role_check      check (role in ('member', 'admin')),
    constraint users_email_lowercase check (email = lower(email)),
    constraint users_name_not_blank  check (length(trim(full_name)) >= 2),
    constraint users_hash_is_bcrypt  check (password_hash like '$2%'),

    -- Recovery is optional, but the question and answer hash must be set together.
    constraint users_security_question_check check (security_question in (
        'FIRST_SCHOOL', 'FIRST_PET', 'CHILDHOOD_NICKNAME', 'MOTHER_MAIDEN_NAME', 'CHILDHOOD_STREET')),
    constraint users_security_pair check ((security_question is null) = (security_answer_hash is null)),
    constraint users_answer_is_bcrypt check (security_answer_hash is null or security_answer_hash like '$2%')
);

create or replace trigger users_set_updated_at
    before update on public.users
    for each row execute function public.set_updated_at();

create table public.announcements (
    id            uuid primary key default gen_random_uuid(),
    title         varchar(150) not null,
    notice_type   text,
    priority      text not null default 'MEDIUM',
    status        text not null default 'DRAFT',
    affected_area text not null default '',
    latitude      double precision,
    longitude     double precision,
    description   text not null default '',
    highlight     text not null default '',
    advice        text not null default '',
    image_url     text,
    published_at  timestamptz,
    start_at      timestamptz,
    end_at        timestamptz,

    created_by    uuid references public.users (id) on delete set null,
    updated_by    uuid references public.users (id) on delete set null,

    created_at    timestamptz not null default now(),
    updated_at    timestamptz not null default now(),

    constraint announcements_type_check check (notice_type in (
        'ROAD_CONDITION', 'ROAD_CLOSURE', 'SCHEDULED_DISRUPTION',
        'SAFETY_WARNING', 'PEDESTRIAN_ACCESS', 'GENERAL_ANNOUNCEMENT')),
    constraint announcements_priority_check check (priority in ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
    constraint announcements_status_check   check (status in ('DRAFT', 'PUBLISHED', 'ARCHIVED')),

    constraint announcements_pin_pair     check ((latitude is null) = (longitude is null)),
    constraint announcements_pin_penang check (
        latitude is null or (
            latitude between 5.10 and 5.62 and longitude between 100.15 and 100.57)),

    constraint announcements_period_pair  check ((start_at is null) = (end_at is null)),
    constraint announcements_period_order check (start_at is null or end_at > start_at),

    constraint announcements_complete_unless_draft check (
        status = 'DRAFT' or (
            notice_type  is not null
            and latitude is not null
            and published_at is not null
            and length(trim(affected_area)) > 0
            and length(trim(description))   > 0
            and length(trim(highlight))     > 0
            and length(trim(advice))        > 0))
);

create or replace trigger announcements_set_updated_at
    before update on public.announcements
    for each row execute function public.set_updated_at();

create index announcements_public_idx on public.announcements (status, published_at desc);
create index announcements_created_by_idx on public.announcements (created_by);

create table public.tickets (
    id             uuid primary key default gen_random_uuid(),

    ticket_number  integer generated always as identity (start with 1001) unique,
    reference_no   text generated always as ('TK-' || ticket_number) stored unique,

    user_id        uuid not null references public.users (id) on delete cascade,
    category       text not null,
    location       varchar(200) not null,
    description    varchar(2000) not null,
    image_url      text,
    status         text not null default 'submitted',
    created_at     timestamptz not null default now(),
    updated_at     timestamptz not null default now(),

    constraint tickets_category_check check (category in ('noise', 'dust', 'access', 'safety')),
    constraint tickets_status_check   check (status in ('submitted', 'under_review', 'resolved')),
    constraint tickets_location_not_blank    check (length(trim(location)) > 0),
    constraint tickets_description_not_blank check (length(trim(description)) > 0)
);

create or replace trigger tickets_set_updated_at
    before update on public.tickets
    for each row execute function public.set_updated_at();

create index tickets_user_idx   on public.tickets (user_id);
create index tickets_status_idx on public.tickets (status, created_at desc);

-- The application adds history entries when it submits or updates a ticket.
create table public.ticket_updates (
    id          bigint generated always as identity primary key,
    ticket_id   uuid not null references public.tickets (id) on delete cascade,
    status      text not null,
    message     varchar(1000),
    updated_by  uuid references public.users (id) on delete set null,
    created_at  timestamptz not null default now(),

    constraint ticket_updates_status_check check (status in ('submitted', 'under_review', 'resolved'))
);

create index ticket_updates_ticket_idx on public.ticket_updates (ticket_id, created_at);
create index ticket_updates_user_idx   on public.ticket_updates (updated_by);

-- The session store keeps user information in sess without a user foreign key.
create table public.session (
    sid    varchar not null primary key,
    sess   json not null,
    expire timestamp(6) not null
);

create index session_expire_idx on public.session (expire);

-- Access policies and grants depend on the deployment.
alter table public.users          enable row level security;
alter table public.announcements  enable row level security;
alter table public.tickets        enable row level security;
alter table public.ticket_updates enable row level security;
alter table public.session        enable row level security;

commit;
