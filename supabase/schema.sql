-- Give & Get Cape Cod — schema `gag` on the shared Supabase project.
-- Safe to run more than once. This file is not applied by the website.
-- Afterward: Dashboard → Project Settings → API → Exposed schemas → add `gag`
-- (keep public and the other app schemas). Then fill js/config.js.
-- The browser cannot insert into tables. Writes go through the functions below.
-- Public reads use gag.listings_public, which has no contact columns.
-- Do not put a service-role key in the website.

create schema if not exists gag;

comment on schema gag is
  'Give and Get Cape Cod. Public cards are a redacted view. Phone and email live on listings and contact asks, readable only through owner-scoped functions.';

create schema if not exists extensions;

do $ext$
begin
  if not exists (select 1 from pg_extension where extname = 'pgcrypto') then
    create extension pgcrypto with schema extensions;
  end if;
exception when others then
  raise notice 'pgcrypto was not created here (%). gag.device_hash will use it if it already exists.', sqlerrm;
end
$ext$;

-- ---------------------------------------------------------------------------
-- Tables. Anon has no insert/update/delete grants, and no select on these.
-- ---------------------------------------------------------------------------

create table if not exists gag.settings (
  key text primary key,
  value jsonb not null
);

create table if not exists gag.blocked_terms (
  term text primary key
);

create table if not exists gag.prohibited_terms (
  term text primary key,
  group_id text not null
);

create table if not exists gag.categories (
  id text primary key
);

create table if not exists gag.towns (
  name text primary key
);

create table if not exists gag.listings (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  kind text not null,
  title text not null,
  category text not null,
  condition text not null,
  town text not null,
  price_cents integer,
  pickup_notes text not null default '',
  photo_alt text,
  display_name text,
  status text not null default 'open',
  owner_hash text not null,
  contact_method text not null,
  contact_value text not null,
  admin_hidden boolean not null default false,
  auto_hidden boolean not null default false,
  matched_listing_id uuid
);

create table if not exists gag.listing_reports (
  listing_id uuid not null references gag.listings (id) on delete cascade,
  device_hash text not null,
  created_at timestamptz not null default now(),
  primary key (listing_id, device_hash)
);

create table if not exists gag.contact_requests (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  listing_id uuid not null references gag.listings (id) on delete cascade,
  requester_hash text not null,
  requester_name text,
  message text not null,
  requester_method text not null,
  requester_value text not null,
  status text not null default 'pending'
);

create table if not exists gag.submissions (
  idempotency_key uuid primary key,
  kind text not null,
  created_at timestamptz not null default now(),
  ref_id uuid,
  device_hash text not null
);

create table if not exists gag.device_daily (
  device_hash text not null,
  day date not null,
  listing_count integer not null default 0,
  contact_count integer not null default 0,
  primary key (device_hash, day)
);

create table if not exists gag.feed_signal (
  id integer primary key,
  updated_at timestamptz not null default now(),
  constraint gag_signal_singleton check (id = 1)
);

insert into gag.settings (key, value) values
  ('listings_per_device_per_day', '8'::jsonb),
  ('contacts_per_device_per_day', '12'::jsonb),
  ('reports_to_hide', '3'::jsonb)
on conflict (key) do nothing;

insert into gag.feed_signal (id) values (1) on conflict (id) do nothing;

insert into gag.blocked_terms (term) values
  ('asshole'),
  ('bastard'),
  ('bitch'),
  ('bullshit'),
  ('crap'),
  ('damn'),
  ('dick'),
  ('faggot'),
  ('fuck'),
  ('fucking'),
  ('nigger'),
  ('nigga'),
  ('retard'),
  ('shit'),
  ('slut')
on conflict (term) do nothing;

insert into gag.prohibited_terms (term, group_id) values
  ('firearm', 'weapons'),
  ('gun', 'weapons'),
  ('rifle', 'weapons'),
  ('pistol', 'weapons'),
  ('handgun', 'weapons'),
  ('ammunition', 'weapons'),
  ('ammo', 'weapons'),
  ('taser', 'weapons'),
  ('switchblade', 'weapons'),
  ('explosive', 'weapons'),
  ('marijuana', 'drugs'),
  ('cannabis', 'drugs'),
  ('cocaine', 'drugs'),
  ('heroin', 'drugs'),
  ('fentanyl', 'drugs'),
  ('meth', 'drugs'),
  ('weed', 'drugs'),
  ('alcohol', 'alcohol'),
  ('beer', 'alcohol'),
  ('wine', 'alcohol'),
  ('liquor', 'alcohol'),
  ('booze', 'alcohol'),
  ('vodka', 'alcohol'),
  ('whiskey', 'alcohol'),
  ('whisky', 'alcohol'),
  ('rum', 'alcohol'),
  ('tequila', 'alcohol'),
  ('medication', 'medications'),
  ('prescription', 'medications'),
  ('pharmacy', 'medications'),
  ('antibiotic', 'medications'),
  ('insulin', 'medications'),
  ('recalled', 'recalled'),
  ('live animal', 'animals'),
  ('puppy', 'animals'),
  ('kitten', 'animals'),
  ('pet for sale', 'animals')
on conflict (term) do nothing;

insert into gag.categories (id) values
  ('furniture'),
  ('clothing'),
  ('kids'),
  ('kitchen'),
  ('tools'),
  ('sports'),
  ('electronics'),
  ('books'),
  ('other')
on conflict (id) do nothing;

insert into gag.towns (name) values
  ('Bourne, MA'),
  ('Sandwich, MA'),
  ('Falmouth, MA'),
  ('Mashpee, MA'),
  ('Barnstable, MA'),
  ('Yarmouth, MA'),
  ('Dennis, MA'),
  ('Harwich, MA'),
  ('Brewster, MA'),
  ('Chatham, MA'),
  ('Orleans, MA'),
  ('Eastham, MA'),
  ('Wellfleet, MA'),
  ('Truro, MA'),
  ('Provincetown, MA')
on conflict (name) do nothing;

-- ---------------------------------------------------------------------------
-- Constraints
-- ---------------------------------------------------------------------------

do $constraints$
begin
  if not exists (select 1 from pg_constraint where conname = 'gag_listings_kind') then
    alter table gag.listings add constraint gag_listings_kind check (kind in ('offer', 'request'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'gag_listings_status') then
    alter table gag.listings add constraint gag_listings_status check (status in ('open', 'matched', 'fulfilled', 'removed'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'gag_listings_title_len') then
    alter table gag.listings add constraint gag_listings_title_len check (char_length(btrim(title)) between 3 and 80);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'gag_listings_pickup_len') then
    alter table gag.listings add constraint gag_listings_pickup_len check (char_length(pickup_notes) <= 280);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'gag_listings_price') then
    alter table gag.listings add constraint gag_listings_price check (
      (kind = 'request' and price_cents is null)
      or (kind = 'offer' and (price_cents is null or price_cents between 100 and 500000))
    );
  end if;
  if not exists (select 1 from pg_constraint where conname = 'gag_listings_contact_method') then
    alter table gag.listings add constraint gag_listings_contact_method check (contact_method in ('phone', 'email'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'gag_listings_contact_len') then
    alter table gag.listings add constraint gag_listings_contact_len check (char_length(btrim(contact_value)) between 4 and 80);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'gag_contact_status') then
    alter table gag.contact_requests add constraint gag_contact_status check (status in ('pending', 'approved', 'declined'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'gag_contact_message_len') then
    alter table gag.contact_requests add constraint gag_contact_message_len check (char_length(btrim(message)) between 2 and 280);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'gag_contact_method') then
    alter table gag.contact_requests add constraint gag_contact_method check (requester_method in ('phone', 'email'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'gag_device_daily_counts') then
    alter table gag.device_daily add constraint gag_device_daily_counts check (
      listing_count >= 0 and listing_count <= 50
      and contact_count >= 0 and contact_count <= 50
    );
  end if;
end
$constraints$;

create unique index if not exists gag_contact_one_pending
  on gag.contact_requests (listing_id, requester_hash)
  where status = 'pending';

create index if not exists gag_listings_board_idx
  on gag.listings (created_at desc)
  where status in ('open', 'matched', 'fulfilled') and not admin_hidden and not auto_hidden;

create index if not exists gag_contact_listing_idx on gag.contact_requests (listing_id, created_at desc);
create index if not exists gag_contact_requester_idx on gag.contact_requests (requester_hash, created_at desc);

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

create or replace function gag.device_hash(p_token text)
returns text
language plpgsql
stable
set search_path = pg_catalog, gag, public, extensions
as $fn$
declare
  result text;
begin
  if p_token is null or char_length(p_token) < 20 or char_length(p_token) > 80 then
    return null;
  end if;
  if exists (
    select 1 from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'extensions' and p.proname = 'digest'
  ) then
    execute 'select encode(extensions.digest($1::text, ''sha256''), ''hex'')' into result using p_token;
    return result;
  end if;
  execute 'select encode(public.digest($1::text, ''sha256''), ''hex'')' into result using p_token;
  return result;
end;
$fn$;

create or replace function gag.text_has_pii(p_text text)
returns boolean
language sql
immutable
set search_path = pg_catalog
as $fn$
  select coalesce(p_text, '') ~ '[0-9](?:[[:space:]().+-]*[0-9]){6,}'
    or coalesce(p_text, '') ~* '[[:alnum:]._%+-]+@[[:alnum:].-]+[.][[:alpha:]]{2,}'
    or coalesce(p_text, '') ~* 'https?://'
    or coalesce(p_text, '') ~* 'www[.]'
    or coalesce(p_text, '') ~* '(javascript|data):'
    or coalesce(p_text, '') ~* '[[:digit:]]+[[:space:]]+[^[:space:]]+[[:space:]]+(street|st|avenue|ave|road|rd|drive|dr|lane|ln|boulevard|blvd|court|ct)\M'
    or coalesce(p_text, '') ~* 'p\.?[[:space:]]*o\.?[[:space:]]*box';
$fn$;

create or replace function gag.text_is_blocked(p_text text)
returns boolean
language sql
stable
set search_path = pg_catalog, gag, public
as $fn$
  select exists (
    select 1 from gag.blocked_terms t
    where coalesce(p_text, '') ~* ('\m' || t.term || '\M')
  );
$fn$;

create or replace function gag.text_is_prohibited(p_text text)
returns boolean
language sql
stable
set search_path = pg_catalog, gag, public
as $fn$
  select exists (
    select 1 from gag.prohibited_terms t
    where (
      position(' ' in t.term) > 0
      and position(lower(t.term) in lower(coalesce(p_text, ''))) > 0
    ) or (
      position(' ' in t.term) = 0
      and coalesce(p_text, '') ~* ('\m' || t.term || '\M')
    )
  );
$fn$;

create or replace function gag.is_shouting(p_text text)
returns boolean
language sql
immutable
set search_path = pg_catalog
as $fn$
  select char_length(regexp_replace(coalesce(p_text, ''), '[^A-Za-z]', '', 'g')) >= 12
    and char_length(regexp_replace(coalesce(p_text, ''), '[^A-Z]', '', 'g'))::numeric
      / greatest(char_length(regexp_replace(coalesce(p_text, ''), '[^A-Za-z]', '', 'g')), 1) >= 0.8;
$fn$;

create or replace function gag.setting_int(p_key text, p_fallback integer)
returns integer
language sql
stable
set search_path = pg_catalog, gag, public
as $fn$
  select coalesce((select (value #>> '{}')::integer from gag.settings where key = p_key), p_fallback);
$fn$;

create or replace function gag.touch_feed()
returns void
language sql
security definer
set search_path = pg_catalog, gag, public
as $fn$
  update gag.feed_signal set updated_at = now() where id = 1;
$fn$;

create or replace function gag.contact_ok(p_method text, p_value text)
returns boolean
language sql
immutable
set search_path = pg_catalog
as $fn$
  select case
    when p_method = 'phone' then char_length(regexp_replace(coalesce(p_value, ''), '\D', '', 'g')) between 10 and 15
    when p_method = 'email' then coalesce(p_value, '') ~* '^[[:alnum:]._%+-]+@[[:alnum:].-]+[.][[:alpha:]]{2,}$'
      and char_length(p_value) <= 80
    else false
  end;
$fn$;

create or replace function gag.public_text_problem(p_text text)
returns text
language plpgsql
stable
set search_path = pg_catalog, gag, public
as $fn$
begin
  if gag.text_has_pii(p_text) then
    return 'Leave phone numbers, email addresses, street addresses, and web links out of the description.';
  end if;
  if gag.text_is_prohibited(p_text) then
    return 'This board can’t list weapons, drugs, alcohol, medications, recalled items, or live animals.';
  end if;
  if gag.text_is_blocked(p_text) then
    return 'Please keep the wording kind. This is a family board.';
  end if;
  if gag.is_shouting(p_text) then
    return 'Please don’t post in all caps.';
  end if;
  return null;
end;
$fn$;

-- ---------------------------------------------------------------------------
-- Writes. Honeypot hits pretend to succeed and store nothing.
-- ---------------------------------------------------------------------------

create or replace function gag.submit_listing(
  p_idempotency_key uuid,
  p_device_token text,
  p_honeypot text,
  p_kind text,
  p_title text,
  p_category text,
  p_condition text,
  p_town text,
  p_price_cents integer,
  p_pickup text,
  p_photo_alt text,
  p_display_name text,
  p_contact_method text,
  p_contact_value text
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, gag, public
as $fn$
declare
  v_hash text;
  v_existing uuid;
  v_title text;
  v_pickup text;
  v_name text;
  v_alt text;
  v_contact text;
  v_price integer;
  v_problem text;
  v_cap integer;
  v_bumped integer;
  v_id uuid;
begin
  if coalesce(btrim(p_honeypot), '') <> '' then
    return jsonb_build_object('ok', true, 'ignored', true);
  end if;
  if p_idempotency_key is null then
    return jsonb_build_object('ok', false, 'error', 'Missing submission key.');
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_idempotency_key::text, 0));
  select ref_id into v_existing from gag.submissions where idempotency_key = p_idempotency_key;
  if found then
    return jsonb_build_object('ok', true, 'duplicate', true, 'id', v_existing);
  end if;
  v_hash := gag.device_hash(p_device_token);
  if v_hash is null then
    return jsonb_build_object('ok', false, 'error', 'This browser could not be recognized.');
  end if;
  if p_kind not in ('offer', 'request') then
    return jsonb_build_object('ok', false, 'error', 'Choose an offer or a request.');
  end if;
  if not exists (select 1 from gag.categories where id = p_category) then
    return jsonb_build_object('ok', false, 'error', 'Choose a category.');
  end if;
  if p_town is null or not exists (select 1 from gag.towns where name = btrim(p_town)) then
    return jsonb_build_object('ok', false, 'error', 'Choose a Cape Cod town.');
  end if;
  if p_kind = 'offer' and p_condition not in ('like-new', 'good', 'fair', 'parts') then
    return jsonb_build_object('ok', false, 'error', 'Choose a condition.');
  end if;
  if p_kind = 'request' and p_condition not in ('like-new', 'good', 'fair', 'parts', 'any') then
    return jsonb_build_object('ok', false, 'error', 'Choose a condition.');
  end if;

  v_title := btrim(coalesce(p_title, ''));
  v_pickup := btrim(coalesce(p_pickup, ''));
  v_name := coalesce(nullif(btrim(coalesce(p_display_name, '')), ''), 'A neighbor');
  v_alt := nullif(btrim(coalesce(p_photo_alt, '')), '');
  v_contact := btrim(coalesce(p_contact_value, ''));
  if char_length(v_title) < 3 or char_length(v_title) > 80 or char_length(v_pickup) > 280 or char_length(v_name) > 40 then
    return jsonb_build_object('ok', false, 'error', 'Check the title, the pickup note, and the name length.');
  end if;
  if v_alt is not null and char_length(v_alt) > 80 then
    return jsonb_build_object('ok', false, 'error', 'Please keep the photo description short.');
  end if;
  v_problem := gag.public_text_problem(v_title || ' ' || v_pickup || ' ' || v_name || ' ' || coalesce(v_alt, ''));
  if v_problem is not null then
    return jsonb_build_object('ok', false, 'error', v_problem);
  end if;
  if not gag.contact_ok(p_contact_method, v_contact) then
    return jsonb_build_object('ok', false, 'error', 'Add a phone number or email for the private contact. It stays off the board.');
  end if;
  if p_contact_method = 'phone'
     and position(regexp_replace(v_contact, '\D', '', 'g') in regexp_replace(v_title || v_pickup || v_name, '\D', '', 'g')) > 0 then
    return jsonb_build_object('ok', false, 'error', 'Leave the phone number out of the description. Use the private contact field.');
  end if;
  if p_contact_method = 'email'
     and position(lower(v_contact) in lower(v_title || ' ' || v_pickup || ' ' || v_name)) > 0 then
    return jsonb_build_object('ok', false, 'error', 'Leave the email out of the description. Use the private contact field.');
  end if;

  if p_kind = 'request' or p_price_cents is null or p_price_cents = 0 then
    v_price := null;
  elsif p_price_cents < 100 or p_price_cents > 500000 then
    return jsonb_build_object('ok', false, 'error', 'Enter a whole-dollar price from $1 to $5000, or choose free.');
  else
    v_price := p_price_cents;
  end if;

  v_cap := gag.setting_int('listings_per_device_per_day', 8);
  insert into gag.device_daily (device_hash, day, listing_count, contact_count)
  values (v_hash, current_date, 0, 0)
  on conflict (device_hash, day) do nothing;
  update gag.device_daily
  set listing_count = listing_count + 1
  where device_hash = v_hash
    and day = current_date
    and listing_count < v_cap
  returning listing_count into v_bumped;
  if v_bumped is null then
    return jsonb_build_object('ok', false, 'error', 'That’s enough new listings from this device for today.');
  end if;

  insert into gag.listings (
    kind, title, category, condition, town, price_cents, pickup_notes, photo_alt,
    display_name, status, owner_hash, contact_method, contact_value
  ) values (
    p_kind, v_title, p_category, p_condition, btrim(p_town), v_price, v_pickup, v_alt,
    v_name, 'open', v_hash, p_contact_method, v_contact
  ) returning id into v_id;

  insert into gag.submissions (idempotency_key, kind, ref_id, device_hash)
  values (p_idempotency_key, 'listing', v_id, v_hash);
  perform gag.touch_feed();
  return jsonb_build_object('ok', true, 'id', v_id, 'duplicate', false);
end;
$fn$;

create or replace function gag.request_contact(
  p_idempotency_key uuid,
  p_device_token text,
  p_honeypot text,
  p_listing_id uuid,
  p_message text,
  p_name text,
  p_contact_method text,
  p_contact_value text
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, gag, public
as $fn$
declare
  v_hash text;
  v_existing uuid;
  v_pending uuid;
  v_message text;
  v_name text;
  v_contact text;
  v_problem text;
  v_cap integer;
  v_bumped integer;
  v_id uuid;
begin
  if coalesce(btrim(p_honeypot), '') <> '' then
    return jsonb_build_object('ok', true, 'ignored', true);
  end if;
  if p_idempotency_key is null or p_listing_id is null then
    return jsonb_build_object('ok', false, 'error', 'Missing submission key.');
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_idempotency_key::text, 0));
  select ref_id into v_existing from gag.submissions where idempotency_key = p_idempotency_key;
  if found then
    return jsonb_build_object('ok', true, 'duplicate', true, 'id', v_existing, 'status', 'pending');
  end if;
  v_hash := gag.device_hash(p_device_token);
  if v_hash is null then
    return jsonb_build_object('ok', false, 'error', 'This browser could not be recognized.');
  end if;
  if not exists (
    select 1 from gag.listings
    where id = p_listing_id and status <> 'removed' and not admin_hidden and not auto_hidden
  ) then
    return jsonb_build_object('ok', false, 'error', 'That listing is not on the board.');
  end if;
  v_message := btrim(coalesce(p_message, ''));
  v_name := coalesce(nullif(btrim(coalesce(p_name, '')), ''), 'A neighbor');
  v_contact := btrim(coalesce(p_contact_value, ''));
  if char_length(v_message) < 2 or char_length(v_message) > 280 or char_length(v_name) > 40 then
    return jsonb_build_object('ok', false, 'error', 'Add a short note, and keep your name brief.');
  end if;
  v_problem := gag.public_text_problem(v_message || ' ' || v_name);
  if v_problem is not null then
    return jsonb_build_object('ok', false, 'error', v_problem);
  end if;
  if not gag.contact_ok(p_contact_method, v_contact) then
    return jsonb_build_object('ok', false, 'error', 'Add the phone or email they may use after they approve.');
  end if;
  if p_contact_method = 'phone'
     and position(regexp_replace(v_contact, '\D', '', 'g') in regexp_replace(v_message || v_name, '\D', '', 'g')) > 0 then
    return jsonb_build_object('ok', false, 'error', 'Put your phone in the contact field only, not in the note.');
  end if;
  if p_contact_method = 'email' and position(lower(v_contact) in lower(v_message || ' ' || v_name)) > 0 then
    return jsonb_build_object('ok', false, 'error', 'Put your email in the contact field only, not in the note.');
  end if;

  select id into v_pending
  from gag.contact_requests
  where listing_id = p_listing_id and requester_hash = v_hash and status = 'pending';
  if found then
    return jsonb_build_object('ok', true, 'duplicate', true, 'id', v_pending, 'status', 'pending');
  end if;

  v_cap := gag.setting_int('contacts_per_device_per_day', 12);
  insert into gag.device_daily (device_hash, day, listing_count, contact_count)
  values (v_hash, current_date, 0, 0)
  on conflict (device_hash, day) do nothing;
  update gag.device_daily
  set contact_count = contact_count + 1
  where device_hash = v_hash
    and day = current_date
    and contact_count < v_cap
  returning contact_count into v_bumped;
  if v_bumped is null then
    return jsonb_build_object('ok', false, 'error', 'That’s enough contact asks from this device for today.');
  end if;

  insert into gag.contact_requests (
    listing_id, requester_hash, requester_name, message, requester_method, requester_value, status
  ) values (
    p_listing_id, v_hash, v_name, v_message, p_contact_method, v_contact, 'pending'
  ) returning id into v_id;
  insert into gag.submissions (idempotency_key, kind, ref_id, device_hash)
  values (p_idempotency_key, 'contact', v_id, v_hash);
  return jsonb_build_object('ok', true, 'id', v_id, 'status', 'pending');
end;
$fn$;

create or replace function gag.decide_contact(
  p_idempotency_key uuid,
  p_device_token text,
  p_honeypot text,
  p_request_id uuid,
  p_action text
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, gag, public
as $fn$
declare
  v_hash text;
  v_existing uuid;
  v_owner text;
  v_status text;
  v_method text;
  v_value text;
begin
  if coalesce(btrim(p_honeypot), '') <> '' then
    return jsonb_build_object('ok', true, 'ignored', true);
  end if;
  if p_idempotency_key is null or p_request_id is null or p_action not in ('approve', 'decline') then
    return jsonb_build_object('ok', false, 'error', 'Missing request.');
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_idempotency_key::text, 0));
  select ref_id into v_existing from gag.submissions where idempotency_key = p_idempotency_key;
  if found then
    return jsonb_build_object('ok', true, 'duplicate', true, 'id', v_existing);
  end if;
  v_hash := gag.device_hash(p_device_token);
  if v_hash is null then
    return jsonb_build_object('ok', false, 'error', 'This browser could not be recognized.');
  end if;

  select l.owner_hash, c.status, c.requester_method, c.requester_value
    into v_owner, v_status, v_method, v_value
  from gag.contact_requests c
  join gag.listings l on l.id = c.listing_id
  where c.id = p_request_id;

  if v_owner is null then
    return jsonb_build_object('ok', false, 'error', 'That ask is not on the board.');
  end if;
  if v_owner <> v_hash then
    return jsonb_build_object('ok', false, 'error', 'Only the person who posted this can approve.');
  end if;
  if v_status <> 'pending' then
    insert into gag.submissions (idempotency_key, kind, ref_id, device_hash)
    values (p_idempotency_key, 'decide', p_request_id, v_hash);
    return jsonb_build_object('ok', true, 'id', p_request_id, 'status', v_status);
  end if;

  update gag.contact_requests
  set status = case when p_action = 'approve' then 'approved' else 'declined' end
  where id = p_request_id
  returning status into v_status;

  insert into gag.submissions (idempotency_key, kind, ref_id, device_hash)
  values (p_idempotency_key, 'decide', p_request_id, v_hash);

  if v_status = 'approved' then
    return jsonb_build_object(
      'ok', true, 'id', p_request_id, 'status', 'approved',
      'requester_method', v_method, 'requester_contact', v_value
    );
  end if;
  return jsonb_build_object('ok', true, 'id', p_request_id, 'status', 'declined');
end;
$fn$;

create or replace function gag.report_listing(
  p_listing_id uuid,
  p_device_token text,
  p_honeypot text
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, gag, public
as $fn$
declare
  v_hash text;
  v_count integer;
  v_cap integer;
begin
  if coalesce(btrim(p_honeypot), '') <> '' then
    return jsonb_build_object('ok', true, 'ignored', true);
  end if;
  v_hash := gag.device_hash(p_device_token);
  if v_hash is null or p_listing_id is null then
    return jsonb_build_object('ok', false, 'error', 'That listing could not be reported.');
  end if;
  if not exists (select 1 from gag.listings where id = p_listing_id) then
    return jsonb_build_object('ok', false, 'error', 'That listing is not on the board.');
  end if;
  insert into gag.listing_reports (listing_id, device_hash)
  values (p_listing_id, v_hash)
  on conflict (listing_id, device_hash) do nothing;
  select count(*) into v_count from gag.listing_reports where listing_id = p_listing_id;
  v_cap := gag.setting_int('reports_to_hide', 3);
  if v_count >= v_cap then
    update gag.listings set auto_hidden = true where id = p_listing_id;
    perform gag.touch_feed();
  end if;
  return jsonb_build_object('ok', true, 'reports', v_count, 'hidden', v_count >= v_cap);
end;
$fn$;

create or replace function gag.set_listing_status(
  p_idempotency_key uuid,
  p_device_token text,
  p_honeypot text,
  p_listing_id uuid,
  p_status text,
  p_matched_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, gag, public
as $fn$
declare
  v_hash text;
  v_existing uuid;
  v_owner text;
begin
  if coalesce(btrim(p_honeypot), '') <> '' then
    return jsonb_build_object('ok', true, 'ignored', true);
  end if;
  if p_idempotency_key is null or p_listing_id is null or p_status not in ('open', 'matched', 'fulfilled', 'removed') then
    return jsonb_build_object('ok', false, 'error', 'That status isn’t available.');
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_idempotency_key::text, 0));
  select ref_id into v_existing from gag.submissions where idempotency_key = p_idempotency_key;
  if found then
    return jsonb_build_object('ok', true, 'duplicate', true, 'id', v_existing);
  end if;
  v_hash := gag.device_hash(p_device_token);
  if v_hash is null then
    return jsonb_build_object('ok', false, 'error', 'This browser could not be recognized.');
  end if;
  select owner_hash into v_owner from gag.listings where id = p_listing_id;
  if v_owner is null then
    return jsonb_build_object('ok', false, 'error', 'That listing is not on the board.');
  end if;
  if v_owner <> v_hash then
    return jsonb_build_object('ok', false, 'error', 'You can update listings you posted.');
  end if;
  update gag.listings
  set status = p_status,
      matched_listing_id = case when p_status = 'matched' then p_matched_id else matched_listing_id end
  where id = p_listing_id;
  insert into gag.submissions (idempotency_key, kind, ref_id, device_hash)
  values (p_idempotency_key, 'status', p_listing_id, v_hash);
  perform gag.touch_feed();
  return jsonb_build_object('ok', true, 'id', p_listing_id, 'status', p_status);
end;
$fn$;

create or replace function gag.my_inbox(p_device_token text)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, gag, public
as $fn$
declare
  v_hash text;
begin
  v_hash := gag.device_hash(p_device_token);
  if v_hash is null then
    return jsonb_build_object('ok', false, 'error', 'This browser could not be recognized.');
  end if;
  return jsonb_build_object('ok', true, 'requests', coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', c.id,
      'listing_id', c.listing_id,
      'listing_title', l.title,
      'message', c.message,
      'requester_name', coalesce(c.requester_name, 'A neighbor'),
      'status', c.status,
      'created_at', c.created_at,
      'requester_method', case when c.status = 'approved' then c.requester_method else null end,
      'requester_contact', case when c.status = 'approved' then c.requester_value else null end
    ) order by c.created_at desc)
    from gag.contact_requests c
    join gag.listings l on l.id = c.listing_id
    where l.owner_hash = v_hash
  ), '[]'::jsonb));
end;
$fn$;

create or replace function gag.my_outgoing(p_device_token text)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, gag, public
as $fn$
declare
  v_hash text;
begin
  v_hash := gag.device_hash(p_device_token);
  if v_hash is null then
    return jsonb_build_object('ok', false, 'error', 'This browser could not be recognized.');
  end if;
  return jsonb_build_object('ok', true, 'requests', coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', c.id,
      'listing_id', c.listing_id,
      'listing_title', l.title,
      'message', c.message,
      'status', c.status,
      'created_at', c.created_at,
      'lister_method', case when c.status = 'approved' then l.contact_method else null end,
      'lister_contact', case when c.status = 'approved' then l.contact_value else null end
    ) order by c.created_at desc)
    from gag.contact_requests c
    join gag.listings l on l.id = c.listing_id
    where c.requester_hash = v_hash
  ), '[]'::jsonb));
end;
$fn$;

-- Inside SECURITY DEFINER, current_user is the owner, not the caller.
create or replace function gag.caller_role()
returns text
language plpgsql
stable
set search_path = pg_catalog, gag, public
as $fn$
declare
  result text;
begin
  if to_regprocedure('auth.role()') is not null then
    execute 'select auth.role()' into result;
    if result is not null and btrim(result) <> '' then
      return result;
    end if;
  end if;
  result := nullif(current_setting('request.jwt.claim.role', true), '');
  if result is not null then
    return result;
  end if;
  result := nullif(current_setting('role', true), '');
  if result is not null and result <> 'none' then
    return result;
  end if;
  return session_user;
end;
$fn$;

create or replace function gag.is_site_admin()
returns boolean
language plpgsql
stable
security definer
set search_path = pg_catalog, gag, public
as $fn$
declare
  v_uid uuid;
  v_email text;
  v_ok boolean := false;
  v_has_user boolean := false;
  v_has_email boolean := false;
begin
  if to_regclass('public.site_admins') is null then
    return false;
  end if;
  begin
    v_uid := auth.uid();
    v_email := nullif(auth.jwt() ->> 'email', '');
  exception when undefined_function then
    return false;
  end;
  select exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'site_admins' and column_name = 'user_id'
  ) into v_has_user;
  select exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'site_admins' and column_name = 'email'
  ) into v_has_email;
  if v_has_user and v_uid is not null then
    execute 'select exists (select 1 from public.site_admins where user_id = $1)' into v_ok using v_uid;
    if v_ok then return true; end if;
  end if;
  if v_has_email and v_email is not null then
    execute 'select exists (select 1 from public.site_admins where lower(email) = lower($1))' into v_ok using v_email;
    if v_ok then return true; end if;
  end if;
  return false;
end;
$fn$;

create or replace function gag.admin_queue()
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, gag, public
as $fn$
begin
  if not gag.is_site_admin() then
    return jsonb_build_object('ok', false, 'error', 'Not an admin.');
  end if;
  return jsonb_build_object(
    'ok', true,
    'listings', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id, 'title', title, 'kind', kind, 'town', town, 'category', category,
        'status', status, 'admin_hidden', admin_hidden, 'auto_hidden', auto_hidden
      ) order by created_at desc)
      from (select * from gag.listings order by created_at desc limit 40) q
    ), '[]'::jsonb)
  );
end;
$fn$;

create or replace function gag.admin_hide(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, gag, public
as $fn$
begin
  if not gag.is_site_admin() then
    return jsonb_build_object('ok', false, 'error', 'Not an admin.');
  end if;
  update gag.listings set admin_hidden = true where id = p_id;
  perform gag.touch_feed();
  return jsonb_build_object('ok', true, 'id', p_id);
end;
$fn$;

-- ---------------------------------------------------------------------------
-- Reads. The public view lists cards only. No contact columns.
-- ---------------------------------------------------------------------------

drop view if exists gag.possible_matches;
drop view if exists gag.listings_public;

create view gag.listings_public
with (security_invoker = false) as
  select
    id,
    created_at,
    kind,
    title,
    category,
    condition,
    town,
    price_cents,
    pickup_notes,
    photo_alt,
    display_name,
    status
  from gag.listings
  where status in ('open', 'matched', 'fulfilled')
    and not admin_hidden
    and not auto_hidden;

create view gag.possible_matches
with (security_invoker = false) as
  select
    o.id as offer_id,
    r.id as request_id,
    o.category,
    o.town as offer_town,
    r.town as request_town,
    (o.town = r.town) as same_town
  from gag.listings o
  join gag.listings r
    on r.kind = 'request'
   and o.kind = 'offer'
   and o.category = r.category
  where o.status = 'open'
    and r.status = 'open'
    and not o.admin_hidden and not o.auto_hidden
    and not r.admin_hidden and not r.auto_hidden;

comment on table gag.listings is
  'Offers and requests. contact_value and owner_hash are private. The public view omits them.';
comment on table gag.contact_requests is
  'An ask to connect. requester_value is returned only after the lister approves, and only to that device token.';
comment on view gag.listings_public is
  'Redacted board: open, matched, and fulfilled listings that are not hidden. No phone, email, or owner hash.';
comment on view gag.possible_matches is
  'Offer and request pairs in the same category. Towns are included. Contacts are not.';

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------

do $grants$
declare
  role_name text;
begin
  foreach role_name in array array['anon', 'authenticated', 'service_role'] loop
    if exists (select 1 from pg_roles where rolname = role_name) then
      execute format('grant usage on schema gag to %I', role_name);
    end if;
  end loop;

  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant all on all tables in schema gag to service_role';
    execute 'grant all on all sequences in schema gag to service_role';
  end if;

  foreach role_name in array array['anon', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = role_name) then
      execute format('revoke all on all tables in schema gag from %I', role_name);
      execute format('grant select on gag.listings_public to %I', role_name);
      execute format('grant select on gag.possible_matches to %I', role_name);
      execute format('grant select on gag.feed_signal to %I', role_name);
      execute format('revoke insert, update, delete on gag.listings_public, gag.possible_matches from %I', role_name);
    end if;
  end loop;
end
$grants$;

revoke all on all functions in schema gag from public;

do $strip$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on all functions in schema gag from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on all functions in schema gag from authenticated;
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant execute on all functions in schema gag to service_role';
  end if;
end
$strip$;

do $exec$
declare
  role_name text;
  fn text;
begin
  foreach role_name in array array['anon', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = role_name) then
      foreach fn in array array[
        'gag.submit_listing(uuid,text,text,text,text,text,text,text,integer,text,text,text,text,text)',
        'gag.request_contact(uuid,text,text,uuid,text,text,text,text)',
        'gag.decide_contact(uuid,text,text,uuid,text)',
        'gag.report_listing(uuid,text,text)',
        'gag.set_listing_status(uuid,text,text,uuid,text,uuid)',
        'gag.my_inbox(text)',
        'gag.my_outgoing(text)'
      ]
      loop
        execute format('grant execute on function %s to %I', fn, role_name);
      end loop;
    end if;
  end loop;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    grant execute on function gag.admin_queue() to authenticated;
    grant execute on function gag.admin_hide(uuid) to authenticated;
    grant execute on function gag.is_site_admin() to authenticated;
  end if;
end
$exec$;

alter table gag.settings enable row level security;
alter table gag.blocked_terms enable row level security;
alter table gag.prohibited_terms enable row level security;
alter table gag.categories enable row level security;
alter table gag.towns enable row level security;
alter table gag.listings enable row level security;
alter table gag.listing_reports enable row level security;
alter table gag.contact_requests enable row level security;
alter table gag.submissions enable row level security;
alter table gag.device_daily enable row level security;
alter table gag.feed_signal enable row level security;

alter table gag.settings force row level security;
alter table gag.blocked_terms force row level security;
alter table gag.prohibited_terms force row level security;
alter table gag.categories force row level security;
alter table gag.towns force row level security;
alter table gag.listings force row level security;
alter table gag.listing_reports force row level security;
alter table gag.contact_requests force row level security;
alter table gag.submissions force row level security;
alter table gag.device_daily force row level security;
alter table gag.feed_signal force row level security;

drop policy if exists gag_signal_read on gag.feed_signal;
create policy gag_signal_read on gag.feed_signal
  for select to anon, authenticated
  using (id = 1);

do $pub$
declare
  t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['feed_signal'] loop
      if not exists (
        select 1 from pg_publication_tables
        where pubname = 'supabase_realtime'
          and schemaname = 'gag'
          and tablename = t
      ) then
        execute format('alter publication supabase_realtime add table gag.%I', t);
      end if;
    end loop;
  end if;
end
$pub$;

notify pgrst, 'reload schema';
