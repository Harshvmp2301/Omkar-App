-- ══════════════════════════════════════════════════════════════════════════
-- 0004 — the push system, and the RLS hardening around it
-- ══════════════════════════════════════════════════════════════════════════
--
-- WHY THIS FILE EXISTS. The push system has been running in production since
-- round 29/33/35, but its schema was never committed: it was applied by hand
-- from a chat note, and until this round the code that depends on it told the
-- reader to "run the SQL in TRANSFER-NOTES" — a file that is not in this
-- repository, so that instruction could never be followed. A fresh database
-- built from migrations 0001-0003 therefore has NO push tables at all, the
-- Edge Function in supabase/functions/push-send/index.ts would fail on its
-- first query, and nobody could reproduce the production schema. This file is
-- that schema, reverse-engineered from its three consumers:
--
--   · supabase/functions/push-send/index.ts — reads push_subscriptions
--     (endpoint, p256dh, auth, lang), reads and writes push_outbox
--     (kind, dedupe, data, title_en/kn, body_en/kn, sent_at, error,
--     created_at, id), reads and writes push_feed_state (kind, last_id,
--     updated_at), and deletes a subscription on a 404/410 from a push service.
--   · src/utils/supabase.js — stored a subscription with a plain POST plus a
--     PATCH-by-endpoint on 409, and deleted by endpoint.
--   · src/admin/views/PushAdmin.jsx — calls rpc("push_custom", {body_en,
--     body_kn}).
--
-- The Edge Function's own header comment states the intended design, and this
-- file implements exactly that: "a program date saved in the dashboard fires a
-- database trigger that drops a row into push_outbox"; "a custom message the
-- owner wrote arrives through the push_custom rpc"; feeds are compared
-- "against push_feed_state".
--
-- ──────────────────────────────────────────────────────────────────────────
-- APPLYING IT TO THE LIVE DATABASE — READ THIS FIRST
-- ──────────────────────────────────────────────────────────────────────────
-- The production project ALREADY has these three tables, created by hand. Every
-- statement here is idempotent, so re-running is safe, but that also means:
--
--   · `create table if not exists` is a NO-OP on the live database. The column
--     definitions and inline CHECK constraints below therefore apply only to a
--     FRESH database. They are deliberately NOT retro-fitted with
--     `alter table add constraint`, because a check that an existing row
--     violates would abort the whole migration. Length validation that must
--     hold everywhere lives in the RPCs instead, which is also where the
--     charter asks for it.
--   · The two places that could legitimately fail on live data (the partial
--     unique index on push_outbox.dedupe, and the new length checks on
--     messages) are wrapped so they report a NOTICE and carry on instead of
--     aborting. Each says what to run to finish the job by hand.
--
-- Run the whole file at once. The Supabase SQL editor and `supabase db push`
-- both wrap a migration in a transaction, so there is no explicit BEGIN here;
-- adding one would nest and only produce a warning.
--
-- ⚠ ONE CHANGE HERE CAN LOCK YOU OUT OF YOUR OWN DASHBOARD. Section 6 hardens
--   is_admin() to require a Google sign-in. If any admin row belongs to a
--   person who signs in with email/password or a magic link, that person loses
--   the dashboard the moment this runs. CHECK FIRST — see section 6 for the
--   exact query. The rollback for section 6 alone is at the bottom of the file.
--
-- NOTHING IN THIS FILE NEEDS THE service_role KEY, and no secret appears here.
-- The Edge Function keeps using service_role (it bypasses RLS by design and is
-- unaffected by the revokes below, which touch only anon and authenticated).

-- ══════════════════════════════════════════════════════════════════════════
-- 1. push_subscriptions — one row per device that asked to be rung
-- ══════════════════════════════════════════════════════════════════════════
-- endpoint is the push service's own URL and is what identifies a device, so it
-- carries the unique constraint; every consumer looks rows up by it.
--
-- Real key sizes, for the benefit of whoever wonders whether the checks are
-- tight enough: p256dh is the base64url of a 65-byte uncompressed P-256 point
-- (87 characters) and auth is the base64url of 16 bytes (22 characters). The
-- limits below are generous multiples, because rejecting a real device's keys
-- is a much worse failure than storing a slightly long string.
create table if not exists public.push_subscriptions (
  id         uuid primary key default gen_random_uuid(),
  endpoint   text not null unique,
  p256dh     text not null,
  auth       text not null,
  -- The device's language at enable time, so a Kannada phone reads Kannada.
  lang       text not null default 'en',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint push_sub_endpoint_len check (char_length(endpoint) between 1 and 1000),
  constraint push_sub_p256dh_len   check (char_length(p256dh) between 1 and 200),
  constraint push_sub_auth_len     check (char_length(auth) between 1 and 100),
  constraint push_sub_lang_len     check (char_length(lang) between 1 and 8)
);

-- ROLLBACK (section 1): drop table if exists public.push_subscriptions cascade;
--   — only on a database where this file created it. On the live database that
--     would delete every subscribed device.

-- push_subscribe() ends in ON CONFLICT (endpoint), and conflict inference
-- REQUIRES a unique index or constraint on that column. Without one the
-- function does not fall back to an insert: it raises "there is no unique or
-- exclusion constraint matching the ON CONFLICT specification", and enabling
-- notifications breaks for every visitor.
--
-- The `unique` in the CREATE TABLE above only applies to a database this file
-- creates. On the live one the table already exists, so the index is asserted
-- here too. The old client relied on a 409 from a duplicate endpoint, which
-- means the constraint almost certainly exists already — but "almost certainly"
-- is not something to break production over, and `if not exists` makes this
-- free when it does.
--
-- Wrapped for the same reason as the outbox index: if two rows somehow share an
-- endpoint, creation fails, and that must not abort the migration.
do $$
begin
  create unique index if not exists push_subscriptions_endpoint_key
    on public.push_subscriptions (endpoint);
exception
  when unique_violation then
    raise notice
      'push_subscriptions_endpoint_key was NOT created: two devices share an endpoint. Find them with: select endpoint, count(*) from public.push_subscriptions group by endpoint having count(*) > 1; delete the older row and re-run, or push_subscribe will fail with "no unique or exclusion constraint matching".';
end
$$;

-- ══════════════════════════════════════════════════════════════════════════
-- 2. push_outbox — the queue the Edge Function drains
-- ══════════════════════════════════════════════════════════════════════════
-- id is a bigint identity, not a uuid: the sender drains oldest-first with
-- `.order("id", { ascending: true }).limit(25)`, which only means "oldest
-- first" if id is monotonic.
--
-- title_*/body_* are filled for feed and custom rows; a program row leaves them
-- null and stores title_en/title_kn/starts_at inside `data` instead, because
-- the sender formats those itself with programPush() from src/utils/push-text.js
-- — one module, so the phone and the in-tab line cannot disagree.
create table if not exists public.push_outbox (
  id         bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  kind       text not null,
  dedupe     text,
  data       jsonb not null default '{}'::jsonb,
  title_en   text,
  title_kn   text,
  body_en    text,
  body_kn    text,
  sent_at    timestamptz,
  error      text,

  constraint push_outbox_kind_ok   check (kind in ('program', 'video', 'blog', 'custom')),
  constraint push_outbox_title_len check (title_en is null or char_length(title_en) <= 200),
  constraint push_outbox_titlekn_len check (title_kn is null or char_length(title_kn) <= 200),
  constraint push_outbox_body_len  check (body_en is null or char_length(body_en) <= 400),
  constraint push_outbox_bodykn_len check (body_kn is null or char_length(body_kn) <= 400),
  constraint push_outbox_error_len check (error is null or char_length(error) <= 200),
  constraint push_outbox_dedupe_len check (dedupe is null or char_length(dedupe) <= 200)
);

-- The sender polls two feeds and queues at most three items per feed per run.
-- Its comment says a repeat "hits the partial unique index; that is the dedupe
-- working, not a failure" — so the index is part of the contract, and it is
-- partial because re-announcing something already SENT is legitimate.
--
-- Wrapped, because on the live database this index is being created over rows
-- that already exist: if two unsent rows happen to share a dedupe value the
-- creation fails, and that must not abort the rest of the migration.
do $$
begin
  create unique index if not exists push_outbox_dedupe_unsent
    on public.push_outbox (dedupe)
    where sent_at is null and dedupe is not null;
exception
  when unique_violation then
    raise notice
      'push_outbox_dedupe_unsent was NOT created: unsent rows already share a dedupe value. Find them with: select dedupe, count(*) from public.push_outbox where sent_at is null and dedupe is not null group by dedupe having count(*) > 1; then mark the older ones sent and re-run this file.';
end
$$;

-- Indexes the sender's two hot queries actually use.
create index if not exists push_outbox_pending_idx
  on public.push_outbox (created_at)
  where sent_at is null;

-- ROLLBACK (section 2): drop table if exists public.push_outbox cascade;
--   — same warning as section 1: on the live database this is the send history.

-- ══════════════════════════════════════════════════════════════════════════
-- 3. push_feed_state — "what have I already noticed?"
-- ══════════════════════════════════════════════════════════════════════════
-- One row per feed. The sender reads last_id, queues everything newer, then
-- writes the newest id back. kind is the primary key because it calls
-- .maybeSingle() on an .eq("kind", …) filter, which assumes at most one row.
create table if not exists public.push_feed_state (
  kind       text primary key,
  last_id    text not null,
  updated_at timestamptz not null default now(),

  constraint push_feed_state_kind_ok check (kind in ('blog', 'video')),
  constraint push_feed_state_last_id_len check (char_length(last_id) between 1 and 200)
);

-- ROLLBACK (section 3): drop table if exists public.push_feed_state cascade;
--   — harmless to lose: the next poll re-baselines and sends nothing.

-- ══════════════════════════════════════════════════════════════════════════
-- 4. Row level security and grants on the three push tables
-- ══════════════════════════════════════════════════════════════════════════
alter table public.push_subscriptions enable row level security;
alter table public.push_outbox        enable row level security;
alter table public.push_feed_state    enable row level security;

-- Supabase's default privileges grant ALL on every new public table to anon and
-- authenticated, so the grants have to be taken back explicitly — enabling RLS
-- alone would still leave the GRANT in place for anyone who later adds a
-- permissive policy.
--
-- anon loses everything on push_subscriptions, including SELECT: these rows are
-- device tokens, and a visitor has no business reading another visitor's.
revoke all on public.push_subscriptions from anon;
revoke all on public.push_outbox from anon;
revoke all on public.push_feed_state from anon;

-- A signed-in person may still READ (an admin, through the policy below) but may
-- not write directly: writes go through the SECURITY DEFINER functions in
-- section 5. That is the whole point of the change — the anon key can no longer
-- UPDATE or DELETE a subscription row, so one visitor cannot silently unregister
-- somebody else's phone.
revoke insert, update, delete, truncate on public.push_subscriptions from authenticated;
revoke insert, update, delete, truncate on public.push_outbox from authenticated;
revoke insert, update, delete, truncate on public.push_feed_state from authenticated;
grant select on public.push_subscriptions to authenticated;
grant select on public.push_outbox to authenticated;
grant select on public.push_feed_state to authenticated;

-- An admin may look at the queue and the device list from the dashboard. There
-- is deliberately NO insert, update or delete policy for anyone: the RPCs run as
-- their definer (the table owner), which is not subject to these policies, and
-- the Edge Function uses service_role, which bypasses RLS entirely.
drop policy if exists push_subscriptions_admin_select on public.push_subscriptions;
create policy push_subscriptions_admin_select on public.push_subscriptions
  for select to authenticated
  using (public.is_admin());

drop policy if exists push_outbox_admin_select on public.push_outbox;
create policy push_outbox_admin_select on public.push_outbox
  for select to authenticated
  using (public.is_admin());

drop policy if exists push_feed_state_admin_select on public.push_feed_state;
create policy push_feed_state_admin_select on public.push_feed_state
  for select to authenticated
  using (public.is_admin());

-- ROLLBACK (section 4): re-grant what Supabase grants by default —
--   grant all on public.push_subscriptions to anon, authenticated, service_role;
--   (and the same for the other two), then drop the three *_admin_select
--   policies. That restores the previous posture, which is the thing being
--   fixed, so it is a rollback and not a remedy.

-- ══════════════════════════════════════════════════════════════════════════
-- 5. The write path: three SECURITY DEFINER functions
-- ══════════════════════════════════════════════════════════════════════════
-- All three pin search_path. A SECURITY DEFINER function that does not is
-- exploitable by anyone who can create an object earlier on the caller's search
-- path, and Postgres's own documentation calls this out; `set search_path`
-- costs nothing.
--
-- Length checks live here rather than only in the table constraints, for the
-- reason given at the top: on the live database the table already exists, so its
-- inline CHECKs were never applied. These run everywhere.
--
-- WHY AN RPC FIXES THE ROUND-34 BUG PROPERLY. src/utils/supabase.js used to
-- avoid an upsert because PostgREST's `Prefer: resolution=merge-duplicates`
-- made it run ON CONFLICT DO UPDATE *as the anon role*, which RLS refused
-- (401/42501) while a plain insert sailed through — so every re-enable died at
-- "storing the device failed", and the workaround was two round trips plus a
-- 409 branch. Inside a definer function the same ON CONFLICT runs as the table
-- owner, RLS does not apply, and the conflict path simply works. One call, no
-- 409 dance.

-- ── push_subscribe ────────────────────────────────────────────────────────
-- Parameter names match what the browser sends, so PostgREST maps the JSON body
-- straight onto them. The body is copied into local variables first and every
-- SQL statement below uses those, so no bare parameter name is ever ambiguous
-- with a column of the same name.
--
-- DROP-then-CREATE rather than CREATE OR REPLACE, for a reason that only shows
-- up on the live database: CREATE OR REPLACE refuses to change a return type or
-- an argument list, and silently keeps the old ARGUMENT NAMES. PostgREST finds
-- the function by matching the JSON keys to those names, so if the hand-applied
-- original called its first argument anything other than `endpoint`, the
-- browser's call would keep failing with "function not found" no matter how
-- often this file ran. Dropping first makes the signature this file declares the
-- signature that exists afterwards.
drop function if exists public.push_subscribe(text, text, text, text);
create function public.push_subscribe(
  endpoint text,
  p256dh   text,
  auth     text,
  lang     text default 'en'
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_endpoint text;
  v_p256dh   text;
  v_auth     text;
  v_lang     text;
begin
  v_endpoint := nullif(btrim(coalesce(endpoint, '')), '');
  v_p256dh   := nullif(btrim(coalesce(p256dh, '')), '');
  v_auth     := nullif(btrim(coalesce(auth, '')), '');
  -- Only the two-letter prefix is ever read by the sender, which asks whether
  -- the value starts with "kn". Anything unrecognised or absent becomes 'en'.
  v_lang := lower(left(btrim(coalesce(lang, '')), 8));
  if v_lang = '' then
    v_lang := 'en';
  end if;

  -- 22023 = invalid_parameter_value, which PostgREST reports as a 400 with the
  -- message in the body. The client already surfaces that text in the panel.
  if v_endpoint is null or char_length(v_endpoint) > 1000 then
    raise exception 'push_subscribe: endpoint must be 1-1000 characters'
      using errcode = '22023';
  end if;
  if v_p256dh is null or char_length(v_p256dh) > 200 then
    raise exception 'push_subscribe: p256dh must be 1-200 characters'
      using errcode = '22023';
  end if;
  if v_auth is null or char_length(v_auth) > 100 then
    raise exception 'push_subscribe: auth must be 1-100 characters'
      using errcode = '22023';
  end if;

  insert into public.push_subscriptions (endpoint, p256dh, auth, lang, updated_at)
  values (v_endpoint, v_p256dh, v_auth, v_lang, now())
  on conflict (endpoint) do update
    set p256dh     = excluded.p256dh,
        auth       = excluded.auth,
        lang       = excluded.lang,
        updated_at = now();
end;
$$;

-- ── push_unsubscribe ──────────────────────────────────────────────────────
-- The panel's "Disable", and the browser's own unsubscribe. Knowing an endpoint
-- is what authorises this, exactly as it was when the anon key could DELETE by
-- endpoint directly — an endpoint URL contains a per-device token and is not
-- guessable or enumerable, and it is never returned to any caller.
drop function if exists public.push_unsubscribe(text);
create function public.push_unsubscribe(endpoint text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_endpoint text;
begin
  v_endpoint := nullif(btrim(coalesce(endpoint, '')), '');
  if v_endpoint is null or char_length(v_endpoint) > 1000 then
    raise exception 'push_unsubscribe: endpoint must be 1-1000 characters'
      using errcode = '22023';
  end if;

  delete from public.push_subscriptions where endpoint = v_endpoint;
end;
$$;

-- ── push_custom ───────────────────────────────────────────────────────────
-- The owner's own megaphone, called from PushAdmin.jsx with body_en and
-- body_kn only. The titles are therefore supplied here, and they must match
-- customPush() in src/utils/push-text.js — a test compares this SQL against
-- that function so the two cannot drift.
--
-- Two independent gates, on purpose: EXECUTE is granted only to authenticated
-- (section below) AND the body re-checks is_admin(). Grant-level revocation is
-- easy to undo by accident; the check inside the definer is not.
drop function if exists public.push_custom(text, text);
create function public.push_custom(body_en text, body_kn text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_en text;
  v_kn text;
begin
  if not public.is_admin() then
    -- 42501 = insufficient_privilege, reported as a 403.
    raise exception 'push_custom: only an allow-listed admin may queue a message'
      using errcode = '42501';
  end if;

  v_en := nullif(btrim(coalesce(body_en, '')), '');
  v_kn := nullif(btrim(coalesce(body_kn, '')), '');

  -- The panel already refuses to send until both languages are written; the
  -- database agrees with it rather than trusting it.
  if v_en is null or v_kn is null then
    raise exception 'push_custom: both body_en and body_kn are required'
      using errcode = '22023';
  end if;
  if char_length(v_en) > 400 or char_length(v_kn) > 400 then
    raise exception 'push_custom: each body must be at most 400 characters'
      using errcode = '22023';
  end if;

  -- dedupe stays null: every Send is a distinct message, and nulls never
  -- collide in a unique index, so two sends in a row both queue. data.url is
  -- "/" because the sender reads row.data.url for any non-program kind.
  insert into public.push_outbox (kind, dedupe, data, title_en, title_kn, body_en, body_kn)
  values (
    'custom',
    null,
    jsonb_build_object('url', '/'),
    'Omkar Samithi',
    'ಓಂಕರ ಸಮಿತಿ',
    v_en,
    v_kn
  );
end;
$$;

-- EXECUTE is granted to PUBLIC by default on a new function, which for
-- push_custom would mean "any anonymous visitor can queue a notification for
-- every subscriber". Taken back and re-granted explicitly.
revoke execute on function public.push_subscribe(text, text, text, text) from public;
revoke execute on function public.push_unsubscribe(text) from public;
revoke execute on function public.push_custom(text, text) from public, anon;

grant execute on function public.push_subscribe(text, text, text, text) to anon, authenticated;
grant execute on function public.push_unsubscribe(text) to anon, authenticated;
grant execute on function public.push_custom(text, text) to authenticated;

-- ROLLBACK (section 5):
--   drop function if exists public.push_subscribe(text, text, text, text);
--   drop function if exists public.push_unsubscribe(text);
--   drop function if exists public.push_custom(text, text);
--   then re-grant insert/update/delete on push_subscriptions to anon and
--   authenticated, and put the two-statement POST-then-PATCH path back in
--   src/utils/supabase.js.

-- ══════════════════════════════════════════════════════════════════════════
-- 6. HARDEN is_admin() — ⚠ READ THE WARNING BEFORE YOU RUN THIS SECTION
-- ══════════════════════════════════════════════════════════════════════════
-- 0001 decides admin purely by matching the token's email against the
-- allowlist. That means ANY authentication method Supabase offers — password,
-- magic link, phone OTP, a second OAuth provider — reaches the dashboard, as
-- long as the resulting token carries an allow-listed address. Two additions:
--
--   · the account's email must be CONFIRMED — read from auth.users.
--   · app_metadata.provider must be 'google'. This is the provider the dashboard
--     actually signs people in with (signInWithGoogle in src/admin/client.js),
--     and app_metadata is set by the server, not by the client, so a caller
--     cannot forge it.
--
-- ── WHY THE CONFIRMATION CHECK READS A TABLE AND NOT THE TOKEN ──────────────
-- The obvious way to write this is `claims ->> 'email_verified'`, and it is a
-- trap: THERE IS NO email_verified CLAIM IN A SUPABASE ACCESS TOKEN. The claims
-- GoTrue puts in one are iss, aud, exp, iat, sub, role, aal, session_id, email,
-- phone and is_anonymous — optionally jti, nbf, app_metadata, user_metadata,
-- amr, client_id and scope. `email_verified` belongs to the OIDC ID token and
-- the UserInfo endpoint, which PostgREST never sees.
--
-- So a check written against it reads NULL on every request. And because a
-- missing claim has to be tolerated — refusing every admin whose token happens
-- to lack it would be a lockout nobody could diagnose — the check has to fail
-- open, which means it passes for everybody and protects nothing while looking
-- exactly like protection. That version of this section was written, and
-- withdrawn before it reached the database.
--
-- The authoritative fact is auth.users.email_confirmed_at, which is what the
-- claim would have been derived from in the first place. Reading it means the
-- function has to see the auth schema, so guard 1 below refuses to install the
-- hardened version if it cannot.
--
-- ⚠ TWO WAYS THIS SECTION CAN LOCK THE COMMITTEE OUT OF ITS OWN DASHBOARD, and
--   both are checked for you rather than left to chance:
--
--   1. If the role that owns this function reads no rows from auth.users, an
--      email_confirmed_at check denies EVERY admin. Guard 1 aborts the
--      migration in that case instead of installing a lockout.
--   2. If an admins row belongs to someone who signs in some other way, they
--      lose the dashboard. Guard 2 names them in the migration's output.
--
--   To check by hand beforehand — note the column is email_confirmed_at, NOT
--   email_verified, which does not exist on auth.users either:
--
--     select a.email,
--            u.email_confirmed_at,
--            u.raw_app_meta_data ->> 'provider' as provider
--       from public.admins a
--       left join auth.users u on lower(u.email) = lower(a.email)
--       order by a.email;
--
-- The result is wrapped in coalesce(..., false): with a missing app_metadata
-- the provider comparison yields NULL rather than false, and an RLS USING
-- clause that evaluates to NULL denies access — which is the right outcome, but
-- a function named is_admin() should still answer false rather than null to
-- anything that asks it directly.

-- ── GUARD 1 — refuse to install a gate that would deny everyone ─────────────
-- This block runs as the role applying the migration, and the function created
-- below is owned by that same role, so what it can see is exactly what
-- is_admin() will be able to see later when it runs as its definer. A
-- permission error aborts the migration on its own; the dangerous case is the
-- silent one, where row level security on auth.users filters the read to zero
-- rows without complaining — hence the explicit count.
do $$
declare
  n integer;
begin
  select count(*) into n from auth.users;
  if n = 0 then
    raise exception
      'is_admin() was NOT hardened: this role reads zero rows from auth.users, so an email_confirmed_at check would deny every admin and lock the dashboard. Grant this role select on auth.users, or leave section 6 unapplied and rely on disabling the Email provider in Supabase Auth instead.'
      using errcode = '42501';
  end if;
end
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    -- on the allowlist …
    exists (
      select 1
        from public.admins a
       where lower(a.email) = lower(coalesce(c.claims ->> 'email', ''))
    )
    -- … with an email this project has actually confirmed …
    and exists (
      select 1
        from auth.users u
       where lower(u.email) = lower(coalesce(c.claims ->> 'email', ''))
         and u.email_confirmed_at is not null
    )
    -- … who signed in with Google.
    and c.claims -> 'app_metadata' ->> 'provider' = 'google',
    false
  )
  from (
    select nullif(current_setting('request.jwt.claims', true), '')::jsonb as claims
  ) c;
$$;

-- The second exists() is an unindexed scan on lower(email), which is fine here
-- and would not be on a large project: auth.users on this site holds the
-- handful of people who have ever signed into the dashboard. If it ever grows,
-- add `create index on auth.users (lower(email))` rather than removing the
-- check.

-- ── GUARD 2 — name anyone on the allowlist who just lost access ─────────────
-- A NOTICE, not an exception. Being refused is the intended outcome for an
-- account that is not a confirmed Google one, and the committee may have
-- deliberately left a stale row in the table; aborting the migration over it
-- would be worse than reporting it. But it must not be discovered later, as a
-- person who cannot open the dashboard and no idea why.
do $$
declare
  r record;
begin
  for r in
    select a.email,
           u.id,
           u.email_confirmed_at,
           u.raw_app_meta_data ->> 'provider' as provider
      from public.admins a
      left join auth.users u on lower(u.email) = lower(a.email)
     order by a.email
  loop
    if r.id is null then
      raise notice 'ADMIN WILL BE REFUSED: % has no auth user — that address has never signed in.', r.email;
    elsif r.email_confirmed_at is null then
      raise notice 'ADMIN WILL BE REFUSED: % has an unconfirmed email.', r.email;
    elsif coalesce(r.provider, '') <> 'google' then
      raise notice 'ADMIN WILL BE REFUSED: % signs in with provider "%". Have them sign in with Google once, or roll section 6 back.', r.email, coalesce(r.provider, 'none');
    end if;
  end loop;
end
$$;

-- ROLLBACK (section 6, on its own — this is the one you are most likely to
-- need, and it is the exact 0001 definition):
--   create or replace function public.is_admin()
--   returns boolean language sql stable security definer
--   set search_path = public as $rb$
--     select exists (
--       select 1 from public.admins a
--        where lower(a.email) = lower(
--                coalesce(
--                  nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'email',
--                  ''
--                )
--              )
--     );
--   $rb$;
-- Then sign out and back in: policies are evaluated per request, but a cached
-- session makes the change hard to see clearly.

-- ── 6b. OPTIONAL, DELIBERATELY NOT APPLIED — a second gate you may want ──────
-- Tightening is_admin() alone does NOT lock a non-Google admin out of the
-- dashboard, and it is worth being exact about what it does instead.
--
-- 0001's admins_select policy is:
--   using (public.is_admin() or lower(email) = public.current_email())
-- and checkAdmin() in src/admin/client.js decides membership by comparing the
-- session email against whatever that read returns. So for a person who IS on
-- the allowlist but signs in with a password or a magic link:
--   · is_admin()                -> false, after the change above
--   · lower(email)=current_email() -> TRUE, their own row
-- The read still returns their row, checkAdmin still answers isAdmin: true, and
-- the dashboard still OPENS. Everything gated on is_admin() is empty or refused
-- — no messages, no events to edit, push_custom raises 42501 — so they get a
-- shell with nothing in it and no explanation, rather than a clean "not an
-- admin".
--
-- Closing that needs the second branch removed. It is left commented out on
-- purpose because it is a scope decision, not a bug fix: it changes what the
-- dashboard does for a whole class of sign-in, and it is the one edit here that
-- could lock the owner out of their own site if any admin row belongs to a
-- non-Google account. Run the check at the top of this section first.
--
-- The self-row branch is redundant for the path this app actually uses: a
-- Google-signed-in allow-listed admin has is_admin() true, which exposes every
-- row including their own, and the first admin is seeded by hand with an INSERT
-- (see 0001_init.sql), not by reading the table.
--
--   drop policy if exists admins_select on public.admins;
--   create policy admins_select on public.admins
--     for select to authenticated
--     using (public.is_admin());
--
-- ROLLBACK for 6b (restores 0001 exactly):
--   drop policy if exists admins_select on public.admins;
--   create policy admins_select on public.admins
--     for select to authenticated
--     using (public.is_admin() or lower(email) = public.current_email());
--
-- If you apply 6b, also update the comment above checkAdmin() in
-- src/admin/client.js, which quotes the old USING clause, and the two comments
-- in tests/round83-admin-gate.test.js (:9 and :118) that explain the read in
-- terms of that clause. Neither is an assertion — the tests still pass — but
-- they would be describing a policy that no longer exists.


-- ══════════════════════════════════════════════════════════════════════════
-- 7. seva_signups — the form was retired in round 66
-- ══════════════════════════════════════════════════════════════════════════
-- Nothing writes here any more: TABLE_FOR in src/utils/supabase.js maps only
-- "contact" to "messages", and submitForm.js says in so many words that the
-- seva form was retired along with everything seva. Leaving a public INSERT
-- policy on a table no form writes is an open write endpoint for anyone with
-- the anon key, which is in every visitor's page source.
--
-- The table, its rows and the admin policies from 0001 (seva_signups_admin_read
-- / _admin_update / _admin_delete) all stay: this is the record of what people
-- once signed up for, and the committee can still read and annotate it.
drop policy if exists seva_signups_public_insert on public.seva_signups;
revoke insert on public.seva_signups from anon;

-- ROLLBACK (section 7): restore 0001's public insert policy —
--   create policy seva_signups_public_insert on public.seva_signups
--     for insert to anon, authenticated with check (true);
--   grant insert on public.seva_signups to anon;
-- Note that this reopens the endpoint; only do it if the Seva form comes back,
-- and bring its length constraints with it.

-- ══════════════════════════════════════════════════════════════════════════
-- 8. messages — length checks on the columns 0001 missed, and a locked-down
--     public insert
-- ══════════════════════════════════════════════════════════════════════════
-- 0001 already constrains name (1-120), email (<=200), subject (<=200),
-- message (1-8000) and the status vocabulary. The two text columns it left
-- unconstrained are lang and source, both of which a visitor's browser supplies
-- and both of which src/utils/supabase.js already truncates (lang to 8, source
-- to 500). The limits below are deliberately looser than the client's, so a
-- legitimate row can never be rejected by the database for a reason the client
-- would have prevented anyway; lang gets 16 rather than 8 because a full BCP-47
-- tag such as "kn-IN-x-icu" is longer than the client's own cut.
--
-- Wrapped for the same reason as the index in section 2: these validate against
-- rows that already exist, and one legacy row must not abort the migration.
do $$
begin
  alter table public.messages drop constraint if exists messages_lang_len;
  alter table public.messages
    add constraint messages_lang_len
    check (lang is null or char_length(lang) <= 16);
exception
  when check_violation then
    raise notice
      'messages_lang_len was NOT added: an existing row is longer than 16 characters. Find them with: select id, char_length(lang) from public.messages where char_length(lang) > 16; then trim and re-run.';
end
$$;

do $$
begin
  alter table public.messages drop constraint if exists messages_source_len;
  alter table public.messages
    add constraint messages_source_len
    check (source is null or char_length(source) <= 500);
exception
  when check_violation then
    raise notice
      'messages_source_len was NOT added: an existing row is longer than 500 characters. Find them with: select id, char_length(source) from public.messages where char_length(source) > 500; then trim and re-run.';
end
$$;

-- A visitor's submission may only arrive unread and unreplied. Without this, a
-- caller who adds "status": "read" to the JSON body — trivial, since the anon
-- key and the column names are both in the page source — files a message that
-- never appears in the committee's "new" view. It is a way to make a complaint
-- disappear without anyone deleting it.
--
-- WITH CHECK is evaluated against the row as it will be stored, so an insert
-- that omits these columns passes on their defaults (status 'new', both
-- timestamps null) and an insert that sets them fails with a 403. The client
-- never sends them.
--
-- A policy is used rather than a BEFORE INSERT trigger on purpose, and not both:
-- two mechanisms for one rule is how they come to disagree. Rejecting loudly is
-- also more honest than silently rewriting a visitor's payload, and a policy is
-- visible in pg_policies where anyone auditing the database will look.
drop policy if exists messages_public_insert on public.messages;
create policy messages_public_insert on public.messages
  for insert to anon, authenticated
  with check (status = 'new' and read_at is null and replied_at is null);

-- Permissive policies are OR-ed, so an admin keeps the ability to seed a row in
-- any state (a restored backup, a message logged from email) while a visitor
-- cannot. Without this second policy, tightening the first would quietly remove
-- a capability the dashboard's owner role has today.
drop policy if exists messages_admin_insert on public.messages;
create policy messages_admin_insert on public.messages
  for insert to authenticated
  with check (public.is_admin());

-- ROLLBACK (section 8):
--   alter table public.messages drop constraint if exists messages_lang_len;
--   alter table public.messages drop constraint if exists messages_source_len;
--   drop policy if exists messages_admin_insert on public.messages;
--   drop policy if exists messages_public_insert on public.messages;
--   create policy messages_public_insert on public.messages
--     for insert to anon, authenticated with check (true);

-- ══════════════════════════════════════════════════════════════════════════
-- 9. The program-date trigger
-- ══════════════════════════════════════════════════════════════════════════
-- "Save a program date and everyone knows" is the promise the dashboard makes,
-- and this is the mechanism: no extra click, no second write from the client.
--
-- It queues a row and lets the sender do the wording, storing title_en,
-- title_kn and starts_at inside data — exactly the three fields programPush()
-- reads. A row with no date still announces itself, because programPush() turns
-- a missing date into "date to be announced", and removing a date is news too.
create or replace function public.queue_program_push()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_fingerprint text;
begin
  -- A draft is not news.
  if new.published is distinct from true then
    return new;
  end if;
  -- Nor is a row with nothing to call it.
  if coalesce(btrim(new.title_en), '') = '' then
    return new;
  end if;

  -- On UPDATE, only a date that actually changed (set, moved or removed) or a
  -- first publication is news. Editing a description or reordering the list
  -- must not ring anybody's phone — the dashboard saves the whole row on every
  -- edit, so without this guard every save would announce itself.
  if tg_op = 'UPDATE'
     and new.starts_at is not distinct from old.starts_at
     and not (old.published is distinct from true and new.published is true) then
    return new;
  end if;

  -- One announcement per event per date, while it is still unsent.
  v_fingerprint := 'program:' || new.id || ':'
    || coalesce(to_char(new.starts_at at time zone 'utc', 'YYYY-MM-DD'), 'tba');

  -- An explicit existence check rather than ON CONFLICT (dedupe) WHERE …:
  -- conflict inference needs the partial unique index from section 2, and that
  -- index is allowed to fail on legacy data. Without it, ON CONFLICT would
  -- raise "there is no unique or exclusion constraint matching" and BREAK
  -- SAVING EVENTS IN THE DASHBOARD — a much worse failure than one duplicate
  -- notification. This form is correct whether or not the index exists, and the
  -- index still guards the feed path in the Edge Function.
  if not exists (
    select 1
      from public.push_outbox o
     where o.dedupe = v_fingerprint
       and o.sent_at is null
  ) then
    insert into public.push_outbox (kind, dedupe, data)
    values (
      'program',
      v_fingerprint,
      jsonb_build_object(
        'title_en', new.title_en,
        'title_kn', new.title_kn,
        'starts_at', new.starts_at
      )
    );
  end if;

  return new;
end;
$$;

drop trigger if exists events_queue_program_push on public.events;
create trigger events_queue_program_push
  after insert or update on public.events
  for each row execute function public.queue_program_push();

-- The one thing this file cannot know from the repository alone: what the
-- hand-applied production database already has. If a program-date trigger is
-- already sitting on public.events under a DIFFERENT name, this new one fires
-- beside it and every date change queues TWICE — two notifications per program,
-- with no error anywhere.
--
-- So look for it and say so, by matching the function BODY rather than a name
-- (a name cannot be guessed). Deliberately a NOTICE and not a DROP: the other
-- trigger might be load-bearing for something else, and only the owner can tell.
-- 0001's events_touch_updated_at is not flagged — touch_updated_at() never
-- mentions push_outbox.
do $$
declare
  r record;
begin
  for r in
    select t.tgname, p.proname
      from pg_trigger t
      join pg_proc p on p.oid = t.tgfoid
     where t.tgrelid = 'public.events'::regclass
       and not t.tgisinternal
       and t.tgname <> 'events_queue_program_push'
       and p.prosrc like '%push_outbox%'
  loop
    raise notice
      'DUPLICATE PROGRAM TRIGGER: % on public.events (function %) also queues to push_outbox. Two triggers means two notifications per program date. See it with: select pg_get_triggerdef(oid) from pg_trigger where tgname = %; then drop the one you do not want.',
      r.tgname, r.proname, r.tgname;
  end loop;
end
$$;

-- ROLLBACK (section 9):
--   drop trigger if exists events_queue_program_push on public.events;
--   drop function if exists public.queue_program_push();
-- Events then save without announcing anything; the dashboard keeps working.

-- ══════════════════════════════════════════════════════════════════════════
-- 10. After applying — verify with these, in the SQL editor
-- ══════════════════════════════════════════════════════════════════════════
--   -- the three tables exist and are protected
--   select c.relname, c.relrowsecurity
--     from pg_class c join pg_namespace n on n.oid = c.relnamespace
--    where n.nspname = 'public'
--      and c.relname in ('push_subscriptions','push_outbox','push_feed_state');
--   -- relrowsecurity must be true for all three.
--
--   -- anon can no longer write a subscription row
--   select grantee, privilege_type
--     from information_schema.role_table_grants
--    where table_name = 'push_subscriptions'
--    order by grantee, privilege_type;
--   -- anon must not appear at all.
--
--   -- the RPCs exist with the right signatures and definer
--   select p.proname, pg_get_function_identity_arguments(p.oid) as args,
--          p.prosecdef as security_definer
--     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
--    where n.nspname = 'public'
--      and p.proname in ('push_subscribe','push_unsubscribe','push_custom');
--   -- prosecdef must be true for all three.
--
--   -- the trigger is on events
--   select tgname from pg_trigger
--    where tgrelid = 'public.events'::regclass and not tgisinternal;
--
--   -- a visitor's message cannot arrive pre-read (run as anon, expect a 403 /
--   -- permission denied from the policy):
--   --   insert into public.messages (name, message, status)
--   --   values ('t', 't', 'read');
--
--   -- seva_signups no longer accepts a public row:
--   select polname, polcmd, polroles::regrole[]
--     from pg_policy where polrelid = 'public.seva_signups'::regclass;
--   -- no INSERT policy for anon should remain.
