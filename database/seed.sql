-- Fictional myLRT data for a new, empty local database after schema.sql.
-- Random demo passwords were discarded. For login tests, supply local bcrypt
-- hashes in an in-memory copy of this script before loading that test database.

begin;

do $seed$
declare
    admin_id uuid;
    member_a uuid;
    member_b uuid;
    joined_at timestamptz := now() - interval '30 days';
begin
    if exists (select 1 from public.users)
        or exists (select 1 from public.announcements)
        or exists (select 1 from public.tickets)
        or exists (select 1 from public.ticket_updates)
        or exists (select 1 from public.session) then
        raise exception 'Seed requires empty myLRT tables.';
    end if;

    -- Both optional recovery fields stay null for these accounts.
    insert into public.users (full_name, email, password_hash, role, created_at, updated_at)
    values ('Aina Lim', 'aina@example.com', '$2b$12$jwqxiM.8cy6aHEFzkLB02.KKGOvFdSbXS2HzQyp1FYeXGANnAjkf2', 'admin', joined_at, joined_at)
    returning id into admin_id;

    insert into public.users (full_name, email, password_hash, role, created_at, updated_at)
    values ('Ravi Tan', 'ravi@example.com', '$2b$12$EjhTC9MVgpqkDz13QPT0F.dJnLnxw9HxXaW5pG3XENI3O1fnt.rDO', 'member', joined_at, joined_at)
    returning id into member_a;

    insert into public.users (full_name, email, password_hash, role, created_at, updated_at)
    values ('Mei Farah', 'mei@example.com', '$2b$12$H5bm9p/BBrJPaLPcKwZzauc8NDCSmJnKuTiopWhAh0BanTdW5YicK', 'member', joined_at, joined_at)
    returning id into member_b;

    -- A published notice stays hidden until its publication time arrives.
    insert into public.announcements (
        title, notice_type, priority, status, affected_area, latitude, longitude,
        description, highlight, advice, published_at, start_at, end_at,
        created_by, updated_by, created_at, updated_at
    ) values
        ('Footpath diversion at Gelugor', 'PEDESTRIAN_ACCESS', 'HIGH', 'PUBLISHED',
         'Jalan Sultan Azlan Shah, Gelugor', 5.3630, 100.3090,
         'Crews are laying cables beside the bus stop.', 'The footpath has moved behind the shelter.',
         'Follow the yellow arrows to the crossing.',
         now() - interval '3 days', now() - interval '1 day', now() + interval '4 days',
         admin_id, admin_id, now() - interval '4 days', now() - interval '3 days'),

        ('Crane lift in Bayan Baru', 'SCHEDULED_DISRUPTION', 'MEDIUM', 'PUBLISHED',
         'Jalan Mahsuri, Bayan Baru', 5.3260, 100.2810,
         'A crane will lift bridge sections into place.', 'One lane will close for six hours.',
         'Allow extra travel time and follow the signed diversion.',
         now() + interval '7 days', now() + interval '9 days', now() + interval '9 days 6 hours',
         admin_id, admin_id, now() - interval '2 days', now() - interval '1 day'),

        ('Proposed loading zone in Sungai Nibong', 'ROAD_CONDITION', 'LOW', 'DRAFT',
         'Jalan Aziz Ibrahim, Sungai Nibong', 5.3390, 100.3010,
         'The team is reviewing a loading area for delivery trucks.', '', '',
         null, null, null, admin_id, admin_id, now() - interval '6 hours', now() - interval '6 hours'),

        ('Lane reopened in Jelutong', 'ROAD_CLOSURE', 'MEDIUM', 'ARCHIVED',
         'Jalan Jelutong, Jelutong', 5.3920, 100.3160,
         'The crew finished relocating utility pipes.', 'Both lanes are open again.',
         'Watch for the new lane markings.',
         now() - interval '15 days', now() - interval '14 days', now() - interval '10 days',
         admin_id, admin_id, now() - interval '16 days', now() - interval '9 days');

    -- Insert the final ticket state directly so its timestamps match the history.
    insert into public.tickets (user_id, category, location, description, status, created_at, updated_at)
    values
        (member_a, 'noise', 'Jalan Perak, Jelutong',
         'The generator beside the flats keeps running after the evening shift.',
         'resolved', now() - interval '8 days', now() - interval '6 days'),
        (member_b, 'dust', 'Jalan Tengah, Bayan Baru',
         'Dust from the unpaved truck exit is blowing into the food stalls.',
         'resolved', now() - interval '7 days', now() - interval '5 days'),
        (member_a, 'access', 'Jalan Sultan Azlan Shah, Gelugor',
         'The gap between the fence and the shelter is too narrow for my wheelchair.',
         'under_review', now() - interval '4 days', now() - interval '3 days'),
        (member_b, 'safety', 'Jalan Masjid Negeri, Green Lane',
         'Two loose barriers lean into the cycle lane near the junction.',
         'under_review', now() - interval '3 days', now() - interval '2 days'),
        (member_b, 'noise', 'Jalan Mahsuri, Bayan Baru',
         'Morning pile driving shakes the windows above the shops.',
         'submitted', now() - interval '20 hours', now() - interval '20 hours'),
        (member_a, 'dust', 'Jalan Aziz Ibrahim, Sungai Nibong',
         'Sand from uncovered lorries settles on the pedestrian crossing.',
         'submitted', now() - interval '4 hours', now() - interval '4 hours');

    -- The original submission belongs to the resident and has no reply.
    insert into public.ticket_updates (ticket_id, status, message, updated_by, created_at)
    select id, 'submitted', '', user_id, created_at
    from public.tickets
    order by created_at;

    insert into public.ticket_updates (ticket_id, status, message, updated_by, created_at)
    select id, 'under_review',
           case category
               when 'noise' then 'We are checking the generator schedule with the night supervisor.'
               when 'dust' then 'The site team will inspect the truck exit and wheel wash.'
               when 'access' then 'We have asked the crew to measure the gap and mark a wider route.'
               when 'safety' then 'A marshal is directing cyclists around the barriers until they are secured.'
           end,
           admin_id,
           case when status = 'resolved' then created_at + interval '1 day' else updated_at end
    from public.tickets
    where status in ('under_review', 'resolved')
    order by created_at;

    insert into public.ticket_updates (ticket_id, status, message, updated_by, created_at)
    select id, 'resolved',
           case category
               when 'noise' then 'The crew moved the generator and fitted an automatic evening shutoff.'
               when 'dust' then 'The exit is now paved and the wheel wash is working again.'
           end,
           admin_id, updated_at
    from public.tickets
    where status = 'resolved'
    order by created_at;
end;
$seed$;

commit;
