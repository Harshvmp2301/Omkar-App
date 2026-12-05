/**
 * The browser half of Web Push (round 29).
 *
 * The agreed split: site visitors get the in-tab reminder line (round 28);
 * the installed PWA gets real push. This module is what a device needs to be
 * reachable: subscribe with the server's VAPID public key and hand the
 * subscription to the database, where the sender picks it up.
 *
 * Nothing here asks for permission on its own. Permission is a question, and
 * the only place this site asks it is the admin dashboard's push panel, where
 * the owner enables his own device and tests the whole path. A public opt-in
 * arrives with the scheduled sender.
 *
 * With no VITE_PUSH_VAPID_PUBLIC_KEY configured every call reports
 * not-configured and nothing happens — the site never breaks on push.
 */

export const pushPublicKey = String(import.meta.env.VITE_PUSH_VAPID_PUBLIC_KEY || "").trim();

/** A P-256 point in base64url is exactly 87 characters, starting with B or A. */
export const pushConfigured = /^[AB][0-9A-Za-z_-]{86}$/.test(pushPublicKey);

export function pushSupported() {
  return (
    typeof navigator !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

/** base64url -> bytes, the way PushManager wants an applicationServerKey. */
export function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
  return out;
}

/**
 * Is the site running as an installed app? Round 33 gates the public
 * opt-in on this: the owner's rule is that the phone rings only for people
 * who installed the app — a visitor merely browsing is told by the quiet
 * line under the header, never by a pop-up. Browsers report the installed
 * state through the display-mode media query (Android, desktop) or
 * navigator.standalone (iOS Safari).
 */
export function isInstalled() {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  const nav = window.navigator || {};
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    window.matchMedia("(display-mode: fullscreen)").matches ||
    nav.standalone === true
  );
}

/**
 * Round 50: is this iOS? Safari exposes Web Push only inside an installed
 * home-screen app on iOS 16.4+, and in a plain tab the Notification object is
 * simply absent — so the bell's state line has to say something useful
 * instead of the generic "this browser cannot receive push". iPadOS 13+
 * reports itself as Macintosh, hence the touch-point test.
 */
export function isIos() {
  if (typeof navigator === "undefined" || typeof navigator.userAgent !== "string") {
    return false;
  }
  return (
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
  );
}

export async function getPushSubscription() {
  const reg = await navigator.serviceWorker.ready;
  return reg.pushManager.getSubscription();
}

/**
 * The browser's own words for a failure, for a note a visitor reads and for
 * whoever has to diagnose it. Deliberately small: a DOMException's `name` is
 * the stable part ("NotAllowedError"), and `message` is the part that varies by
 * engine, so both are kept and neither is trusted to exist.
 */
export function failureDetail(err) {
  if (!err) return "";
  const name = typeof err.name === "string" ? err.name : "";
  const message = typeof err.message === "string" ? err.message : "";
  return [name, message].filter(Boolean).join(": ");
}

/**
 * Subscribe this device, or return why not. Never prompts: the caller must
 * have asked for permission first (the admin panel does, explicitly).
 */
export async function subscribePush() {
  if (!pushSupported()) return { ok: false, error: "unsupported" };
  if (!pushConfigured) return { ok: false, error: "not-configured" };
  if (typeof Notification !== "undefined" && Notification.permission !== "granted") {
    return { ok: false, error: "permission-denied" };
  }
  /* Charter B (B4): everything below this line talks to the browser, and the
     browser refuses in ways this function used to let escape as a THROWN
     error — `navigator.serviceWorker.ready` rejects when the worker never
     registered, `pushManager.getSubscription()` can reject, and
     `pushManager.subscribe()` rejects when permission is revoked between the
     check above and the call, when the push service is unreachable, or on iOS
     when the app is not installed.

     The contract written above this function has always been "subscribe this
     device, OR RETURN WHY NOT" — a rejection was a third answer no caller was
     written for. In NotifyPanel it left the button permanently disabled with
     the line stuck on "One moment…", which is the silent failure round 34
     existed to end. So every failure now comes back as a reason. A
     NotAllowedError is reported as "permission-denied" rather than a new code,
     because that is exactly what it is and the panel already has an accurate
     sentence for it. */
  try {
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(pushPublicKey),
      });
    }
    if (!sub) return { ok: false, error: "no-subscription" };
    return { ok: true, subscription: sub };
  } catch (err) {
    const detail = failureDetail(err);
    if (/^NotAllowedError/.test(detail)) {
      return { ok: false, error: "permission-denied", detail };
    }
    return { ok: false, error: "subscribe-failed", detail };
  }
}

export async function unsubscribePush() {
  if (!pushSupported()) return { ok: false, error: "unsupported" };
  /* Charter B (B4): same contract, same reason. This one matters more, because
     the caller uses the result to decide what to TELL the visitor — a thrown
     error left NotifyPanel's disable path with the button stuck and, worse,
     no way to distinguish "off in this browser" from "off for the sender".
     The endpoint is returned so the caller can still delete the row when the
     local unsubscribe succeeded. */
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (!sub) return { ok: true, error: null };
    const endpoint = sub.endpoint;
    await sub.unsubscribe();
    return { ok: true, error: null, endpoint };
  } catch (err) {
    return { ok: false, error: "unsubscribe-failed", detail: failureDetail(err) };
  }
}

/** A local toast through the service worker: proves the channel, no server. */
export async function showLocalTestNotification({ title, body }) {
  if (!pushSupported()) return { ok: false, error: "unsupported" };
  const reg = await navigator.serviceWorker.ready;
  await reg.showNotification(title, {
    body,
    icon: "/icon-192.png",
    badge: "/icon-192.png",
    tag: "omkar-test",
    data: { url: "/" },
  });
  return { ok: true, error: null };
}
