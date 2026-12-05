/**
 * The words a push notification carries — one module, two readers.
 *
 * The Supabase Edge Function (supabase/functions/push-send) formats every
 * outgoing notification with these functions, and the tests compare them
 * against the in-tab reminder strings, so a phone pop-up and the quiet line
 * under the header can never disagree about how the same news reads. The
 * module is dependency-free on purpose: Deno imports it straight from the
 * edge function, Vite imports it into the bundle, vitest imports it in Node.
 *
 * Dates are formatted with Intl (en-GB / kn-IN), exactly like the rest of
 * the site, so Kannada month names come from the same ICU data everywhere.
 */

/** "18 December 2026" / "18 ಡಿಸೆಂಬರ್ 2026"; "" when there is no date. */
export function formatPushDate(iso, lang = "en") {
  const d = new Date(iso);
  if (!iso || Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString(lang === "kn" ? "kn-IN" : "en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

const SITE_EN = "Omkar Samithi";
const SITE_KN = "ಓಂಕರ ಸಮಿತಿ";

/**
 * A program date was set or moved. Same sentence shape as the in-tab
 * "moved" line: "{name} now on {date}" / "{name} ಈಗ {date}". A row saved
 * with no date yet announces itself as to-be-announced rather than staying
 * silent, because "we removed the date" is also news.
 */
export function programPush(data = {}) {
  const nameEn = data.title_en || SITE_EN;
  const nameKn = data.title_kn || data.title_en || SITE_KN;
  const en = formatPushDate(data.starts_at, "en");
  const kn = formatPushDate(data.starts_at, "kn");
  return {
    title_en: nameEn,
    title_kn: nameKn,
    body_en: en ? `${nameEn} now on ${en}` : `${nameEn}: date to be announced`,
    body_kn: kn ? `${nameKn} ಈಗ ${kn}` : `${nameKn}: ದಿನಾಂಕ ಘೋಷಿಸಲಾಗುವುದು`,
  };
}

/**
 * A new item from a watched feed.
 *
 * DEFERRED DEFECT 12, owner-authorised in Charter A Phase 2. This accepted
 * `kind` and ignored it, so every announcement said "New video" — and the feed
 * that actually fires in production is the BLOG one (`push_feed_state` holds a
 * `blog` row and no `video` row), so every new post rang seven phones as a new
 * video, in both languages. The old comment claimed "round 70 retired the blog
 * half", which its own caller contradicts: push-send polls "blog" and "video"
 * unconditionally, every ten minutes.
 *
 * The video wording is byte-identical to what it was, because it matches the
 * in-tab strip (`translations.*.remindVideo` in src/data/content.js, rendered by
 * ReminderStrip.jsx) and tests/push-text.test.js pins the two against each
 * other. The strip has no blog case — round 70 did retire that half of the
 * STRIP — so the blog wording below is new prose with nothing to agree with.
 * **It wants a native Kannada reader before it is trusted on a subscriber's
 * phone**, the same caveat that already stands over the Kannada added in
 * Charter B (B4). It is not a copy of an existing string anywhere in the app.
 *
 * An unrecognised kind falls back to the video wording rather than throwing.
 * This runs inside the sender, where a throw would cost the announcement
 * entirely, and the only two kinds it can produce are the two handled here —
 * the parameter is a TypeScript union (`"blog" | "video"`) at the call site.
 */
export function feedPush(kind, title = "") {
  const blog = kind === "blog";
  return {
    title_en: SITE_EN,
    title_kn: SITE_KN,
    body_en: blog ? `New post: ${title}` : `New video: ${title}`,
    body_kn: blog ? `ಹೊಸ ಲೇಖನ: ${title}` : `ಹೊಸ ವಿಡಿಯೋ: ${title}`,
  };
}

/** A message the Samithi wrote itself: the text is the notification. */
export function customPush({ body_en = "", body_kn = "" } = {}) {
  return {
    title_en: SITE_EN,
    title_kn: SITE_KN,
    body_en: String(body_en).trim(),
    body_kn: String(body_kn).trim(),
  };
}

/**
 * Should the service worker raise a pop-up at all? A visitor sitting on the
 * site is already being told by the quiet line under the header — ringing
 * their phone on top of that is the nuisance the owner ruled out. The same
 * three-line rule lives inline in public/sw.js (which cannot import); the
 * tests read both and fail if they drift apart.
 */
export function anyClientOpen(clients = []) {
  return clients.some((c) => c.focused || c.visibilityState === "visible");
}
