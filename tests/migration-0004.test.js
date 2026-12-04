import { describe, it, expect } from "vitest";
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { customPush } from "../src/utils/push-text.js";

/**
 * Charter A phase 1 — guards on migration 0004.
 *
 * ⚠ HONEST LIMITATION. There is no Postgres in this environment, so this SQL
 * has NOT been executed. These tests cannot prove the migration runs; they
 * prove it keeps the properties that were reasoned about when it was written,
 * and they fail loudly if a later edit quietly drops one. Every assertion below
 * is about a security property or a cross-file contract, not about style.
 *
 * The companion behavioural tests — what the browser actually sends — are in
 * src/utils/supabase.test.js. The two together are what replaces the old
 * source-grep for this area.
 */

const MIGRATION = "supabase/migrations/0004_push_and_hardening.sql";
const sql = readFileSync(new URL(`../${MIGRATION}`, import.meta.url), "utf8");

/** Comments stripped, so a property cannot be satisfied by prose alone. */
const code = sql
  .split("\n")
  .filter((line) => !line.trimStart().startsWith("--"))
  .join("\n");

/** The three tables the push system runs on. */
const PUSH_TABLES = ["push_subscriptions", "push_outbox", "push_feed_state"];

describe("migration 0004 — exists as a NEW migration", () => {
  it("is present, and 0001-0003 are untouched beside it", () => {
    const files = readdirSync(new URL("../supabase/migrations/", import.meta.url)).sort();
    expect(files).toContain("0004_push_and_hardening.sql");
    expect(files.filter((f) => f.endsWith(".sql")).length).toBeGreaterThanOrEqual(4);
  });

  it("leaves 0001 as the record of how the schema started", () => {
    /* The standing rule is that every SQL change arrives as a new idempotent
       migration and 0001-0003 are never edited. So 0001 must still hold the
       ORIGINAL is_admin() — the email-match-only version — with 0004 replacing
       it. If someone "tidies up" by editing 0001 instead, this fails. */
    const init = readFileSync(
      new URL("../supabase/migrations/0001_init.sql", import.meta.url),
      "utf8"
    );
    expect(init).toMatch(/function public\.is_admin\(\)/i);
    expect(init).not.toMatch(/app_metadata/i);
    expect(init).not.toMatch(/provider\s*=\s*'google'/i);
    expect(init).not.toMatch(/push_subscriptions|push_outbox|push_feed_state/i);
  });

  it("has no secret material in it", () => {
    // The words "service_role key" legitimately appear in the prose explaining
    // why no key is needed here — so the check is on the live SQL, with comments
    // stripped: the migration must never grant to it or embed one.
    expect(code, "service_role must not appear in live SQL").not.toMatch(/service_role/i);
    expect(sql).not.toMatch(/eyJ[A-Za-z0-9_-]{10,}/); // a JWT would start like this
    expect(sql).not.toMatch(/[A-Za-z0-9+/]{40,}={0,2}/); // a long base64 blob
    expect(sql).not.toContain("lmuvmgplqjrmuinrmkkz"); // the live project ref
    expect(sql).not.toMatch(/SUPABASE_SERVICE_ROLE_KEY/);
  });
});

describe("migration 0004 — idempotent, so it is safe to re-run", () => {
  it("creates each push table only if it is missing", () => {
    for (const table of PUSH_TABLES) {
      expect(code, `${table} must use create table if not exists`).toMatch(
        new RegExp(`create table if not exists public\\.${table}\\b`, "i")
      );
      expect(code).not.toMatch(
        new RegExp(`create table public\\.${table}\\b`, "i"),
        `${table} has a bare CREATE TABLE, which fails on the live database`
      );
    }
  });

  it("drops each policy before recreating it", () => {
    for (const policy of [
      "push_subscriptions_admin_select",
      "push_outbox_admin_select",
      "push_feed_state_admin_select",
      "messages_public_insert",
      "messages_admin_insert",
    ]) {
      const drop = code.indexOf(`drop policy if exists ${policy}`);
      const create = code.indexOf(`create policy ${policy}`);
      expect(drop, `${policy} is never dropped first`).toBeGreaterThan(-1);
      expect(create, `${policy} is never created`).toBeGreaterThan(-1);
      expect(drop, `${policy} must be dropped BEFORE it is created`).toBeLessThan(create);
    }
  });

  it("recreates the trigger rather than stacking a second one", () => {
    const drop = code.indexOf("drop trigger if exists push_queue_program");
    const create = code.indexOf("create trigger push_queue_program");
    expect(drop).toBeGreaterThan(-1);
    expect(create).toBeGreaterThan(-1);
    expect(drop).toBeLessThan(create);
  });

  it("drops the RPCs before creating them, so the argument names are certain", () => {
    /* PostgREST finds a function by matching the caller's JSON keys to its
       ARGUMENT NAMES, and CREATE OR REPLACE will not rename them. If the
       hand-applied original called its first argument anything but `endpoint`,
       a CREATE OR REPLACE would leave the browser's call failing forever. */
    for (const signature of [
      "public.push_subscribe(text, text, text, text)",
      "public.push_unsubscribe(text)",
      "public.push_custom(text, text)",
    ]) {
      const drop = code.indexOf(`drop function if exists ${signature}`);
      expect(drop, `${signature} is not dropped first`).toBeGreaterThan(-1);
    }
    // Only the three RPCs. push_queue_program() is a trigger function and is
    // legitimately CREATE OR REPLACE — it takes no parameters, so there is no
    // argument-name list for PostgREST to fail to match.
    expect(code).not.toMatch(
      /create or replace function public\.push_(subscribe|unsubscribe|custom)\(/i
    );
  });

  it("guards the two statements that can legitimately fail on live data", () => {
    /* Creating the dedupe index over rows that already exist, and adding a
       length check to a column that already holds a longer value, would each
       abort the whole migration. Both are wrapped so they raise a NOTICE and
       carry on, and both say what to run to finish by hand. */
    expect(code.match(/exception\s+when unique_violation/gi)?.length).toBeGreaterThanOrEqual(1);
    expect(code.match(/exception\s+when check_violation/gi)?.length).toBeGreaterThanOrEqual(2);
    expect(code).toMatch(/raise notice/i);
  });
});

describe("migration 0004 — row level security on all three push tables", () => {
  it("enables RLS on every one of them", () => {
    for (const table of PUSH_TABLES) {
      expect(code, `${table} must enable row level security`).toMatch(
        new RegExp(`alter table public\\.${table}\\s+enable row level security`, "i")
      );
    }
  });

  it("gives admins a read policy and nobody a write policy", () => {
    for (const table of PUSH_TABLES) {
      expect(code).toMatch(
        new RegExp(`create policy ${table}_admin_select on public\\.${table}`, "i")
      );
      expect(code).toMatch(new RegExp(`using \\(public\\.is_admin\\(\\)\\)`, "i"));
      // No insert/update/delete policy for anyone: writes happen inside the
      // definer functions and the service-role Edge Function only.
      expect(code, `${table} must not gain a public write policy`).not.toMatch(
        new RegExp(`create policy ${table}_(public|anon)_(insert|update|delete)`, "i")
      );
    }
  });

  it("documents a rollback for every section", () => {
    // The charter asks for rollback notes in comments; count them per section.
    const rollbacks = sql.match(/^-- ROLLBACK/gim) || [];
    expect(
      rollbacks.length,
      "each of the nine sections needs its own ROLLBACK note"
    ).toBeGreaterThanOrEqual(9);
    // Section 6's rollback must be the exact 0001 body, not a paraphrase.
    expect(sql).toMatch(/ROLLBACK \(section 6/);
    expect(sql).toMatch(/lower\(a\.email\) = lower\(/);
  });
});

describe("migration 0004 — the anon key loses its write access", () => {
  it("revokes everything anon ever had on the push tables", () => {
    for (const table of PUSH_TABLES) {
      expect(code, `${table} must be revoked from anon`).toMatch(
        new RegExp(`revoke all on public\\.${table} from anon`, "i")
      );
      expect(code).not.toMatch(
        new RegExp(`grant (insert|update|delete|all)[^;]*on public\\.${table}[^;]*to[^;]*\\banon\\b`, "i"),
        `${table} must never be granted a write to anon`
      );
    }
  });

  it("revokes writes from authenticated too, leaving only reads", () => {
    for (const table of PUSH_TABLES) {
      expect(code).toMatch(
        new RegExp(
          `revoke insert, update, delete, truncate on public\\.${table} from authenticated`,
          "i"
        )
      );
      expect(code).toMatch(
        new RegExp(`grant select on public\\.${table} to authenticated`, "i")
      );
    }
  });

  it("takes EXECUTE back from PUBLIC before granting it selectively", () => {
    /* A new Postgres function is executable by PUBLIC by default. For
       push_custom that default would mean "any anonymous visitor can queue a
       notification for every subscriber". */
    for (const signature of [
      "public.push_subscribe(text, text, text, text)",
      "public.push_unsubscribe(text)",
      "public.push_custom(text, text)",
    ]) {
      const revoke = code.indexOf(`revoke execute on function ${signature} from public`);
      const grant = code.indexOf(`grant execute on function ${signature} to`);
      expect(revoke, `EXECUTE on ${signature} is never revoked from public`).toBeGreaterThan(-1);
      expect(grant, `EXECUTE on ${signature} is never re-granted`).toBeGreaterThan(-1);
      expect(revoke).toBeLessThan(grant);
    }
    // And push_custom must not be callable by anon at all.
    expect(code).toMatch(/revoke execute on function public\.push_custom\(text, text\) from public, anon/i);
    expect(code).toMatch(/grant execute on function public\.push_custom\(text, text\) to authenticated/i);
    expect(code).not.toMatch(/grant execute on function public\.push_custom[^;]*to[^;]*\banon\b/i);
  });
});

describe("migration 0004 — the three RPCs are safe to expose", () => {
  /** The body of one function, with its own $$ delimiters. */
  function bodyOf(name) {
    const start = code.indexOf(`create function public.${name}(`);
    expect(start, `${name} is not created`).toBeGreaterThan(-1);
    const open = code.indexOf("$$", start);
    const close = code.indexOf("$$", open + 2);
    expect(close).toBeGreaterThan(open);
    return code.slice(open, close + 2);
  }

  it("marks all of them SECURITY DEFINER with a pinned search_path", () => {
    for (const name of ["push_subscribe", "push_unsubscribe", "push_custom"]) {
      const head = code.slice(
        code.indexOf(`create function public.${name}(`),
        code.indexOf("as $$", code.indexOf(`create function public.${name}(`))
      );
      expect(head, `${name} must be security definer`).toMatch(/security definer/i);
      expect(head, `${name} must pin search_path`).toMatch(/set search_path = public/i);
    }
  });

  it("validates input lengths inside the function, not only in the table", () => {
    /* The tables already exist in production, so `create table if not exists`
       is a no-op there and its inline CHECK constraints were never applied.
       Validation that must hold everywhere has to live in the function. */
    const sub = bodyOf("push_subscribe");
    expect(sub).toMatch(/char_length\(v_endpoint\) > 1000/);
    expect(sub).toMatch(/char_length\(v_p256dh\) > 200/);
    expect(sub).toMatch(/char_length\(v_auth\) > 100/);
    const un = bodyOf("push_unsubscribe");
    expect(un).toMatch(/char_length\(v_endpoint\) > 1000/);
    const custom = bodyOf("push_custom");
    expect(custom).toMatch(/char_length\(v_en\) > 400/);
    expect(custom).toMatch(/char_length\(v_kn\) > 400/);
  });

  it("reports refusals with a real SQLSTATE and a readable message", () => {
    // 22023 surfaces as a 400 with the message in the body, which
    // detailOf() in src/utils/supabase.js reads and the panel then shows.
    expect(bodyOf("push_subscribe")).toMatch(/errcode = '22023'/);
    expect(bodyOf("push_unsubscribe")).toMatch(/errcode = '22023'/);
    expect(bodyOf("push_custom")).toMatch(/errcode = '42501'/);
  });

  it("keeps the round-34 fix: the conflict path runs inside the definer", () => {
    /* Round 34's bug was that PostgREST ran ON CONFLICT DO UPDATE as the anon
       role, where row-level security refused it. The fix is that the whole path
       now runs inside a SECURITY DEFINER function as the table owner.

       It is written insert-then-update-on-unique_violation rather than with
       ON CONFLICT, because `on conflict (endpoint)` has to name the column
       bare, and that column shares its name with this function's parameter —
       which Postgres refuses as ambiguous. That refusal reached production. */
    const sub = bodyOf("push_subscribe");
    expect(sub).toMatch(/when unique_violation then/i);
    expect(sub).toMatch(/update public\.push_subscriptions as s/i);
    expect(sub).toMatch(/where s\.endpoint = v_endpoint/i);
    expect(sub).toMatch(/updated_at = now\(\)/);
    // The ambiguous form must not come back, in either function.
    expect(sub).not.toMatch(/on conflict \(/i);
    expect(bodyOf("push_unsubscribe")).not.toMatch(/on conflict \(/i);
    // No caller-supplied timestamp any more.
    expect(sub).not.toMatch(/updated_at\s*=\s*excluded\.updated_at/i);
  });

  it("never leaves a parameter name ambiguous against a column", () => {
    /* SQLSTATE 42702, `column reference "endpoint" is ambiguous` — the error
       that reached production. Inside plpgsql, any expression position that
       could be read as either the parameter or a column is refused outright,
       and an ON CONFLICT target cannot be qualified at all.

       Three layers, because one was already trusted once and was wrong: every
       value is a v_ local, every WHERE reference is alias-qualified, and all
       three functions carry #variable_conflict use_column so an identifier
       list — an INSERT's column names, an UPDATE's SET targets — cannot trip
       it either. Where no column is in scope, such as the assignments that read
       the parameters, there is no ambiguity and the parameter is used. */
    for (const name of ["push_subscribe", "push_unsubscribe", "push_custom"]) {
      const body = bodyOf(name);
      expect(body, `${name} is missing the directive`).toMatch(
        /#variable_conflict use_column/
      );
      // It has to be the FIRST line of the body, before any statement, or the
      // plpgsql compiler does not see it.
      expect(
        body.slice(2).trim().split("\n")[0].trim(),
        `${name} must put the directive first`
      ).toBe("#variable_conflict use_column");
    }
    // And the unqualified DELETE that had the same bug, unreached only because
    // nobody had pressed "Disable" yet.
    expect(code).toMatch(
      /delete from public\.push_subscriptions as s\s+where s\.endpoint = v_endpoint/i
    );
    expect(code).not.toMatch(/delete from public\.push_subscriptions where endpoint/i);
  });

  it("asserts the unique index that ON CONFLICT depends on", () => {
    /* Conflict inference REQUIRES a unique index on endpoint. Without one the
       function does not quietly fall back to an insert — it raises "there is no
       unique or exclusion constraint matching the ON CONFLICT specification",
       and enabling notifications breaks for every visitor, public panel
       included. The `unique` in the CREATE TABLE only applies to a database
       this file creates; on the live one the table already exists. */
    const idx = code.indexOf(
      "create unique index if not exists push_subscriptions_endpoint_key"
    );
    const fn = code.indexOf("create function public.push_subscribe(");
    expect(idx, "the endpoint unique index is never asserted").toBeGreaterThan(-1);
    expect(fn).toBeGreaterThan(-1);
    expect(idx, "it must be asserted before the function that needs it").toBeLessThan(fn);
    // And it must be allowed to fail on live data without aborting the file.
    const block = code.slice(idx, code.indexOf("$$;", idx) + 3);
    expect(block).toMatch(/exception\s+when unique_violation/i);
    expect(block).toMatch(/raise notice/i);
  });

  it("gates push_custom on is_admin() as well as on the grant", () => {
    const custom = bodyOf("push_custom");
    expect(custom).toMatch(/if not public\.is_admin\(\) then/);
    expect(custom).toMatch(/insert into public\.push_outbox/i);
    expect(custom).toMatch(/'custom'/);
  });

  it("writes a dedupe value the production table will accept", () => {
    /* push_outbox.dedupe is NOT NULL in the live database, and this file cannot
       change that: `create table if not exists` is a no-op on a table that
       already exists, so the original column definition stands. The schema here
       was reverse-engineered from the Edge Function, which only ever writes a
       value — so the null this file first inserted was invisible until the
       owner pressed Send and got a not-null violation back. */
    const custom = bodyOf("push_custom");
    // 'custom:' plus epoch milliseconds — the format production already stores
    // (custom:1792517868973 and so on), because the outbox is a log a human
    // reads. clock_timestamp(), not now(), so two calls in one transaction
    // cannot share a value.
    expect(custom).toMatch(/'custom:' \|\| \(extract\(epoch from clock_timestamp\(\)\) \* 1000\)::bigint::text/);
    expect(custom).not.toMatch(/gen_random_uuid/);
    // And it must not be a constant: two Sends in a row are two messages, and a
    // shared dedupe value would let a unique index swallow the second.
    expect(custom).not.toMatch(/,\s*\n\s*'custom',\s*\n\s*null,/);
    expect(custom).not.toMatch(/'custom',\s*\n\s*'custom',/);
  });

  it("de-dupes on (kind, dedupe), the way production always has", () => {
    /* An earlier version of this file invented a unique index on dedupe ALONE.
       The production table has (kind, dedupe), and push_queue_program()'s
       ON CONFLICT targets exactly that — so the stricter index could refuse a
       legitimate row whose dedupe collided across two kinds. Redundant AND
       wrong, which is the combination worth a test. */
    expect(code).toMatch(
      /create unique index if not exists push_outbox_pending_dedupe\s+on public\.push_outbox \(kind, dedupe\)\s+where sent_at is null/i
    );
    // It must not be left behind on a database where the earlier version ran.
    expect(code).toMatch(/drop index if exists public\.push_outbox_dedupe_unsent/i);
    expect(code).not.toMatch(
      /create unique index if not exists push_outbox_dedupe_unsent/i
    );
  });

  it("queues the same titles the phone will show, not a second copy of them", () => {
    /* Drift guard across the language boundary: push_custom writes title_en and
       title_kn into the outbox, and customPush() in src/utils/push-text.js is
       what the service worker would use if it had to word the message itself.
       If those two ever disagree, the SQL is the one that wins, so it is
       checked against the live function rather than a hardcoded string. */
    const { title_en, title_kn } = customPush({ body_en: "x", body_kn: "y" });
    expect(title_en).toBeTruthy();
    expect(title_kn).toBeTruthy();
    const custom = bodyOf("push_custom");
    expect(custom).toContain(`'${title_en}'`);
    expect(custom).toContain(`'${title_kn}'`);
  });
});

describe("migration 0004 — is_admin() now requires a real Google session", () => {
  it("adds both new conditions and keeps the allowlist match", () => {
    const start = code.indexOf("create or replace function public.is_admin()");
    expect(start).toBeGreaterThan(-1);
    const open = code.indexOf("$$", start);
    const close = code.indexOf("$$", open + 2);
    const body = code.slice(open, close + 2);

    expect(body).toMatch(/from public\.admins a/);
    expect(body).toMatch(/lower\(a\.email\) = lower\(/);
    /* The confirmation check reads the authoritative table, NOT a token claim.
       There is no email_verified claim in a Supabase access token — it belongs
       to the OIDC ID token and UserInfo endpoint — so a check written against
       one reads NULL on every request, and because a missing claim has to be
       tolerated to avoid an undiagnosable lockout, it fails open: passing for
       everybody while looking exactly like protection. */
    expect(body).toMatch(/from auth\.users u/);
    expect(body).toMatch(/u\.email_confirmed_at is not null/);
    expect(body).not.toMatch(/claims ->> 'email_verified'/);
    expect(body).toMatch(/'app_metadata'/);
    expect(body).toMatch(/'provider'/);
    expect(body).toMatch(/=\s*'google'/);
    // Still a definer with a pinned search_path, as in 0001.
    const head = code.slice(start, code.indexOf("as $$", start));
    expect(head).toMatch(/security definer/i);
    expect(head).toMatch(/set search_path = public/i);
    expect(head).toMatch(/stable/i);
  });

  it("answers false rather than null when the token carries no metadata", () => {
    /* An RLS USING clause that evaluates to NULL denies access, which is the
       right outcome — but a function called is_admin() should still say false
       to anything that asks it directly, and `app_metadata ->> 'provider'`
       yields NULL when app_metadata is absent. */
    const start = code.indexOf("create or replace function public.is_admin()");
    const open = code.indexOf("$$", start);
    const close = code.indexOf("$$", open + 2);
    expect(code.slice(open, close)).toMatch(/coalesce\(\s*\n?\s*exists/i);
    expect(code.slice(open, close)).toMatch(/,\s*\n?\s*false\s*\n?\s*\)/i);
    // Both gates are separate exists() subqueries — allowlist membership, then
    // a confirmed account. Folding them into one join would make a missing
    // auth.users row indistinguishable from not being on the allowlist.
    expect(code.slice(open, close).match(/exists \(/g)?.length).toBe(2);
  });

  it("warns about the lockout, and says how to check first", () => {
    expect(sql).toMatch(/raw_app_meta_data/i); // the verification query
    expect(sql).toMatch(/from auth\.users/i);
    expect(sql).toMatch(/LOCK THE COMMITTEE OUT/i);
    // The query it tells you to run must name columns that exist. Asking
    // auth.users for email_verified fails with "column does not exist" — that
    // is not a hypothetical, it is how this defect was found.
    expect(sql).toMatch(/email_confirmed_at/);
    // And the reasoning must be recorded, so nobody re-adds the claim version.
    expect(sql).toMatch(/THERE IS NO email_verified CLAIM IN A SUPABASE ACCESS TOKEN/i);
  });

  it("refuses to install a gate that would deny everyone", () => {
    /* Guard 1. A permission error on auth.users is loud and aborts on its own,
       but row level security filtering the read to zero rows is SILENT — and
       then email_confirmed_at is never satisfied, is_admin() answers false for
       everybody, and the committee is locked out of its own dashboard with no
       error anywhere. So count the rows first and abort if there are none. */
    const guard = code.indexOf("select count(*) into n from auth.users");
    const fn = code.indexOf("create or replace function public.is_admin()");
    expect(guard, "the auth.users readability guard is missing").toBeGreaterThan(-1);
    expect(fn).toBeGreaterThan(-1);
    expect(guard, "it must run before the function it protects").toBeLessThan(fn);

    const block = code.slice(code.lastIndexOf("do $$", guard), code.indexOf("$$;", guard) + 3);
    expect(block).toMatch(/if n = 0 then/i);
    expect(block).toMatch(/raise exception/i);
    expect(block).toMatch(/errcode = '42501'/);
  });

  it("names every admin the change will refuse, instead of letting them find out", () => {
    /* Guard 2. Deliberately a NOTICE and not an exception: being refused is the
       intended outcome for an account that is not a confirmed Google one, and
       the committee may have left a stale row in the table on purpose. But it
       must be reported at apply time, not discovered weeks later as a person
       who cannot open the dashboard and has no idea why. */
    const fn = code.indexOf("create or replace function public.is_admin()");
    const hit = code.indexOf("ADMIN WILL BE REFUSED");
    expect(hit, "the post-apply report is missing").toBeGreaterThan(-1);
    expect(hit, "it must run after the gate it reports on").toBeGreaterThan(fn);

    const block = code.slice(code.lastIndexOf("do $$", hit), code.indexOf("$$;", hit) + 3);
    expect(block).toMatch(/left join auth\.users u/i);
    expect(block).toMatch(/raise notice/i);
    expect(block).not.toMatch(/raise exception/i);
    // All three ways an account can fail the new gate are told apart, because
    // each has a different remedy.
    expect(block).toMatch(/r\.id is null/);
    expect(block).toMatch(/r\.email_confirmed_at is null/);
    expect(block).toMatch(/<> 'google'/);
  });

  it("records that tightening is_admin() alone does not close the dashboard", () => {
    /* Documented, not silently implemented: admins_select still has an
       `or lower(email) = current_email()` branch, so a non-Google admin on the
       allowlist still gets their own row and checkAdmin() still says yes. The
       optional fix is in the file as section 6b, deliberately commented out
       because it is a scope decision with a lockout risk. */
    expect(sql).toMatch(/6b\. OPTIONAL, DELIBERATELY NOT APPLIED/);
    expect(sql).toMatch(/lower\(email\) = public\.current_email\(\)/);
    // The optional block must NOT be live SQL.
    const idx = sql.indexOf("6b. OPTIONAL");
    const tail = sql.slice(idx, sql.indexOf("══", idx + 10) > -1 ? sql.indexOf("══", idx + 10) : undefined);
    expect(tail).not.toMatch(/^\s*(?!--)\s*drop policy if exists admins_select/m);
    expect(code).not.toMatch(/drop policy if exists admins_select/);
  });

  it("documents that email/password sign-up must be turned off in Supabase", () => {
    const readme = readFileSync(new URL("../config/README.md", import.meta.url), "utf8");
    expect(readme).toMatch(/Sign In \/ Providers|Authentication/i);
    expect(readme).toMatch(/Email/i);
    expect(readme).toMatch(/[Dd]isabled/);
    expect(readme).toMatch(/provider = 'google'|app_metadata\.provider/i);
    expect(readme).toMatch(/0004/);
    // And the setup summary now points at every migration, not just the first.
    expect(readme).toMatch(/in filename order/i);
    expect(readme).toMatch(/0001_init\.sql/);
  });
});

describe("migration 0004 — seva_signups stops accepting public rows", () => {
  it("drops the policy and revokes the grant", () => {
    expect(code).toMatch(/drop policy if exists seva_signups_public_insert on public\.seva_signups/i);
    expect(code).toMatch(/revoke insert on public\.seva_signups from anon/i);
  });

  it("keeps the table and the admin's access to it", () => {
    // The charter is explicit: keep the table and admin read. So this migration
    // must not drop the table or touch the 0001 admin policies.
    expect(code).not.toMatch(/drop table[^;]*seva_signups/i);
    expect(code).not.toMatch(/drop policy if exists seva_signups_admin_(read|update|delete)/i);
    expect(code).not.toMatch(/revoke[^;]*on public\.seva_signups[^;]*from authenticated/i);
  });
});

describe("migration 0004 — messages keeps its length checks and gains a locked-down insert", () => {
  it("constrains the two text columns 0001 left open", () => {
    expect(code).toMatch(/add constraint messages_lang_len/i);
    expect(code).toMatch(/add constraint messages_source_len/i);
    // No looser than the client already truncates to (8 and 500 in baseRow),
    // and never tighter, or a legitimate row would be rejected server-side for
    // a reason the browser had already prevented.
    expect(code).toMatch(/char_length\(lang\) <= 16/);
    expect(code).toMatch(/char_length\(source\) <= 500/);
  });

  it("does not duplicate the constraints 0001 already created", () => {
    const init = readFileSync(
      new URL("../supabase/migrations/0001_init.sql", import.meta.url),
      "utf8"
    );
    for (const name of [
      "messages_name_len",
      "messages_email_len",
      "messages_subject_len",
      "messages_message_len",
      "messages_status_ok",
    ]) {
      expect(init, `0001 already defines ${name}`).toContain(name);
      expect(code, `0004 must not redefine ${name}`).not.toContain(`add constraint ${name}`);
    }
  });

  it("lets a visitor's row arrive only unread and unreplied", () => {
    expect(code).toMatch(/drop policy if exists messages_public_insert on public\.messages/i);
    expect(code).toMatch(
      /with check \(status = 'new' and read_at is null and replied_at is null\)/i
    );
    expect(code).toMatch(/for insert to anon, authenticated/i);
  });

  it("still lets an admin seed a row in any state", () => {
    /* Permissive policies are OR-ed. Without this second policy, tightening the
       first would quietly remove a capability the dashboard has today — logging
       a message that arrived by email, or restoring a backup. */
    expect(code).toMatch(/create policy messages_admin_insert on public\.messages/i);
    expect(code).toMatch(/with check \(public\.is_admin\(\)\)/i);
  });

  it("uses a policy, not a silent trigger, to enforce it", () => {
    // Two mechanisms for one rule is how they come to disagree, and rewriting a
    // visitor's payload quietly is less honest than refusing it.
    expect(code).not.toMatch(/create trigger[^;]*on public\.messages/i);
  });
});

describe("migration 0004 — a saved program date announces itself", () => {
  /** The body of production's own trigger function. */
  function triggerBody() {
    const start = code.indexOf("create or replace function public.push_queue_program()");
    expect(start, "push_queue_program() is not created").toBeGreaterThan(-1);
    const open = code.indexOf("$$", start);
    const close = code.indexOf("$$", open + 2);
    return code.slice(open, close);
  }

  it("commits production's trigger instead of an invented one", () => {
    /* An earlier draft reverse-engineered its own queue_program_push() and got
       it wrong in three ways subscribers would have felt: raw starts_at rather
       than ::date::text, so a timestamptz offset could render a day out; a
       guard on an UNSENT row, so any edit after an announcement re-announced
       it; and skipping an unsent duplicate instead of refreshing its wording.
       The real definition is committed verbatim and the invention is removed. */
    expect(code).toMatch(/create or replace function public\.push_queue_program\(\)/i);
    expect(code).not.toMatch(/create or replace function public\.queue_program_push\(\)/i);
    // The draft's objects are cleaned up — trigger before function, or the
    // dependency makes the DROP fail.
    const dropTrigger = code.indexOf("drop trigger if exists events_queue_program_push");
    const dropFn = code.indexOf("drop function if exists public.queue_program_push()");
    expect(dropTrigger, "the draft's trigger is never dropped").toBeGreaterThan(-1);
    expect(dropFn, "the draft's function is never dropped").toBeGreaterThan(-1);
    expect(dropTrigger).toBeLessThan(dropFn);
  });

  it("stores the date, not the timestamp, and the fields programPush reads", () => {
    /* programPush() in src/utils/push-text.js reads title_en, title_kn and
       starts_at out of row.data — a contract between this SQL and that
       function. The ::date::text cast is what stops an offset surviving into
       the payload and shifting the day. */
    const body = triggerBody();
    expect(body).toMatch(/'program'/);
    expect(body).toMatch(/'title_en', new\.title_en/);
    expect(body).toMatch(/'title_kn', new\.title_kn/);
    expect(body).toMatch(/'starts_at', new\.starts_at::date::text/);
    expect(body).not.toMatch(/'starts_at', new\.starts_at\)/);
    // A missing date still announces itself; programPush words it as TBA.
    expect(body).toMatch(/coalesce\(new\.starts_at::date::text, 'tba'\)/);
  });

  it("announces once per program and date, ever", () => {
    /* The guard is `sent_at is not null` — already announced — not "no unsent
       row yet". That difference is the only thing stopping a later edit to a
       past program from notifying everybody a second time. */
    const body = triggerBody();
    expect(body).toMatch(/o\.kind = 'program'/);
    expect(body).toMatch(/o\.sent_at is not null/);
    expect(body).not.toMatch(/o\.sent_at is null/);
    expect(body).toMatch(/if exists \(/i);
    expect(body).toMatch(/return new;/);
  });

  it("refreshes a row still waiting, using the index section 2 creates", () => {
    /* ON CONFLICT infers against an INDEX, so push_outbox_pending_dedupe —
       (kind, dedupe) WHERE sent_at IS NULL — is load-bearing for this trigger
       and not only for the Edge Function. Lose it and saving an event breaks
       with "there is no unique or exclusion constraint matching". */
    const body = triggerBody();
    expect(body).toMatch(/on conflict \(kind, dedupe\) where sent_at is null/i);
    expect(body).toMatch(/do update set data = excluded\.data, created_at = now\(\)/i);
    expect(body).toMatch(/new\.id::text \|\| ':' \|\| coalesce\(new\.starts_at::date::text, 'tba'\)/);
    expect(code).toMatch(
      /create unique index if not exists push_outbox_pending_dedupe\s+on public\.push_outbox \(kind, dedupe\)\s+where sent_at is null/i
    );
  });

  it("filters in the trigger definition, before the function is called", () => {
    /* UPDATE OF starts_at and WHEN (new.published IS TRUE) are production's,
       and they are cheaper than guards in the body because Postgres applies
       them before invoking the function at all. Both are pinned because losing
       either changes when subscribers are rung: without UPDATE OF every save of
       the row fires it, and without the WHEN clause drafts announce themselves. */
    expect(code).toMatch(
      /create trigger push_queue_program\s+after insert or update of starts_at on public\.events\s+for each row\s+when \(new\.published is true\)\s+execute function public\.push_queue_program\(\)/i
    );
    const drop = code.indexOf("drop trigger if exists push_queue_program");
    const create = code.indexOf("create trigger push_queue_program");
    expect(drop).toBeGreaterThan(-1);
    expect(create).toBeGreaterThan(-1);
    expect(drop, "it must be dropped before it is created").toBeLessThan(create);
    expect(code.match(/create trigger push_queue_program/g)?.length).toBe(1);
  });

  it("reports any third trigger on events rather than assuming there is none", () => {
    /* Detected by elimination, so it over-matches on purpose: reporting is
       cheap, while a second queueing trigger silently notifies every device
       twice. 0001's events_touch_updated_at is the only other name excluded. */
    const hit = code.indexOf("UNEXPECTED TRIGGER ON public.events");
    expect(hit, "the report is missing").toBeGreaterThan(-1);
    const block = code.slice(code.lastIndexOf("do $$", hit), code.indexOf("$$;", hit) + 3);
    expect(block).toMatch(/t\.tgname not in \('push_queue_program', 'events_touch_updated_at'\)/);
    expect(block).toMatch(/raise notice/i);
    expect(block).not.toMatch(/raise exception/i);
    expect(block).toMatch(/t\.tgrelid = 'public\.events'::regclass/);
  });
});


describe("migration 0004 — the outbox matches what the sender reads", () => {
  it("has an ascending id, because the sender drains oldest-first", () => {
    /* push-send orders by id ascending and limits to 25, which only means
       "oldest first" if id is monotonic — a uuid would not do. */
    expect(code).toMatch(/id\s+bigint generated always as identity primary key/i);
  });

  it("has every column the Edge Function touches", () => {
    const sender = readFileSync(
      new URL("../supabase/functions/push-send/index.ts", import.meta.url),
      "utf8"
    );
    // Columns this migration must define, cross-checked against the sender's
    // own source so a rename on either side fails here rather than in prod.
    for (const column of ["sent_at", "created_at", "dedupe", "kind"]) {
      expect(sender, `the sender no longer mentions ${column} — check this test`).toContain(column);
      expect(code, `0004 does not define ${column}`).toContain(column);
    }
    // The kind vocabulary the sender switches on.
    for (const kind of ["program", "video", "blog", "custom"]) {
      expect(code).toMatch(new RegExp(`'${kind}'`));
    }
    expect(code).toMatch(/constraint push_outbox_kind_ok/i);
  });

  it("indexes the pending queue the sender polls", () => {
    expect(code).toMatch(/create index if not exists push_outbox_pending_idx/i);
    expect(code).toMatch(/where sent_at is null/i);
  });
});

describe("migration 0004 — matches the production schema it was checked against", () => {
  /* Verified against the live project with information_schema.columns after the
     first two drafts of this file turned out to differ from it. A migration
     whose whole job is to let a fresh database REPRODUCE production has failed
     at that one job if it declares different types — so both divergences are
     pinned here rather than left as prose. */

  it("uses the production column types, not invented ones", () => {
    // push_subscriptions.id is a bigint identity in production; an early draft
    // invented `uuid primary key default gen_random_uuid()`. Nothing reads the
    // column, so it would have worked — and that is exactly why it would have
    // gone unnoticed.
    expect(code).toMatch(/id\s+bigint generated always as identity primary key/i);
    expect(code).not.toMatch(/id\s+uuid primary key/i);
    expect(code).not.toMatch(/default gen_random_uuid\(\)/i);
  });

  it("keeps the outbox title defaults the program trigger relies on", () => {
    /* push_queue_program() inserts only (kind, dedupe, data), so title_en and
       title_kn come from the column default. Production declares them NOT NULL
       DEFAULT the site name; a nullable version — what this file first said —
       would leave every program row on a fresh database with no title. */
    expect(code).toMatch(/title_en\s+text not null default 'Omkar Samithi'/i);
    expect(code).toMatch(/title_kn\s+text not null default 'ಓಂಕರ ಸಮಿತಿ'/i);
  });

  it("keeps the dedupe index on the columns production de-dupes on", () => {
    // (kind, dedupe), which is what push_queue_program()'s ON CONFLICT targets.
    expect(code).toMatch(/on public\.push_outbox \(kind, dedupe\)/i);
  });
});

describe("no source file points at a document that is not in the repository", () => {
  /** Every production source file, recursively, skipping build output. */
  function walk(dir, out = []) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === "node_modules" || entry.name.startsWith(".")) continue;
      const full = `${dir}/${entry.name}`;
      if (entry.isDirectory()) walk(full, out);
      else if (/\.(js|jsx|ts|mjs)$/.test(entry.name)) out.push(full);
    }
    return out;
  }

  it("mentions TRANSFER-NOTES nowhere in src/ or supabase/functions/", () => {
    const offenders = [];
    for (const base of ["../src", "../supabase/functions"]) {
      const dir = fileURLToPath(new URL(base, import.meta.url));
      if (!existsSync(dir)) continue;
      for (const file of walk(dir)) {
        if (readFileSync(file, "utf8").includes("TRANSFER-NOTES")) offenders.push(file);
      }
    }
    expect(offenders, "these files still cite a document nobody has").toEqual([]);
  });

  it("cites the real migration where the old note used to be", () => {
    const panel = readFileSync(
      new URL("../src/admin/views/PushAdmin.jsx", import.meta.url),
      "utf8"
    );
    const data = readFileSync(
      new URL("../src/utils/supabase.js", import.meta.url),
      "utf8"
    );
    for (const source of [panel, data]) {
      expect(source).toContain("supabase/migrations/0004_push_and_hardening.sql");
      expect(source).not.toContain("TRANSFER-NOTES");
    }
  });

  it("leaves the download allow-list alone — that mechanism is still needed", () => {
    /* TRANSFER-NOTES.md is a real delivery log that the dev server is allowed
       to serve, and both that route and its own test name it explicitly.
       "Replace all references" must not be read as "delete the mechanism":
       only the code comments that pointed at it for SQL were wrong.

       The file itself is deliberately NOT asserted to exist. It is untracked —
       a working-copy delivery log, never committed — so it is present in this
       checkout and absent from any fresh clone or CI run. A test that required
       it would pass here and fail for everyone else. */
    const vite = readFileSync(new URL("../vite.config.js", import.meta.url), "utf8");
    expect(vite).toMatch(/const ALLOW = \["omkar-ux-redesign\.patch", "TRANSFER-NOTES\.md"\];/);
    const downloadTest = readFileSync(
      new URL("../tests/transfer-download.test.js", import.meta.url),
      "utf8"
    );
    expect(downloadTest).toMatch(/TRANSFER-NOTES\\.md/);
  });
});
