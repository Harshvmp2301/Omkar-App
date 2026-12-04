# 🔑 config/ — everything you need to fill in

This folder is the **only** place you put keys and credentials. You should
never need to open a code file to add one.

| File | What it is | Committed to git? |
|---|---|---|
| **`.env.local`** | **← the file you fill in.** Your real keys live here. | ❌ No — private, git-ignored |
| `.env.example` | The blank template `.env.local` is made from. | ✅ Yes |
| `README.md` | This guide. | ✅ Yes |
| `apps-script.gs` | Optional: emails you each form submission and logs it to a spreadsheet. | ✅ Yes |

If `config/.env.local` is ever missing — a fresh clone, or the sandbox was
reset — just run:

```bash
npm run config:init
```

That copies the template back. It never overwrites a file you already filled in.

---

## The values, one by one

### 1. YouTube — already built and working

Shows the newest **3** uploads on the Content Hub, replacing the hand-written
list. Automatically falls back to that list if YouTube is ever unreachable.

| Variable | Where to get it |
|---|---|
| `VITE_YOUTUBE_API_KEY` | [console.cloud.google.com](https://console.cloud.google.com) → create a project → **APIs & Services → Library** → search **YouTube Data API v3** → **Enable** → **Credentials → Create credentials → API key** |
| `VITE_YOUTUBE_CHANNEL_ID` | YouTube → your channel → **Settings → Advanced settings → Channel ID**. Starts with `UC`, about 24 characters. |

> 🔒 **Do the restriction, it takes 30 seconds.** The key is visible to anyone
> who views the site's source, so after creating it click **Restrict key →
> Application restrictions → Websites** and add your live domain plus
> `http://localhost:5173`. Without it, a stranger can copy the key and burn
> through your daily quota, and the video feed will appear to stop working.

### 2. Blogger — already built, and **no key needed**

**Nothing to do here.** Blogger's public feed is open — no signup, no key, no
Google Cloud setup. It was verified working live on 29 September 2026, pulling
real posts from the Samithi blog.

`omkarsamithi.blogspot.com` is now **built into the app as the default**, so
the feed works even if this credentials file is missing entirely. The two
variables below only exist if you ever want to point it at a different blog.

| Variable | Value |
|---|---|
| `VITE_BLOGGER_BLOG_URL` | `omkarsamithi.blogspot.com` — the default, already filled in |
| `VITE_BLOGGER_MAX` | `3` — already filled in |
| `VITE_BLOGGER_API_KEY` | **leave blank.** Optional insurance only (see below) |

Omkar Samithi is the blog still being updated, so it drives the live feed. The
older **Omkar Sandesh** posts already in the site are left untouched and keep
showing whenever the feed can't be reached.

**Optional insurance:** if the open feed ever stops responding, the app
automatically falls back to **Blogger API v3** — but only if a key is present.
To arm that fallback, reuse your YouTube key: enable *Blogger API v3* in the
same Google Cloud project and set `VITE_BLOGGER_API_KEY` (or just leave it
blank and the YouTube key is picked up). You do not need to do this today.

### 3. Forms → email + a copy you can read later

Fills in `VITE_FORM_ENDPOINT` and you get **both** things you asked for:
an email to the admin *and* a running record of every submission.

Setup, about five minutes:

1. Go to [script.google.com](https://script.google.com) → **New project**.
2. Delete the sample code and paste the whole of `config/apps-script.gs`.
3. `ADMIN_EMAIL` at the top is already the Samithi's address
   (`omkarsamithi@gmail.com`, set in round 53); change it only if form
   notifications should go somewhere else.
4. **Deploy → New deployment → Web app.**
   - *Execute as:* **Me**
   - *Who has access:* **Anyone**
5. Click **Deploy**, allow the permissions it asks for, and copy the **Web app URL**.
6. Paste that URL into `config/.env.local` as `VITE_FORM_ENDPOINT`, then restart the dev server.

A spreadsheet is created automatically the first time someone submits the
form; its link arrives in the first notification email. Until the Supabase
admin dashboard is built, that spreadsheet *is* your dashboard for messages.

### 4. Supabase — where seva signups and messages are stored

**The forms already save here.** Fill these in and every seva signup and
message starts landing in the database, ready for the admin dashboard to read.

**First, create the database itself** — about 10 minutes, once. The full
step-by-step is in [`supabase/README.md`](../supabase/README.md); the short
version: create a Supabase project, run every file in `supabase/migrations/`
in the SQL Editor **in filename order** (`0001_init.sql`, then `0002`, `0003`,
`0004`), add your email to the `admins` table, and turn on Google sign-in.

All four are needed, and all four are safe to run again — every statement is
idempotent. `0004` is the one that creates the push tables
(`push_subscriptions`, `push_outbox`, `push_feed_state`), the three functions
the browser and the dashboard call, the trigger that announces a program date,
and the hardened `is_admin()`. Without it the Push tab cannot store a device.

> ⚠ Before you run `0004`, read the warning at the top of section 6 inside it:
> that section makes admin access require a Google sign-in, so check your own
> account first with the query it gives you.

Then [supabase.com](https://supabase.com) → your project → **Settings → API**:

| Variable | What to paste |
|---|---|
| `VITE_SUPABASE_URL` | **Project URL** |
| `VITE_SUPABASE_ANON_KEY` | The **anon / publishable** key |
| `VITE_ADMIN_EMAILS` | The Gmail addresses allowed into the dashboard, comma-separated |

**Server-only variables (round 54) — Vercel project settings, NEVER the repo,
NEVER a chat, NEVER a screenshot:**

| Variable | What it is |
|---|---|
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Settings → API → `service_role`. The fortnightly blog-photo sync writes with it. It bypasses every row-level rule, so it lives only in Vercel's server-side environment |
| `CRON_SECRET` | Any long random string (PowerShell: `[guid]::NewGuid().Guid`). Vercel Cron sends it automatically; a manual first fill uses `?secret=` with the same value |
| `GALLERY_BLOG_HOSTS` | Optional. Comma-separated blog hosts to pull photographs from; defaults to `omkarsamithi.blogspot.com,omkarsandesh.blogspot.com` |

> ⛔ **Never paste the `service_role` key into this folder, this app, or any
> chat.** It bypasses every security rule, so anyone who viewed the page
> source would get full access to every signup and message. If a job ever
> needs it, it belongs on a server — ask me and I'll set that up properly.

**Without these values nothing breaks.** The forms skip the database and use
their existing email fallback instead — but nothing is stored, so the
dashboard would have nothing to show.

### 5. Google sign-in for the admin dashboard

These are **not** used by this app — Google sign-in is configured inside the
Supabase dashboard. They're listed at the bottom of `.env.example`, commented
out, only so every credential lives in one place.

#### Turn the other sign-in methods OFF — this is a security setting, not a tidy-up

**Supabase → your project → Authentication → Sign In / Providers**, and disable
everything except Google:

| Provider | Set it to |
|---|---|
| **Google** | ✅ Enabled (this is the only one the dashboard uses) |
| **Email** | ❌ Disabled — turn off "Enable Email provider" entirely |
| Phone | ❌ Disabled |
| Anonymous Sign-Ins | ❌ Disabled |
| Any other OAuth provider | ❌ Disabled |

Also under **Authentication → URL Configuration / Email Templates**, leave
"Confirm email" as it is — it does not matter once the Email provider is off,
because nobody can create a password account to confirm.

**Why this matters.** Since migration `0004`, the database's own `is_admin()`
check requires two things on top of the address being in the `admins` table:
that Supabase Auth has a **confirmed email** for that account
(`auth.users.email_confirmed_at`), and that the sign-in token's
`app_metadata.provider = 'google'`. So a person who signs in with a password or
a magic link is refused by every admin-only rule — they cannot read messages,
cannot edit events, and cannot queue a push notification.

> The confirmation check reads the `auth.users` table rather than the token,
> because **a Supabase access token has no `email_verified` claim** — that
> field belongs to the OIDC ID token, which the database never sees. A check
> written against the claim would read nothing on every request and, having to
> tolerate that so it could not lock anyone out, would pass for everybody.

But the dashboard *shell* would still open for them, because the `admins` read
policy also lets anyone see their own row. They would land on an empty
dashboard with no explanation of why. Disabling the Email provider removes the
whole category: nobody can obtain a non-Google session in the first place.

Two things to check before you rely on this:

1. **Every address in `admins` must belong to a Google account.** If you or a
   committee member has been signing in with a password, they lose access the
   moment `0004` runs. Section 6 of the migration gives the exact query to
   check, and section 6b explains the optional extra step that closes the
   empty-dashboard case properly.
2. **A Supabase project created from the dashboard has Email enabled by
   default**, so this is a change you have to make deliberately — it is not the
   state a new project arrives in.

---

## Adding these to the live site

`config/.env.local` only affects the app **on this machine**. The live site on
Vercel reads its values from:

**Vercel → your project → Settings → Environment Variables**

Add the same names with the same values there, then **redeploy** — environment
changes only take effect on a new deployment.

---

## Quick health check

After filling things in, run:

```bash
npm run dev
```

Then look at the browser console:

| What you see | What it means |
|---|---|
| No errors, newest videos/posts appear | ✅ Working |
| `youtube http 403` | The API key is wrong, the quota is spent, or the restriction doesn't include this address |
| The curated videos/posts still show | The feed couldn't be reached — **this is the designed fallback**, not a crash. Check the key, then reload |
| Nothing changes at all | The dev server wasn't restarted after editing `.env.local` |
| A form shows "couldn't send" but the email arrives | The webhook worked and the database didn't — check the Supabase values above |
