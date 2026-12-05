import { useCallback, useEffect, useState, useRef } from "react";
import { Bell, BellOff, X } from "lucide-react";
import useFocusTrap from "../hooks/useFocusTrap.js";
import {
  failureDetail,
  getPushSubscription,
  isInstalled,
  isIos,
  pushConfigured,
  pushSupported,
  subscribePush,
  unsubscribePush,
} from "../utils/push.js";
import { deletePushSubscription, savePushSubscription } from "../utils/supabase.js";

/**
 * The bell's panel — the one and only door to notifications (round 34).
 *
 * The owner's ruling: no separate tab. The gold bell in the header opens
 * this panel; everything the Alerts tab carried lives here instead — what
 * will arrive, the installed-app gate, enable/disable, and the promise that
 * a visitor merely browsing is never popped at (the quiet line under the
 * header tells them, in the tab).
 *
 * Round 34 also ends the blind failure: if storing the device ever fails
 * again, the note carries the database's own words (reason + detail), so
 * the next person to read it — owner or builder — knows the seam at once.
 */
export default function NotifyPanel({ t, open, onClose }) {
  const panelRef = useRef(null);
  useFocusTrap(panelRef, open, { onEscape: onClose });

  const [device, setDevice] = useState(null); // { supported, permission, endpoint }
  const [installed] = useState(() => isInstalled());
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState("");

  const readDevice = useCallback(async () => {
    const supported = pushSupported();
    const sub = supported ? await getPushSubscription().catch(() => null) : null;
    return {
      supported,
      permission: typeof Notification !== "undefined" ? Notification.permission : "",
      endpoint: sub ? sub.endpoint : "",
    };
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    let alive = true;
    readDevice().then((snap) => {
      if (alive) setDevice(snap);
    });
    return () => {
      alive = false;
    };
  }, [open, readDevice]);

  if (!open) return null;

  const on = Boolean(device && device.endpoint);

  /* Charter B (B4): one place that turns a reason into the visitor's sentence,
     so the two branches of this panel cannot drift apart about what a code
     means. "permission-denied" keeps its own accurate line, a browser that
     cannot do push at all keeps the line that says so, and anything else — a
     subscription the browser refused, a worker that never became ready — gets
     the new sentence with the browser's own words appended. */
  const noteFor = (res) => {
    if (res.error === "permission-denied") return t.permissionDenied;
    if (res.error === "unsupported" || res.error === "not-configured") return t.alertsUnsupported;
    const why = res.detail || res.error || "";
    return `${t.alertsEnableFail}${why ? ` (${why})` : ""}`;
  };

  const enable = async () => {
    setBusy("on");
    setNote("");
    try {
      // The permission ask is a user-visible prompt, so it happens here, inside
      // the click — subscribePush itself never prompts.
      if (typeof Notification !== "undefined" && Notification.permission === "default") {
        await Notification.requestPermission();
      }
      const res = await subscribePush();
      if (!res.ok) {
        setNote(noteFor(res));
        return;
      }
      const json = res.subscription.toJSON();
      const saved = await savePushSubscription({
        endpoint: json.endpoint,
        p256dh: json.keys ? json.keys.p256dh : "",
        auth: json.keys ? json.keys.auth : "",
      });
      const snap = await readDevice().catch(() => null);
      // Only a real snapshot replaces the state: if re-reading the device
      // fails, keeping what was there beats blanking the panel, because
      // `device === null` renders nothing at all and the visitor would watch
      // the button disappear mid-recovery.
      if (snap) setDevice(snap);
      // Round 35: tell the header's bell to re-read its state (ringing bell).
      window.dispatchEvent(new Event("omkar:pushchange"));
      // Round 37: success needs no sentence — the state line flipping to
      // "Notifications are on for this device" is the done. Failures keep the
      // database's own words (testing phase and forever after).
      setNote(
        saved.ok
          ? ""
          : `${t.alertsStoreFail} (${saved.reason}${saved.detail ? `: ${saved.detail}` : ""})`
      );
    } catch (err) {
      /* Charter B (B4): the branch that did not exist. subscribePush now
         returns a reason instead of throwing, so what lands here is genuinely
         unexpected — a rejected Notification.requestPermission(), a failure
         inside readDevice, or anything a future edit adds to this body.

         It exists because the alternative was measured rather than imagined:
         the promise rejected out of an async onClick, `busy` never cleared,
         the button stayed disabled for the rest of the session, and the only
         thing on screen was "One moment…" — a line that says "working"
         forever, in the one panel whose founding promise (round 34, restated
         at the foot of this file) is that a failure must never be silent
         again. */
      const why = failureDetail(err);
      setNote(`${t.alertsEnableFail}${why ? ` (${why})` : ""}`);
    } finally {
      /* Every path releases the button — the ones that succeeded, the ones
         that returned early with a reason, and the ones that threw. This one
         line is why the panel can no longer lock itself, and it is why the
         visitor can always try again. */
      setBusy("");
    }
  };

  const disable = async () => {
    setBusy("off");
    setNote("");
    try {
      const endpoint = device ? device.endpoint : "";
      const local = await unsubscribePush();
      /* Charter B (B4): "off" is TWO facts, and they are no longer collapsed
         into one. Unsubscribing in the browser stops THIS DEVICE receiving;
         deleting the row stops the SENDER trying. Only the second could fail
         invisibly, because the button flips back to Enable either way — so its
         result is read instead of discarded, and a failure says so rather than
         implying the database agreed.

         The first is reported too, and separately: a browser that would not
         unsubscribe is not off, whatever the row says, and reporting that as
         success would be the same lie from the other direction.

         What is deliberately NOT changed: the row is left for the sender to
         purge when it next gets a 404/410 back from a dead endpoint. That
         self-healing path is why a failed delete is recoverable rather than
         permanent, and it is what makes "try once more" in the note true. */
      const removed = endpoint
        ? await deletePushSubscription(endpoint).catch((err) => ({
            /* deletePushSubscription is already fully guarded and returns a
               reason rather than throwing, so this is belt to its braces — but
               if it ever did throw, the honest sentence is the removal one,
               not "the browser would not switch notifications off". The
               browser's half already succeeded by this point, and saying
               otherwise would misreport which of the two facts failed. */
            ok: false,
            reason: "threw",
            detail: failureDetail(err),
          }))
        : { ok: true };
      const snap = await readDevice().catch(() => null);
      if (snap) setDevice(snap);
      // Round 37: the button flipping back to Enable is the whole sentence —
      // unless something failed, in which case silence would be a lie.
      if (!local.ok) {
        const why = local.detail || local.error || "";
        setNote(`${t.alertsDisableFail}${why ? ` (${why})` : ""}`);
      } else if (!removed.ok) {
        setNote(
          `${t.alertsRemoveFail} (${removed.reason}${removed.detail ? `: ${removed.detail}` : ""})`
        );
      } else {
        setNote("");
      }
    } catch (err) {
      const why = failureDetail(err);
      setNote(`${t.alertsDisableFail}${why ? ` (${why})` : ""}`);
    } finally {
      setBusy("");
    }
  };

  return (
    <div className="notify-scrim" onClick={onClose}>
      <section
        className="notify-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="notify-title"
        ref={panelRef}
        onClick={(e) => e.stopPropagation()}
      >
        <button type="button" className="notify-close" onClick={onClose} aria-label={t.closeNotify}>
          <X size={16} aria-hidden="true" />
        </button>
        <h2 id="notify-title" className="section-title display">
          {t.alertsTitle}
        </h2>

        {/* Round 37, the owner's surgery: the panel is now the state line and
            the button — nothing else. Round 40, at full launch, the last
            testing-phase furniture leaves too: the push-receipt line and
            its cache read are gone. What remains beside title, state line
            and button is only the failure note, which carries the
            database's own words — that one stays forever, because a
            failure must never be silent again. */}
        <div className="alerts-box">
          {device === null ? null : !device.supported || !pushConfigured ? (
            <p className="alerts-note">
              {/* Round 50: on iOS the generic "cannot receive push" line is
                  true but useless. In a tab, the iPhone owner needs the
                  home-screen route (Share → Add to Home Screen, then the bell
                  again); installed but still unsupported means the iOS itself
                  is older than 16.4. Same panel surgery as round 37: this is
                  the state line, nothing new is added to the panel. */}
              {isIos()
                ? installed
                  ? t.alertsIosOld
                  : t.alertsIosInstallHint
                : t.alertsUnsupported}
            </p>
          ) : on ? (
            <>
              <p className="alerts-note">{t.alertsStatusOn}</p>
              {/* Round 40: Enable and Disable wear the very same button —
                  same size, same shape, same weight — at the owner's
                  request; the smaller quiet pill made Disable look like a
                  lesser citizen of the panel. */}
              <button
                type="button"
                className="btn-primary"
                onClick={disable}
                disabled={busy !== ""}
              >
                <BellOff size={16} aria-hidden="true" /> {t.alertsDisable}
              </button>
            </>
          ) : installed ? (
            <button type="button" className="btn-primary" onClick={enable} disabled={busy !== ""}>
              <Bell size={16} aria-hidden="true" /> {t.alertsEnable}
            </button>
          ) : (
            <p className="alerts-note">{t.alertsInstallHint}</p>
          )}
          {busy === "on" ? <p className="alerts-note">{t.alertsBusy}</p> : null}
          {note ? (
            <p className="alerts-note" role="status">
              {note}
            </p>
          ) : null}
          {/* Round 40, full launch: the testing-phase receipt line is gone
              from the panel, exactly as promised when it was added — the
              push works, so the witness stands down. What remains is the
              title, the state line, and one uniform button. */}
        </div>
      </section>
    </div>
  );
}
