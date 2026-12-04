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
  -- bigint identity, matching the production table. An earlier draft of this
  -- file invented `uuid primary key default gen_random_uuid()`; nothing reads
  -- this column, so it would have worked, but a migration whose job is to let a
  -- fresh database REPRODUCE production has no business differing from it in a
  -- column type. The values in the live table (45, 46, 47, 48, 50, 51 …) also
  -- show it is a sequence with gaps, i.e. rows the sender pruned after a
  -- 404/410 — which a uuid would hide.
  id         bigint generated always as identity primary key,
  endpoint   text not null unique,
  p256dh     text not null,
  auth       text not null,
  -- The device's language at enable time, so a Kannada phone reads Kannada.
  lang       text not null default 'en',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()

  -- No length CHECK constraints here, deliberately. Production has none: its
  -- pg_constraint dump returns exactly two rows for this table, the primary key
  -- and push_subscriptions_endpoint_key. A migration whose stated job is to
  -- REPRODUCE production has no business inventing rules production does not
  -- have — and because `create table if not exists` is a no-op on a table that
  -- already exists, invented rules would only ever exist on a fresh database,
  -- making it stricter than the thing it claims to reproduce. That is worse than
  -- cosmetic: it makes this file read as a description of production that is
  -- false, which is how the email_verified check came to look like protection
  -- and protect nothing.
  --
  -- The limits are enforced where untrusted input actually arrives instead —
  -- inside push_subscribe() in section 5, which raises 22023 with a message the
  -- notification panel displays to the person who caused it. Section 3b below
  -- has them as table constraints too, commented out, for whoever wants the
  -- second lock and accepts that production will then differ from a fresh build
  -- until it is run there as well.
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
  -- NOT NULL, exactly as production has it. This file originally said plain
  -- `dedupe text`, which is the one divergence that mattered most: a NOT NULL
  -- dedupe is what made push_custom fail in production with "null value in
  -- column dedupe", and a migration whose whole job is reproducing the schema
  -- reproduced it as nullable — so a fresh database could never have shown the
  -- bug, and the file read as if the column were optional.
  dedupe     text not null,
  data       jsonb not null default '{}'::jsonb,
  -- NOT NULL with the site name as the default, exactly as production has it.
  -- That default is load-bearing: push_queue_program() inserts only
  -- (kind, dedupe, data) and relies on it, so on a fresh database built from
  -- this file a nullable title_en would leave program rows with nothing in it.
  title_en   text not null default 'Omkar Samithi',
  title_kn   text not null default 'ಓಂಕರ ಸಮಿತಿ',
  body_en    text,
  body_kn    text,
  sent_at    timestamptz,
  error      text,

  -- Production's name and production's array order, both taken from its own
  -- pg_get_constraintdef: push_outbox_kind_check, ('program','blog','video',
  -- 'custom'). This file had push_outbox_kind_ok in a different order — the
  -- same semantics under a different name, which is how a fresh database and
  -- production end up with constraints that no shared script can address.
  -- This is the ONLY check constraint production has on this table, so it is
  -- the only one here. The length limits live in section 3b, commented out.
  constraint push_outbox_kind_check check (kind in ('program', 'blog', 'video', 'custom'))
);

-- The sender polls two feeds and queues at most three items per feed per run.
-- Its comment says a repeat "hits the partial unique index; that is the dedupe
-- working, not a failure" — so the index is part of the contract, and it is
-- partial because re-announcing something already SENT is legitimate.
--
-- THE INDEX IS ON (kind, dedupe), NOT ON dedupe ALONE, because that is what the
-- production table has always had and what push_queue_program()'s
-- `on conflict (kind, dedupe) where sent_at is null` targets. An earlier
-- version of this file invented a stricter one on dedupe by itself, which would
-- reject a legitimate row whose dedupe happened to collide across two kinds —
-- a divergence from production that nothing asked for.
--
-- Wrapped, because on the live database this index is being created over rows
-- that already exist: if two unsent rows happen to share a (kind, dedupe) the
-- creation fails, and that must not abort the rest of the migration.
do $$
begin
  create unique index if not exists push_outbox_pending_dedupe
    on public.push_outbox (kind, dedupe)
    where sent_at is null;
exception
  when unique_violation then
    raise notice
      'push_outbox_pending_dedupe was NOT created: unsent rows already share a (kind, dedupe) pair. Find them with: select kind, dedupe, count(*) from public.push_outbox where sent_at is null group by kind, dedupe having count(*) > 1; then mark the older ones sent and re-run this file.';
end
$$;

-- And undo the stricter index an earlier version of this file may have created.
-- It is redundant with the one above, and being unique on dedupe ALONE it can
-- refuse a row the original design accepts. `if not exists` made it on the live
-- database, so it has to be removed by name.
drop index if exists public.push_outbox_dedupe_unsent;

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
  updated_at timestamptz not null default now()

  -- Production's dump returns one constraint for this table, the primary key,
  -- so that is the one constraint here. See the note in section 1.
);

-- ROLLBACK (section 3): drop table if exists public.push_feed_state cascade;
--   — harmless to lose: the next poll re-baselines and sends nothing.

-- ══════════════════════════════════════════════════════════════════════════
-- 3b. OPTIONAL — length limits as table constraints. COMMENTED OUT ON PURPOSE.
-- ══════════════════════════════════════════════════════════════════════════
-- Owner's decision, 2026-12-04: sections 1-3 reproduce production exactly, and
-- production has five constraints across these three tables, not seventeen. So
-- the twelve limits this file originally invented live here instead, off by
-- default, and turning them on is a deliberate act rather than a side effect of
-- running the migration.
--
-- WHAT THEY WOULD ADD. A second lock behind the first. push_subscribe() and
-- push_custom() already refuse over-long input and say why, in words the
-- notification panel displays; these constraints would also refuse it at the
-- table, which matters only for a writer that bypasses the functions — the Edge
-- Function, holding service_role, is exactly such a writer and builds its own
-- values.
--
-- WHY IT IS SAFE TO RUN ON THE LIVE DATABASE. `add constraint` validates the
-- rows already there, so a limit an existing row breaks would abort the whole
-- migration. Each one is therefore attempted separately and a violation is
-- reported and skipped rather than fatal — the same shape sections 2 and 8 use.
-- `duplicate_object` is caught because this block has no `if not exists` and is
-- meant to be re-runnable.
--
-- TO TURN IT ON: delete the leading "-- " from every line between the two
-- markers below, then run this section on its own in the SQL editor. Note that
-- doing so makes production stricter than a fresh database built from this file
-- unless you also uncomment it there — which is the divergence this section
-- exists to avoid, so decide once and write it down.
--
-- The format() call interpolates r.expr unescaped. That is safe only because
-- every value comes from the literal list below and none from a caller; do not
-- turn this into a function that takes the expression as an argument.
--
-- ─── uncomment from here ───────────────────────────────────────────────────
-- do $optional_limits$
-- declare
--   r record;
-- begin
--   for r in
--     select * from (values
--       ('push_subscriptions', 'push_sub_endpoint_len',
--        'char_length(endpoint) between 1 and 1000'),
--       ('push_subscriptions', 'push_sub_p256dh_len',
--        'char_length(p256dh) between 1 and 200'),
--       ('push_subscriptions', 'push_sub_auth_len',
--        'char_length(auth) between 1 and 100'),
--       ('push_subscriptions', 'push_sub_lang_len',
--        'char_length(lang) between 1 and 8'),
--       -- title_en, title_kn and dedupe are NOT NULL, so there is no
--       -- "is null or" escape on them: a branch that cannot be taken reads as
--       -- tolerating a value it will never see.
--       ('push_outbox', 'push_outbox_title_len',
--        'char_length(title_en) <= 200'),
--       ('push_outbox', 'push_outbox_titlekn_len',
--        'char_length(title_kn) <= 200'),
--       ('push_outbox', 'push_outbox_dedupe_len',
--        'char_length(dedupe) <= 200'),
--       -- These three genuinely are nullable.
--       ('push_outbox', 'push_outbox_body_len',
--        'body_en is null or char_length(body_en) <= 400'),
--       ('push_outbox', 'push_outbox_bodykn_len',
--        'body_kn is null or char_length(body_kn) <= 400'),
--       ('push_outbox', 'push_outbox_error_len',
--        'error is null or char_length(error) <= 200'),
--       ('push_feed_state', 'push_feed_state_kind_ok',
--        'kind in (''blog'', ''video'')'),
--       ('push_feed_state', 'push_feed_state_last_id_len',
--        'char_length(last_id) between 1 and 200')
--     ) as v(tbl, cname, expr)
--   loop
--     begin
--       execute format('alter table public.%I add constraint %I check (%s)',
--                      r.tbl, r.cname, r.expr);
--       raise notice 'added %.%', r.tbl, r.cname;
--     exception
--       when duplicate_object then
--         raise notice '%.% already exists, left alone', r.tbl, r.cname;
--       when check_violation then
--         raise notice 'SKIPPED %.%: a row already violates it. Find the rows before retrying.',
--           r.tbl, r.cname;
--     end;
--   end loop;
-- end
-- $optional_limits$;
-- ─── uncomment to here ─────────────────────────────────────────────────────
--
-- ROLLBACK (section 3b): twelve statements, each independently safe —
--   alter table public.push_subscriptions drop constraint if exists push_sub_endpoint_len;
--   alter table public.push_subscriptions drop constraint if exists push_sub_p256dh_len;
--   alter table public.push_subscriptions drop constraint if exists push_sub_auth_len;
--   alter table public.push_subscriptions drop constraint if exists push_sub_lang_len;
--   alter table public.push_outbox drop constraint if exists push_outbox_title_len;
--   alter table public.push_outbox drop constraint if exists push_outbox_titlekn_len;
--   alter table public.push_outbox drop constraint if exists push_outbox_dedupe_len;
--   alter table public.push_outbox drop constraint if exists push_outbox_body_len;
--   alter table public.push_outbox drop constraint if exists push_outbox_bodykn_len;
--   alter table public.push_outbox drop constraint if exists push_outbox_error_len;
--   alter table public.push_feed_state drop constraint if exists push_feed_state_kind_ok;
--   alter table public.push_feed_state drop constraint if exists push_feed_state_last_id_len;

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

-- The live database also had three policies nobody wrote in a migration —
-- "push insert", "push update" and "push delete", names with spaces in them, so
-- made by hand in the dashboard — all for anon, all with using(true) and
-- check(true): any row, any values. Its pg_policy dump proved it.
--
-- They were inert for one reason only: Postgres checks the table GRANT before it
-- consults row level security, and the revoke above had already taken anon's
-- grants away. So the revoke was doing all the work and the policies none. But
-- that is a loaded gun pointing at every device token in the table — the moment
-- anything re-grants to anon, a visitor holding the public anon key can rewrite
-- or delete anybody's subscription. Charter item 2 is about removing direct anon
-- write access to this table, and a permissive write policy is the RLS half of
-- that same access, so both halves go.
--
-- Dropping them cannot break the write path: push_subscribe() is SECURITY
-- DEFINER and relforcerowsecurity is false, so its owner bypasses RLS entirely
-- and never consulted these policies. Neither does service_role.
drop policy if exists "push insert" on public.push_subscriptions;
drop policy if exists "push update" on public.push_subscriptions;
drop policy if exists "push delete" on public.push_subscriptions;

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
--   policies and recreate the three permissive anon ones this section removed:
--     create policy "push insert" on public.push_subscriptions
--       for insert to anon with check (true);
--     create policy "push update" on public.push_subscriptions
--       for update to anon using (true) with check (true);
--     create policy "push delete" on public.push_subscriptions
--       for delete to anon using (true);
--   That restores the previous posture, which is the thing being fixed, so it is
--   a rollback and not a remedy. Do not do it without also re-granting to anon,
--   and do not do either on a database that holds real device tokens.

-- ══════════════════════════════════════════════════════════════════════════
-- 5. The write path: three SECURITY DEFINER functions
-- ══════════════════════════════════════════════════════════════════════════
-- All three begin with `#variable_conflict use_column`, and all three keep
-- every value in a v_ local and every WHERE reference alias-qualified. That is
-- belt and braces against one specific failure, which did reach production:
-- a name that Postgres can read as either a column or a parameter is rejected
-- with `column reference "endpoint" is ambiguous` (SQLSTATE 42702). The
-- directive resolves any such name in favour of the column, so an identifier
-- list — an INSERT's column names, an UPDATE's SET targets — cannot trip it.
-- Where no column is in scope at all, such as the assignments that read the
-- parameters, there is no ambiguity and the parameter is used as written. It
-- must be the FIRST line of the body, before any comment or statement.
--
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
-- 409 branch. Inside a definer function the same two statements run as the
-- table owner, where RLS does not apply, so the update anon was refused
-- succeeds. One call from the browser, atomic, no 409 dance.
--
-- It keeps the insert-then-update shape rather than using ON CONFLICT, and it
-- has to: see the note on #variable_conflict above. The conflict target cannot
-- be qualified, so `on conflict (endpoint)` collides with the parameter of the
-- same name and Postgres refuses the function with SQLSTATE 42702.

-- ── push_subscribe ────────────────────────────────────────────────────────
-- Parameter names match what the browser sends, so PostgREST maps the JSON body
-- straight onto them. The body is copied into v_ locals first, and every SQL
-- statement below uses those locals or an alias-qualified column — which is the
-- discipline that keeps a parameter name from being read as a column. It is
-- worth saying plainly that an earlier version of this comment claimed the
-- locals alone were enough; they were not, because an ON CONFLICT target has to
-- name the column bare, and that shipped a 42702 to production.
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
  #variable_conflict use_column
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

  -- INSERT first, UPDATE on a unique violation.
  --
  -- Deliberately NOT `on conflict (endpoint) do update`, which is what this
  -- function originally had and which fails in production with
  --   ERROR: column reference "endpoint" is ambiguous   (SQLSTATE 42702)
  -- Inside plpgsql the conflict target is parsed as an expression, and
  -- `endpoint` is also this function's PARAMETER name, so Postgres cannot tell
  -- whether it means the column or the variable and refuses to guess. Copying
  -- the inputs into v_ locals first — which the comment at the head of this
  -- function boasts about — does not help, because the conflict target has to
  -- name the column itself and there is no way to qualify it.
  --
  -- So nothing below appears in an expression position under a bare parameter
  -- name: every value is a v_ local, and every column reference in a WHERE
  -- clause is qualified with a table alias. An INSERT's column list is an
  -- identifier list rather than an expression, which is why those names are
  -- safe there.
  --
  -- This is the round-34 shape — insert, then update on conflict — but it works
  -- here and did not work there for one reason: round 34 ran the update as the
  -- anon role through PostgREST, where row-level security refused it, and this
  -- runs inside a SECURITY DEFINER function as the table owner, where RLS does
  -- not apply. Still one HTTP request from the browser, still atomic, still no
  -- window in which a device is half-stored.
  begin
    insert into public.push_subscriptions (endpoint, p256dh, auth, lang, updated_at)
    values (v_endpoint, v_p256dh, v_auth, v_lang, now());
  exception
    when unique_violation then
      -- This device re-enabled: same endpoint, fresh keys.
      update public.push_subscriptions as s
         set p256dh     = v_p256dh,
             auth       = v_auth,
             lang       = v_lang,
             updated_at = now()
       where s.endpoint = v_endpoint;
  end;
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
  #variable_conflict use_column
declare
  v_endpoint text;
begin
  v_endpoint := nullif(btrim(coalesce(endpoint, '')), '');
  if v_endpoint is null or char_length(v_endpoint) > 1000 then
    raise exception 'push_unsubscribe: endpoint must be 1-1000 characters'
      using errcode = '22023';
  end if;

  -- Aliased and qualified for the same reason push_subscribe() is: a bare
  -- `endpoint` in a WHERE clause is ambiguous against this function's parameter
  -- of the same name, and this line had exactly that bug — it simply had not
  -- been reached yet, because nobody had pressed "Disable" since the function
  -- was created.
  delete from public.push_subscriptions as s
   where s.endpoint = v_endpoint;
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
  #variable_conflict use_column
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

  -- dedupe is NOT NULL in the production table. This file's
  -- `create table if not exists` is a no-op there, so the ORIGINAL column
  -- definition stands — and it was reverse-engineered here from the Edge
  -- Function, which only ever writes a value, never null. Inserting null
  -- therefore violates a constraint this migration never saw.
  --
  -- The format matches what production already stores, because the outbox is a
  -- log a human reads: existing custom rows are `custom:1792517868973` and so
  -- on, i.e. 'custom:' plus epoch milliseconds. clock_timestamp() rather than
  -- now() so that two calls inside one transaction do not share a value.
  --
  -- Every Send is a distinct message that must never be swallowed as a
  -- duplicate of the one before it, so the value differs per row. Two Sends in
  -- the same millisecond would collide — which needs a human to press the
  -- button twice inside one thousandth of a second, and if it ever happened the
  -- unique index would refuse the second with a clear error rather than lose it
  -- quietly.
  -- data.url is "/" because the sender reads row.data.url for any non-program
  -- kind. title_en and title_kn are column defaults in production and are
  -- stated here anyway, so this function does not depend on a default it cannot
  -- see and so the values visibly agree with customPush() in push-text.js.
  insert into public.push_outbox (kind, dedupe, data, title_en, title_kn, body_en, body_kn)
  values (
    'custom',
    'custom:' || (extract(epoch from clock_timestamp()) * 1000)::bigint::text,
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

-- TRUNCATE as well, and this one is not covered by the policy above. Row level
-- security governs ROWS; TRUNCATE is a whole-table operation and RLS does not
-- restrict it at all. What has been stopping it is that PostgREST exposes no
-- truncate endpoint, so a browser cannot reach it — protection by nobody
-- happening to call, not by the database refusing. anon still held the grant
-- after 0001, which the owner's role_table_grants dump confirmed, so any SQL
-- that ever runs as anon could empty the record of every seva signup.
-- Owner's decision, 2026-12-04: revoke it. Nothing in the app uses it.
--
-- SELECT, UPDATE and DELETE are left granted to anon on purpose here: unlike
-- TRUNCATE those ARE policy-gated, seva_signups has no anon policy at all, so
-- they already permit nothing and return nothing. Revoking them too would be
-- harmless but is a wider change than the one that was approved.
revoke truncate on public.seva_signups from anon;

-- ROLLBACK (section 7): restore 0001's public insert policy —
--   grant truncate on public.seva_signups to anon;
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

-- The same TRUNCATE gap as section 7, and the same reason: row level security
-- does not restrict it, and the only thing between the public anon key and an
-- emptied messages table is that PostgREST exposes no truncate endpoint. The
-- owner's role_table_grants dump showed anon holding it. Owner's decision,
-- 2026-12-04: revoke it. anon keeps SELECT, UPDATE and DELETE, which the absence
-- of any anon policy on this table already renders inert.
revoke truncate on public.messages from anon;

-- ROLLBACK (section 8):
--   grant truncate on public.messages to anon;
--   alter table public.messages drop constraint if exists messages_lang_len;
--   alter table public.messages drop constraint if exists messages_source_len;
--   drop policy if exists messages_admin_insert on public.messages;
--   drop policy if exists messages_public_insert on public.messages;
--   create policy messages_public_insert on public.messages
--     for insert to anon, authenticated with check (true);

-- ══════════════════════════════════════════════════════════════════════════
-- 9. The program-date trigger — production's own, now committed
--
-- "Save a program date and everyone knows" is the promise the dashboard makes,
-- and this is the mechanism. It has been running in production all along; what
-- it never had was a place in the repository.
--
-- THIS IS NOT A REVERSE-ENGINEERED REPLACEMENT. An earlier draft of this file
-- invented its own trigger, queue_program_push(), by reading the Edge Function
-- and push-text.js. Against the real one it was wrong three ways, and every one
-- of them would have been visible to subscribers:
--
--   · it stored raw starts_at instead of starts_at::date::text, so a
--     timestamptz would reach programPush() carrying an offset and could render
--     a day out in a local timezone;
--   · it guarded on an UNSENT row, so once a program had been announced, any
--     later edit announced it again — the real guard is `sent_at is not null`,
--     one announcement per (event, date) ever;
--   · it skipped an unsent duplicate rather than refreshing it, so an edit made
--     before the sender woke up left the OLD wording queued.
--
-- The real trigger also filters more cheaply than anything inferred from its
-- consumers: `UPDATE OF starts_at` and `WHEN (new.published IS TRUE)` live in
-- the trigger definition, where Postgres applies them before the function is
-- called at all, rather than as guards inside the body.
--
-- The body below is production's, character for character, taken with
-- pg_get_functiondef(). The header and the CREATE TRIGGER use this file's
-- formatting — qualified names, `set search_path = public` — which is
-- semantically identical to the `SET search_path TO 'public'` and unqualified
-- EXECUTE FUNCTION that pg_get_triggerdef() reported.
create or replace function public.push_queue_program()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Already announced this exact program and date? Then a later edit is not
  -- news, and queueing again would notify every device twice.
  if exists (
    select 1 from push_outbox o
    where o.kind = 'program'
      and o.dedupe = new.id::text || ':' || coalesce(new.starts_at::date::text, 'tba')
      and o.sent_at is not null
  ) then
    return new;
  end if;

  -- Otherwise queue it — or refresh the row still waiting, so a date edited
  -- before the sender woke up announces the NEW date rather than the queued
  -- one. A missing date still announces itself, because programPush() turns
  -- null into "date to be announced": removing a date is news too.
  insert into push_outbox (kind, dedupe, data)
  values ('program',
          new.id::text || ':' || coalesce(new.starts_at::date::text, 'tba'),
          jsonb_build_object('title_en', new.title_en,
                             'title_kn', new.title_kn,
                             'starts_at', new.starts_at::date::text))
  on conflict (kind, dedupe) where sent_at is null
  do update set data = excluded.data, created_at = now();

  return new;
end;
$$;

-- Clean up after the earlier draft of this file, which attached its own trigger
-- beside production's — and on the live database DID, so that every program
-- date queued twice and every device was notified twice, with no error
-- anywhere. The draft relied on a NOTICE to catch that, which is not a
-- safeguard: nobody reads migration output to the end.
--
-- Trigger before function, or the dependency makes the DROP fail.
drop trigger if exists events_queue_program_push on public.events;
drop function if exists public.queue_program_push();

drop trigger if exists push_queue_program on public.events;
create trigger push_queue_program
  after insert or update of starts_at on public.events
  for each row
  when (new.published is true)
  execute function public.push_queue_program();

-- And say so if some third trigger turns up. Detected by elimination, so
-- anything on public.events that is neither of the two this file expects is
-- reported — over-matching on purpose, because standing down is cheap and a
-- duplicate is silent.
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
       and t.tgname not in ('push_queue_program', 'events_touch_updated_at')
  loop
    raise notice
      'UNEXPECTED TRIGGER ON public.events: % (function %). This file expects only push_queue_program and events_touch_updated_at. If it also queues to push_outbox, every program date will notify every device twice. Inspect it with: select pg_get_functiondef(oid) from pg_proc where proname = %;',
      r.tgname, r.proname, r.proname;
  end loop;
end
$$;

-- ROLLBACK (section 9):
--   drop trigger if exists push_queue_program on public.events;
--   drop function if exists public.push_queue_program();
--   Events then save without announcing anything; the dashboard keeps working.
--   ⚠ On the production database this trigger existed BEFORE this file ran, so
--     rolling it back there removes a feature that was already live. Only do it
--     on a database where this file created it.
--   The earlier draft's objects, if they are somehow still present:
--   drop trigger if exists events_queue_program_push on public.events;
--   drop function if exists public.queue_program_push();


-- ══════════════════════════════════════════════════════════════════════════
-- 9b. The schedule that actually drains the queue — detect a broken one
-- ══════════════════════════════════════════════════════════════════════════
-- Everything above can be perfect and push still never arrives, because nothing
-- in this file sends anything: supabase/functions/push-send/index.ts does, and
-- something has to call it. On this project that caller is a pg_cron job, and
-- the job's own history is the reason this section exists.
--
-- WHAT HAPPENED. From 2026-10-11 the job ran every ten minutes and every run
-- was refused with 401. Somebody read that as "the mechanism is broken" and
-- replaced the job with a shell command —
--     curl -s -X POST https://…/functions/v1/push-send -H "x-cron-token: …"
-- — and pg_cron executes its command as a SQL STATEMENT, not through a shell,
-- so it failed at parse time in two milliseconds and never made a network call
-- at all. Two unrelated bugs, the second hiding the first. Push was dead for
-- two months and cron.job_run_details said "failed" in a table nobody reads.
--
-- The 401 was the real defect and it was a secret, not a mechanism: the
-- response body was {"error":"unauthorized"}, which is push-send's OWN refusal
-- (index.ts:202), not Supabase's platform JWT rejection. So the request reached
-- the function and `x-cron-token` did not equal the CRON_TOKEN secret. Proven
-- the day it was fixed: the same call with a matching token returned 200 and
-- {"mode":"full","subscriptions":7}.
--
-- So this section does not create the job — it cannot, because the token is a
-- secret and must never be committed. It makes a broken one impossible to miss,
-- which is the thing that was missing.
--
-- ⚠ VERIFYING A PUSH CRON. cron.job_run_details reports "succeeded" the instant
--   net.http_post accepts the request into its queue, which happens BEFORE the
--   function answers. A job can therefore look permanently healthy while every
--   single call is refused — that is exactly how the 401s went unnoticed. The
--   only honest check is the response table:
--     select id, status_code, left(content, 300), created
--       from net._http_response where id > <last seen> order by id desc;
do $$
declare
  j        record;
  found    integer := 0;
begin
  -- pg_cron is an extension, not a given. A fresh database built from 0001-0004
  -- will not have it, and this section must not abort the migration over an
  -- extension the file never claimed to install.
  if not exists (
    select 1 from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'cron' and c.relname = 'job'
  ) then
    raise notice 'pg_cron is not installed here, so nothing will ever drain push_outbox automatically. Create the schedule by hand — see config/README.md, "The push cron". Queued rows would otherwise wait for someone to press Send in the dashboard, which is how this project ran for two months without noticing.';
    return;
  end if;

  for j in
    select jobid, jobname, active, command
      from cron.job
     where command ilike '%push-send%'
  loop
    found := found + 1;

    if j.command ilike '%net.http_post%' then
      -- The shape that works. Say so, because "nothing complained" is not the
      -- same as "this is right", and the token match still has to be verified
      -- against net._http_response rather than assumed from here.
      raise notice 'cron job % (%) calls push-send through net.http_post — correct shape. active=% This does NOT prove the token matches: confirm with select id, status_code, left(content,200) from net._http_response order by id desc limit 3; and look for 200 with "mode":"full".',
        j.jobid, j.jobname, j.active;

    else
      -- Anything that mentions push-send but is not a net.http_post call cannot
      -- work: pg_cron parses its command as SQL. This aborts the migration on
      -- purpose. It is not scope creep — this file is the migration that makes
      -- push work, and applying it over a schedule that has never run would
      -- leave "push is now reproducible" true on paper and false in fact, which
      -- is the exact failure this whole file exists to stop.
      raise exception
        'cron job % (%) targets push-send but its command is not a net.http_post call, so it has never executed. pg_cron runs its command as a SQL statement, not through a shell. Replace it — see config/README.md, "The push cron". Command begins: %',
        j.jobid, j.jobname, left(j.command, 80)
        using errcode = '22023';
    end if;
  end loop;

  if found = 0 then
    raise notice 'No cron job calls push-send, so nothing drains push_outbox on a schedule. Create it by hand — see config/README.md, "The push cron". It cannot live in this file: the job needs the CRON_TOKEN secret and a secret is never committed.';
  end if;
end
$$;

-- ROLLBACK (section 9b): nothing to roll back — this section only reads
--   cron.job and either reports or refuses. It creates no object.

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
--
--   -- anon cannot empty either table (TRUNCATE is not restricted by RLS):
--   select table_name, privilege_type
--     from information_schema.role_table_grants
--    where table_schema = 'public' and grantee = 'anon'
--      and privilege_type = 'TRUNCATE';
--   -- must return no rows at all.
--
--   -- the three hand-made anon write policies on push_subscriptions are gone:
--   select polname, polcmd::text, polroles::regrole[]
--     from pg_policy where polrelid = 'public.push_subscriptions'::regclass;
--   -- exactly one row should remain: push_subscriptions_admin_select, cmd 'r'.
--
--   -- the push cron exists and uses pg_net rather than a shell command:
--   select jobid, jobname, schedule, active,
--          (command ilike '%net.http_post%') as uses_pg_net
--     from cron.job where command ilike '%push-send%';
--   -- one row, uses_pg_net true, active true.
--
--   -- and it is ACTUALLY being answered, which the row above cannot tell you:
--   select id, status_code, left(content, 300) as body, created
--     from net._http_response order by id desc limit 5;
--   -- 200 with "mode":"full" means the CRON_TOKEN in the job matches the
--   -- secret on the Edge Function. 401 with {"error":"unauthorized"} means it
--   -- does not. Do NOT read cron.job_run_details instead: net.http_post only
--   -- queues, so pg_cron reports success before the function has answered, and
--   -- a job can look healthy for months while every call is refused. That is
--   -- not a hypothetical — it is what happened here from 2026-10-11.
--   -- net._http_response keeps only a few hours, so check it the same day.
