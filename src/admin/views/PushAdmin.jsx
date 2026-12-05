import { useCallback, useEffect, useState } from "react";
import { Bell, BellOff, ClipboardCopy, Send } from "lucide-react";
import { AdminError, AdminLoading } from "../ui.jsx";
import {
  getPushSubscription,
  pushConfigured,
  pushSupported,
  showLocalTestNotification,
  subscribePush,
  unsubscribePush,
} from "../../utils/push.js";
import { deletePushSubscription, savePushSubscription } from "../../utils/supabase.js";

/**
 * The push panel: where a device is made reachable, and where the whole
 * notification path is tested from the owner's own hardware.
 *
 * "Send test notification" needs no keys and no server — it asks the service
 * worker already running on this device to show a notification, which proves
 * the channel end to end on the only hardware that matters. The enable /
 * copy / disable trio is the real-push path: subscribe with the VAPID key
 * from Vercel, store the subscription in Supabase, and hand the JSON to
 * tools/send-test-push.mjs on the owner's machine.
 */
export default function PushAdmin({ getSupabase }) {
  const [state, setState] = useState(null); // { supported, permission, endpoint }
  const [customEn, setCustomEn] = useState("");
  const [customKn, setCustomKn] = useState("");
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [subJson, setSubJson] = useState("");

  // A pure read: it returns the snapshot and sets no state, so the effect
  // below can setState inside a .then() — the same shape the other views use
  // to keep synchronous state writes out of effect bodies.
  const readDevice = useCallback(async () => {
    const supported = pushSupported();
    const sub = supported ? await getPushSubscription().catch(() => null) : null;
    return {
      supported,
      permission: typeof Notification !== "undefined" ? Notification.permission : "",
      endpoint: sub ? sub.endpoint : "",
      json: sub ? JSON.stringify(sub.toJSON(), null, 2) : "",
    };
  }, []);

  const refresh = useCallback(
    () => readDevice().then((snap) => {
      setState({ supported: snap.supported, permission: snap.permission, endpoint: snap.endpoint });
      if (snap.json) setSubJson(snap.json);
    }),
    [readDevice]
  );

  useEffect(() => {
    refresh();
  }, [refresh]);

  const run = (name, fn) => async () => {
    setBusy(name);
    setError("");
    setNote("");
    try {
      await fn();
    } catch (err) {
      setError(String((err && err.message) || err));
    }
    setBusy("");
    refresh();
  };

  const enable = run("enable", async () => {
    if (typeof Notification === "undefined") throw new Error("This browser has no Notification API.");
    const permission = await Notification.requestPermission();
    if (permission !== "granted") throw new Error(`Permission was ${permission}.`);
    const res = await subscribePush();
    if (!res.ok) {
      if (res.error === "not-configured") {
        throw new Error("No VAPID public key yet: set VITE_PUSH_VAPID_PUBLIC_KEY in Vercel and redeploy.");
      }
      /* Charter B (B4) knock-on: subscribePush now returns a reason instead of
         throwing, which is what lets the bell panel recover — but this line
         used to inherit the browser's own exception text for free. `detail`
         carries that text back, so an admin still sees "NotAllowedError: …"
         rather than the vaguer code alone. No behaviour change beyond the
         message. */
      throw new Error(`Subscribe said ${res.error}${res.detail ? ` (${res.detail})` : ""}.`);
    }
    const json = res.subscription.toJSON();
    const saved = await savePushSubscription({
      endpoint: json.endpoint,
      p256dh: json.keys.p256dh,
      auth: json.keys.auth,
    });
    setSubJson(JSON.stringify(json, null, 2));
    if (!saved.ok) {
      throw new Error(
        `Subscribed, but storing failed (${saved.reason}${saved.detail ? `: ${saved.detail}` : ""}). ` +
        "Apply supabase/migrations/0004_push_and_hardening.sql if the table is missing."
      );
    }
    setNote("This device is subscribed and stored. The sender can reach it now.");
  });

  const test = run("test", async () => {
    const res = await showLocalTestNotification({
      title: "Omkar Samithi",
      body: "Test notification — the channel works on this device.",
    });
    if (!res.ok) throw new Error(`The service worker said ${res.error}.`);
    setNote("Asked this device's service worker to show a notification. Look up.");
  });

  const copy = run("copy", async () => {
    const sub = await getPushSubscription();
    if (!sub) throw new Error("No subscription on this device yet — enable push first.");
    const text = JSON.stringify(sub.toJSON());
    setSubJson(JSON.stringify(sub.toJSON(), null, 2));
    await navigator.clipboard.writeText(text);
    setNote("Subscription JSON copied. Paste it into subscription.json beside the sender script.");
  });

  const disable = run("disable", async () => {
    const sub = await getPushSubscription();
    const res = await unsubscribePush();
    if (!res.ok)
      throw new Error(
        `Unsubscribe said ${res.error}${res.detail ? ` (${res.detail})` : ""}.`
      );
    if (sub) await deletePushSubscription(sub.endpoint);
    setSubJson("");
    setNote("This device will no longer receive push.");
  });

  /* Round 33: the owner's own megaphone. The message is queued in the
     database (rpc push_custom — only a signed-in session may call it) and
     the edge function is asked to deliver it immediately, so "Send" means
     sent, not "sent whenever the cron next wakes". */
  const sendCustom = run("custom", async () => {
    if (!customEn.trim() || !customKn.trim()) {
      throw new Error("Write the message in both languages first.");
    }
    const supabase = await getSupabase();
    if (!supabase) throw new Error("No session — sign in again.");
    const { error: rpcErr } = await supabase.rpc("push_custom", {
      body_en: customEn.trim(),
      body_kn: customKn.trim(),
    });
    if (rpcErr) {
      throw new Error(
        `Queueing failed: ${rpcErr.message}. Apply supabase/migrations/0004_push_and_hardening.sql if the outbox is missing.`
      );
    }
    /* Round 35: the sender's answer is the truth, not a courtesy. The old
       line said "Sent — every subscribed device has it now" before reading
       the reply at all, so a phone that refused (or a key pair mismatch
       between Vercel's public key and the function's private key) looked
       exactly like success. Now the note carries the sender's own counts,
       and a fingerprint of the key the sender signed with, compared with
       the key this site subscribed with — two different pairs is the one
       failure no phone can ever report. */
    /* Round 36: two ways to reach the sender. supabase-js's invoke()
       decorates the request with extra headers (apikey, x-client-info);
       if a browser or a proxy ever chokes on that preflight again — the
       "Failed to send a request to the Edge Function" family — the plain
       fetch below retries with only the two headers any CORS allow-list
       on this function already names. The queue row exists either way;
       this is only about the delivery ask. */
    let d = null;
    let fnErr = null;
    try {
      const res = await supabase.functions.invoke("push-send");
      fnErr = res.error || null;
      d = res.data || null;
    } catch (err) {
      fnErr = err;
    }
    if (fnErr || !d) {
      const { data: sess } = await supabase.auth.getSession();
      const tok = sess && sess.session ? sess.session.access_token : "";
      const base = String(import.meta.env.VITE_SUPABASE_URL || "").replace(/\/+$/, "");
      const r = await fetch(`${base}/functions/v1/push-send`, {
        method: "POST",
        headers: { authorization: `Bearer ${tok}`, "content-type": "application/json" },
        body: "{}",
      });
      if (!r.ok) {
        throw new Error(
          `Queued, but the sender answered HTTP ${r.status}: ${(await r.text()).slice(0, 140)}`
        );
      }
      d = await r.json();
    }
    const siteKey = String(import.meta.env.VITE_PUSH_VAPID_PUBLIC_KEY || "").trim();
    const senderKey = String(d.senderKey || "");
    const mismatch = Boolean(senderKey && siteKey && !siteKey.startsWith(senderKey));
    setCustomEn("");
    setCustomKn("");
    if (!d.subscriptions) {
      setNote(
        "Queued. No device is subscribed yet — enable notifications on the phone first, then send again."
      );
    } else if (mismatch) {
      setNote(
        `The sender signed with a key (${senderKey}…) that is NOT the pair of the public key this site subscribes with (${siteKey.slice(0, 12)}…). ` +
        "Every delivery fails while those disagree. Redo the key steps: one fresh pair, public into Vercel, private into the function secrets, redeploy both."
      );
    } else if (d.failed) {
      setNote(
        `Attempted ${d.subscriptions} device(s): ${d.delivered} accepted, ${d.failed} refused (${(d.errors || []).join(", ") || "no detail"}). ` +
        "A refused device usually holds an expired subscription — disable and enable notifications there once. " +
        "Devices with the site open right now read it in the tab instead of ringing."
      );
    } else {
      setNote(
        `Sent — ${d.delivered} of ${d.subscriptions} subscribed device(s) accepted it. ` +
        "A device with the site open in front of it was told in the tab, not rung; close the app there to hear the ring."
      );
    }
  });

  if (!state) return <AdminLoading label="Reading this device's push state…" />;

  return (
    <div className="admin-push">
      <p className="admin-muted">
        {state.supported
          ? `This device: push supported · permission ${state.permission || "not asked"} · ` +
            (state.endpoint ? "subscribed." : "not subscribed.")
          : "This browser cannot do Web Push."}
        {" "}
        {pushConfigured
          ? "VAPID public key: configured."
          : "VAPID public key: not configured yet (VITE_PUSH_VAPID_PUBLIC_KEY in Vercel)."}
      </p>

      <div className="admin-filters">
        <button className="admin-btn" onClick={test} disabled={busy !== "" || !state.supported}>
          <Send size={14} aria-hidden="true" /> Send test notification to this device
        </button>
        {state.endpoint ? (
          <>
            <button className="admin-btn" onClick={copy} disabled={busy !== ""}>
              <ClipboardCopy size={14} aria-hidden="true" /> Copy subscription JSON
            </button>
            <button className="admin-btn" onClick={disable} disabled={busy !== ""}>
              <BellOff size={14} aria-hidden="true" /> Disable push on this device
            </button>
          </>
        ) : (
          <button className="admin-btn" onClick={enable} disabled={busy !== "" || !state.supported}>
            <Bell size={14} aria-hidden="true" /> Enable push on this device
          </button>
        )}
      </div>

      {busy ? <AdminLoading label="Working…" /> : null}
      {error ? <AdminError>{error}</AdminError> : null}
      {note ? <p className="admin-muted">{note}</p> : null}

      <section className="admin-tile" aria-label="Custom notification">
        <h3>Write a notification for everyone</h3>
        <p className="admin-muted">
          For a gathering, an appeal, awareness — anything the Samithi wants to
          say. It goes to every device that enabled notifications, in the
          language each device reads.
        </p>
        <label className="admin-field">
          <span>Message (English)</span>
          <textarea
            className="admin-input admin-textarea"
            rows={3}
            value={customEn}
            onChange={(e) => setCustomEn(e.target.value)}
          />
        </label>
        <label className="admin-field">
          <span>Message (Kannada)</span>
          <textarea
            className="admin-input admin-textarea"
            rows={3}
            lang="kn"
            value={customKn}
            onChange={(e) => setCustomKn(e.target.value)}
          />
        </label>
        <button className="admin-btn" onClick={sendCustom} disabled={busy !== ""}>
          <Send size={14} aria-hidden="true" /> Send to everyone
        </button>
      </section>

      {subJson ? (
        <details className="admin-sub-wrap">
          <summary className="admin-muted">Subscription JSON (for tools/send-test-push.mjs)</summary>
          <pre className="admin-sub">{subJson}</pre>
        </details>
      ) : null}
    </div>
  );
}
