/**
 * push-send — the notification sender (round 33).
 *
 * The whole "I click Save and everyone knows" chain ends here:
 *
 *   · a program date saved in the dashboard fires a database trigger that
 *     drops a row into push_outbox — no extra click, no extra step;
 *   · a new blog post or YouTube video is noticed here, by polling the same
 *     public feeds the site reads, and comparing against push_feed_state;
 *   · a custom message the owner wrote arrives through the push_custom rpc;
 *   · this function then encrypts each queued message to every stored
 *     subscription (Web Push, VAPID) and marks the queue row sent.
 *
 * Who may call it:
 *   · the scheduled run (pg_cron via supabase.schedule_function) presents the
 *     service-role key and gets mode "full": poll feeds AND deliver;
 *   · a signed-in human (the dashboard, right after Save or Send) presents
 *     their own user JWT and gets mode "send": deliver what is queued, no
 *     feed polling — the cron owns that;
 *   · everyone else gets 401. The platform's own JWT check stays on, so an
 *     anonymous visitor with the anon key cannot reach any of it.
 *
 * Language: a subscription stores the device's language at enable time, so a
 * Kannada phone reads Kannada and an English phone reads English — the same
 * bilingual-equivalence rule the site itself follows.
 */

import { createClient } from "npm:@supabase/supabase-js@2";
import { encryptPushPayload, vapidJwt } from "./webpush.ts";
import { feedPush, programPush } from "../../../src/utils/push-text.js";

const ENV = Deno.env;
const URL_BASE = String(ENV.get("SUPABASE_URL") || "");
const SERVICE = String(ENV.get("SUPABASE_SERVICE_ROLE_KEY") || "");
const ANON = String(ENV.get("SUPABASE_ANON_KEY") || "");
const VAPID_PRIVATE = String(ENV.get("VAPID_PRIVATE_KEY") || "").trim();
const VAPID_PUBLIC = String(ENV.get("VAPID_PUBLIC_KEY") || "").trim();
const SUBJECT = String(ENV.get("VAPID_SUBJECT") || "mailto:info@omkarsamithi.com");
const BLOG = String(ENV.get("BLOGGER_BLOG_URL") || "").trim().replace(/\/+$/, "");
const YT_KEY = String(ENV.get("YOUTUBE_API_KEY") || "").trim();
const YT_CHANNEL = String(ENV.get("YOUTUBE_CHANNEL_ID") || "").trim();

const db = createClient(URL_BASE, SERVICE);
const authClient = createClient(URL_BASE, ANON);

const CORS = {
  "access-control-allow-origin": "*",
  /* Round 36: supabase-js decorates every invoke() with `apikey` and
     `x-client-info` on top of `authorization`. A preflight whose allow-list
     does not name those headers is answered by the browser itself, killing
     the POST before it leaves the machine — which is exactly what
     "Failed to send a request to the Edge Function" said while a plain
     tab GET to the same URL worked perfectly. Name every header the
     client libraries actually send, and let the answer be cached a day. */
  "access-control-allow-headers":
    "authorization, content-type, x-cron-token, apikey, x-client-info, x-supabase-api-version",
  "access-control-allow-methods": "POST, OPTIONS",
  "access-control-max-age": "86400",
};
const json = (obj: unknown, status = 200) =>
  new Response(JSON.stringify(obj), {
    status,
    headers: { "content-type": "application/json", ...CORS },
  });

type FeedItem = { id: string; title: string; url: string };

async function pollBlog(): Promise<FeedItem[]> {
  if (!BLOG) return [];
  const res = await fetch(`${BLOG}/feeds/posts/default?alt=json&max-results=5`);
  if (!res.ok) return [];
  const data = await res.json();
  const entries = Array.isArray(data?.feed?.entry) ? data.feed.entry : [];
  return entries
    .map((e: Record<string, unknown>) => {
      const id = (e.id as Record<string, unknown>)?.["$t"] ?? e.id ?? "";
      const title = (e.title as Record<string, unknown>)?.["$t"] ?? "";
      const links = Array.isArray(e.link) ? (e.link as Record<string, unknown>[]) : [];
      const alt = links.find((l) => l.rel === "alternate");
      return { id: String(id), title: String(title), url: String(alt?.href || "/") };
    })
    .filter((it: FeedItem) => it.id && it.title);
}

async function pollVideos(): Promise<FeedItem[]> {
  if (!YT_KEY || !/^UC[\w-]{10,}$/.test(YT_CHANNEL)) return [];
  const url =
    `https://www.googleapis.com/youtube/v3/playlistItems?part=snippet` +
    `&playlistId=UU${YT_CHANNEL.slice(2)}&maxResults=5&key=${YT_KEY}`;
  const res = await fetch(url);
  if (!res.ok) return [];
  const data = await res.json();
  const items = Array.isArray(data?.items) ? data.items : [];
  return items
    .map((it: Record<string, unknown>) => {
      const snippet = (it.snippet || {}) as Record<string, unknown>;
      const resourceId = (snippet.resourceId || {}) as Record<string, unknown>;
      const id = String(resourceId.videoId || "");
      return {
        id,
        title: String(snippet.title || ""),
        url: id ? `https://www.youtube.com/watch?v=${id}` : "/",
      };
    })
    .filter((it: FeedItem) => it.id && it.title);
}

/** Notice what is new since the last look; queue at most three per feed. */
async function pollFeed(kind: "blog" | "video"): Promise<number> {
  const items = kind === "blog" ? await pollBlog() : await pollVideos();
  if (items.length === 0) return 0;

  const { data: state } = await db
    .from("push_feed_state")
    .select("last_id")
    .eq("kind", kind)
    .maybeSingle();

  // First ever look: remember where today is, send nothing. Nobody wants
  // five old posts ringing their phone the night the sender goes live.
  if (!state) {
    await db.from("push_feed_state").insert({ kind, last_id: items[0].id });
    return 0;
  }

  const fresh: FeedItem[] = [];
  for (const item of items) {
    if (item.id === state.last_id) break;
    fresh.push(item);
  }
  if (fresh.length === 0) return 0;

  for (const item of fresh.slice(0, 3)) {
    const bodies = feedPush(kind, item.title);
    const { error } = await db.from("push_outbox").insert({
      kind,
      dedupe: item.id,
      data: { url: item.url },
      title_en: bodies.title_en,
      title_kn: bodies.title_kn,
      body_en: bodies.body_en,
      body_kn: bodies.body_kn,
    });
    // A repeat of something already queued hits the partial unique index;
    // that is the dedupe working, not a failure.
    if (error && !/duplicate/i.test(error.message)) throw error;
  }
  await db
    .from("push_feed_state")
    .update({ last_id: items[0].id, updated_at: new Date().toISOString() })
    .eq("kind", kind);
  return Math.min(fresh.length, 3);
}

/** The useful part of whatever a feed poll threw, capped for the JSON reply.
 *  A Supabase error is an object carrying `.message`; a network failure is
 *  usually a `TypeError` whose message is the whole story. `String(e)` alone
 *  would print `[object Object]` for the first case, which is the one an
 *  operator actually needs to read. */
function feedErrorMessage(e: unknown): string {
  const message = (e as { message?: unknown })?.message;
  return String(message || e).slice(0, 120);
}

/* Charter B (B1) / decision D-1: a notification tap never leaves the site.

   The destination is derived from the row's KIND and from nothing else. That
   is the point: `pollBlog` captures the feed's own <link rel="alternate">
   href and `pollVideos` builds a YouTube watch URL, both absolute and both
   external, and this line used to forward whichever was in `data.url` straight
   into the encrypted payload — where public/sw.js handed it to
   client.navigate() and clients.openWindow() unchecked. A value that entered
   the database from a third party became a navigation target bearing the
   Samithi's name and icon.

   The routes below are the app's own: TABS in src/utils/route.js is
   ["hub", "events", "gallery", "about"], the site routes on the fragment, and
   an unknown fragment already falls through to the hub there. Nothing is
   invented — there is no route that names one video or one photograph, so a
   notification lands on the view that holds that kind of content:

     program → the events tab, where the programme's own date is listed
     blog    → the gallery, which is fed from the blog's photographs
               (GalleryView loads gallery_blog_images and still links each
               blog-fed photograph back to its post)
     video   → the content hub, where the recordings shelves render
               (ContentHub → WatchStacks)
     custom  → the front page, unchanged from what push_custom has always
               written into data.url

   The identifier is not lost by dropping the external URL: pollFeed stores it
   permanently as the row's `dedupe` (the Blogger post id, the videoId), and
   `data.url` keeps recording the source link in the outbox row for whoever
   reads it. What changed is that neither is a navigation target any more.

   public/sw.js validates again at its own boundary and is the layer that
   actually holds. This table is defence in depth, not the whole defence. */
const INTERNAL_DESTINATION: Record<string, string> = {
  program: "/#/events",
  blog: "/#/gallery",
  video: "/#/hub",
  custom: "/",
};

async function deliver(
  sub: { endpoint: string; p256dh: string; auth: string },
  title: string,
  body: string,
  url: string
): Promise<"ok" | "gone" | string> {
  const { jwt } = await vapidJwt({
    endpoint: sub.endpoint,
    subject: SUBJECT,
    privateB64url: VAPID_PRIVATE,
    publicB64url: VAPID_PUBLIC,
  });
  const { payload } = await encryptPushPayload(JSON.stringify({ title, body, url, tag: "omkar" }), sub);
  const res = await fetch(sub.endpoint, {
    method: "POST",
    headers: {
      Authorization: `vapid t=${jwt}, k=${VAPID_PUBLIC}`,
      "Content-Encoding": "aes128gcm",
      "Content-Type": "application/octet-stream",
      TTL: "86400",
      Urgency: "normal",
    },
    body: payload as BufferSource,
  });
  if (res.status === 404 || res.status === 410) {
    // The browser forgot this subscription; forget it too.
    await db.from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
    return "gone";
  }
  return res.ok ? "ok" : `http-${res.status}`;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);

  const bearer = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const cronGiven = req.headers.get("x-cron-token") || "";
  const cronSecret = String(ENV.get("CRON_TOKEN") || "");

  let mode: "" | "send" | "full" = "";
  if (bearer && SERVICE && bearer === SERVICE) mode = "full"; // the cron
  else if (cronSecret && cronGiven === cronSecret) mode = "full";
  else if (bearer) {
    const { error } = await authClient.auth.getUser(bearer);
    if (!error) mode = "send"; // a signed-in human, right after Save or Send
  }
  if (!mode) return json({ error: "unauthorized" }, 401);
  if (!VAPID_PRIVATE || !VAPID_PUBLIC) {
    return json({ error: "VAPID keys missing from the function secrets" }, 500);
  }

  let enqueued = 0;
  /* Deferred defect 2, owner-authorised in Charter A Phase 2.

     These two calls used to be awaited bare, ahead of the drain — and
     `pollFeed` throws: on a feed that will not answer at the network level or
     returns malformed JSON, and on any insert error that is not the dedupe
     duplicate. So one unreachable third-party endpoint aborted the handler
     before a single queued row was read.

     That is the worst available failure order, because the poll is the only
     part that can be skipped safely. `push_feed_state.last_id` advances only
     after the insert loop succeeds, so a failed poll leaves the cursor where it
     was and the next run re-reads the same items — and the partial unique index
     on `(kind, dedupe)` absorbs any row that did get inserted before the
     failure. The drain has no such property: skipping it strands announcements
     an admin typed by hand and pressed Send on, silently, for as long as the
     feed is down.

     So a feed failure is now captured and reported in the reply instead of
     propagating, and the drain always runs. */
  const feedErrors: string[] = [];
  if (mode === "full") {
    for (const kind of ["blog", "video"] as const) {
      try {
        enqueued += await pollFeed(kind);
      } catch (e) {
        feedErrors.push(`${kind}: ${feedErrorMessage(e)}`);
      }
    }
  }

  const weekAgo = new Date(Date.now() - 7 * 86400000).toISOString();
  const [{ data: pending }, { data: subs }] = await Promise.all([
    db
      .from("push_outbox")
      .select("*")
      .is("sent_at", null)
      .gt("created_at", weekAgo)
      .order("id", { ascending: true })
      .limit(25),
    db.from("push_subscriptions").select("endpoint, p256dh, auth, lang"),
  ]);

  const list = subs || [];
  let delivered = 0;
  let failed = 0;
  let gone = 0;
  /* Round 35: the refusal codes, capped, so the dashboard can show WHY a
     device did not ring instead of a polite lie. "http-403" from a push
     endpoint almost always means the VAPID pair disagrees with the key the
     subscription was created with. */
  const errors: string[] = [];

  for (const row of pending || []) {
    const bodies = row.body_en
      ? { title_en: row.title_en, title_kn: row.title_kn, body_en: row.body_en, body_kn: row.body_kn }
      : programPush(row.data || {});
    /* `row.kind` comes out of the database, so it is treated as untrusted
       here: an unknown or missing kind falls back to the front page rather
       than forwarding `data.url`, which for a blog or video row is a link
       that entered the database from a third-party feed. */
    const url = INTERNAL_DESTINATION[String(row.kind)] || "/";

    if (list.length === 0) {
      await db
        .from("push_outbox")
        .update({ sent_at: new Date().toISOString(), error: "no subscriptions" })
        .eq("id", row.id);
      continue;
    }

    let rowFailed = 0;
    const results = await Promise.all(
      list.map((sub) => {
        const kn = String(sub.lang || "en").startsWith("kn");
        return deliver(
          sub,
          kn ? bodies.title_kn : bodies.title_en,
          kn ? bodies.body_kn : bodies.body_en,
          url
        ).catch((err) => String((err && err.message) || err));
      })
    );
    for (const r of results) {
      if (r === "ok") delivered += 1;
      else if (r === "gone") {
        delivered += 1;
        gone += 1;
      } else {
        rowFailed += 1;
        failed += 1;
        if (errors.length < 6) errors.push(String(r).slice(0, 60));
      }
    }
    await db
      .from("push_outbox")
      .update({
        sent_at: new Date().toISOString(),
        error: rowFailed ? `${rowFailed} of ${list.length} failed` : null,
      })
      .eq("id", row.id);
  }

  return json({
    mode,
    enqueued,
    /* Deferred defect 2: empty in the normal case, and in `mode="send"` where
       no feed is polled at all. When it is not empty the run still drained the
       queue — that is the whole point of the change — but an operator reading
       the dashboard can now see WHICH feed failed and why, instead of inferring
       it from announcements that never arrived. */
    feedErrors,
    queued: (pending || []).length,
    subscriptions: list.length,
    delivered,
    failed,
    gone,
    errors,
    /* Round 35: the first 12 characters of the public key this sender signs
       with. The dashboard compares them with the first 12 characters of the
       key the site subscribed with; if they differ, the two halves of the
       VAPID pair come from different generations and no delivery can ever
       succeed — a failure that is invisible from the phone. Public key
       material is public by definition, so this leaks nothing. */
    senderKey: VAPID_PUBLIC.slice(0, 12),
  });
});
