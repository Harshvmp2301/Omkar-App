import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ContactView from "../../src/components/ContactView.jsx";
import { translations } from "../../src/data/content.js";
import { submitForm } from "../../src/utils/submitForm.js";

/**
 * Round 81 P0 — the contact form, typed into and submitted.
 *
 * This is the site's only anonymous write surface, so it is the one flow where
 * a test must be able to say "the visitor did this, and THIS happened, and
 * nothing reached a real service". The submission boundary is mocked by module
 * (`../../src/utils/submitForm.js`), which is the seam the component itself
 * uses; the guards in `formGuard.js` are the real ones, running unmodified.
 *
 * TWO FINDINGS this file is built around, both discovered by probing rather
 * than assuming:
 *
 * 1. Round 82 FIXED the one Round 81 could only document. The textarea carried
 *    `required`, and happy-dom implements constraint validation exactly as
 *    browsers do: with the field completely EMPTY the submit event never fired,
 *    so `submit()` in ContactView never ran, and the site's own bilingual error
 *    line, its aria-invalid and its focus-move were unreachable for the most
 *    common mistake of all — the browser answered with its own English bubble
 *    instead. Round 81 could therefore only test the whitespace-only case
 *    (native `required` accepts `"   "`, while `requiredErrors()` trims it and
 *    flags it).
 *
 *    The attribute is now gone, `aria-required="true"` stays, and BOTH cases are
 *    tested below. `noValidate` on the <form> was the proposed fix and was
 *    rejected: it would also have switched off the native format check on
 *    `type="email"`, and formGuard.js validates no email format, so a malformed
 *    address would have reached the committee's inbox.
 *
 * 2. The velocity guard measures `Date.now()` against a mount timestamp, so it
 *    is tested with fake timers — `toFake: ["Date"]` only, because faking
 *    setTimeout as well would mean waiting three simulated seconds in real
 *    time. No test in this file sleeps.
 *
 * The mailto fallback is asserted by replacing `window.location` with a plain
 * recorder. That is deliberate: happy-dom would otherwise accept the
 * assignment and treat it as a navigation. The DECISION (which URL, which
 * message) is tested; actual browser navigation is not, and cannot be.
 */

const t = translations.en;

vi.mock("../../src/utils/submitForm.js", () => ({
  submitForm: vi.fn(),
  formEndpointConfigured: false,
}));

/** Advance the clock past the 3 s velocity guard without touching timers. */
const pastGuard = () => vi.setSystemTime(new Date("2026-11-03T10:00:05.000Z"));

function setup(props = {}) {
  const flash = vi.fn();
  vi.setSystemTime(new Date("2026-11-03T10:00:00.000Z"));
  const view = render(<ContactView t={t} lang="en" flash={flash} {...props} />);
  return { flash, ...view };
}

const messageField = () => screen.getByLabelText(t.messageLabel);
const sendButton = () => screen.getByRole("button", { name: t.sendMessage });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  submitForm.mockReset();
  submitForm.mockResolvedValue({ ok: true, saved: false, notified: false });
});

describe("round 81 — the contact form validates what the visitor types", () => {
  /* Round 82: this test could not exist before, and that was the finding. With
     `required` on the textarea, happy-dom blocked the submit event for a
     completely empty field exactly as a browser does, so the site's own
     validation never ran. It fails against the Round 81 source and passes
     against Round 82's — which is what makes it a regression test rather than a
     restatement of the code. */
  it("refuses a COMPLETELY EMPTY message in the site's own words, not the browser's", async () => {
    const user = userEvent.setup({ delay: null });
    const { flash } = setup();
    await user.type(screen.getByLabelText(t.fullName), "Asha");
    pastGuard();

    await user.click(sendButton());

    const field = messageField();
    // Nothing was typed into it at all.
    expect(field).toHaveValue("");
    expect(field).toHaveAttribute("aria-invalid", "true");
    expect(field).toHaveAttribute("aria-describedby", "ct-message-err");
    expect(field).toHaveFocus();
    expect(screen.getByText(t.messageRequired)).toBeInTheDocument();
    // and the message the visitor was told is the site's bilingual line
    expect(t.messageRequired).toBe("Please write a message first");
    expect(submitForm).not.toHaveBeenCalled();
    expect(flash).not.toHaveBeenCalled();
  });

  it("asks for the message in the DOM's own language, without the native one", () => {
    setup();
    const field = messageField();

    // `aria-required` is the promise to an assistive-technology user; `required`
    // is the browser's licence to intercept the submit event before the site's
    // validation can run. Round 82 keeps the first and drops the second.
    expect(field).toHaveAttribute("aria-required", "true");
    expect(field.hasAttribute("required")).toBe(false);
    // The form is deliberately NOT noValidate: the native format check on the
    // email input is still wanted, because formGuard.js validates no format.
    expect(field.closest("form").hasAttribute("novalidate")).toBe(false);
    expect(field.closest("form").querySelector('input[type="email"]')).not.toBeNull();
  });

  it("refuses a whitespace-only message, says why under the field, and moves focus to it", async () => {
    const user = userEvent.setup({ delay: null });
    const { flash } = setup();
    await user.type(messageField(), "    ");
    pastGuard();

    await user.click(sendButton());

    const field = messageField();
    expect(field).toHaveAttribute("aria-invalid", "true");
    expect(field).toHaveAttribute("aria-describedby", "ct-message-err");
    expect(field).toHaveFocus();
    expect(screen.getByText(t.messageRequired)).toBeInTheDocument();
    expect(submitForm).not.toHaveBeenCalled();
    expect(flash).not.toHaveBeenCalled();
  });

  it("clears the error the moment the visitor starts writing", async () => {
    const user = userEvent.setup({ delay: null });
    setup();
    await user.type(messageField(), "   ");
    pastGuard();
    await user.click(sendButton());
    expect(messageField()).toHaveAttribute("aria-invalid", "true");

    await user.type(messageField(), "namaste");

    expect(messageField()).not.toHaveAttribute("aria-invalid");
    expect(screen.queryByText(t.messageRequired)).toBeNull();
  });

  it("sends exactly once, with the payload the committee's inbox expects", async () => {
    const user = userEvent.setup({ delay: null });
    const { flash } = setup();
    await user.type(screen.getByLabelText(t.fullName), "Asha");
    await user.type(screen.getByLabelText(t.emailLabel), "asha@example.com");
    await user.type(screen.getByLabelText(t.subjectLabel), "About the December program");
    await user.type(messageField(), "Namaste, we would like to attend.");
    pastGuard();

    await user.click(sendButton());

    expect(submitForm).toHaveBeenCalledTimes(1);
    const arg = submitForm.mock.calls[0][0];
    expect(arg.form).toBe("contact");
    expect(arg.lang).toBe("en");
    expect(arg.payload).toMatchObject({
      name: "Asha",
      email: "asha@example.com",
      subject: "About the December program",
      message: "Namaste, we would like to attend.",
    });
    // The readable body is what lands in a mail client if the fallback fires.
    expect(arg.payload.body).toContain("Name: Asha");
    expect(arg.payload.body).toContain("Email: asha@example.com");
    expect(arg.payload.body).toContain("Namaste, we would like to attend.");
    expect(flash).toHaveBeenCalledWith(t.formSent);
  });

  it("empties the fields after a successful send, and only then", async () => {
    const user = userEvent.setup({ delay: null });
    setup();
    await user.type(screen.getByLabelText(t.fullName), "Asha");
    await user.type(messageField(), "Namaste.");
    pastGuard();
    await user.click(sendButton());

    expect(screen.getByLabelText(t.fullName)).toHaveValue("");
    expect(messageField()).toHaveValue("");
    expect(screen.getByLabelText(t.emailLabel)).toHaveValue("");
  });

  it("defaults the subject line when the visitor leaves it blank", async () => {
    const user = userEvent.setup({ delay: null });
    setup();
    await user.type(messageField(), "Namaste.");
    pastGuard();

    await user.click(sendButton());

    expect(submitForm.mock.calls[0][0].payload.subject).toBe("Website enquiry");
  });

  it("submits with the keyboard alone", async () => {
    const user = userEvent.setup({ delay: null });
    setup();
    await user.type(messageField(), "Namaste from the keyboard.");
    pastGuard();
    messageField().focus();

    // Enter inside a textarea inserts a newline; the keyboard path to submit
    // is the button, reached by Tab from the field.
    await user.tab();
    expect(sendButton()).toHaveFocus();
    await user.keyboard("{Enter}");

    expect(submitForm).toHaveBeenCalledTimes(1);
  });
});

describe("round 81 — the spam guards stand in front of the inbox", () => {
  it("discards a honeypot submission silently, showing the human success line", async () => {
    const user = userEvent.setup({ delay: null });
    const { flash } = setup();
    await user.type(messageField(), "Buy cheap watches now");
    // The honeypot is off-screen, untabbable and inside aria-hidden — a bot
    // that fills every input fills it. `hidden: true` reaches past the
    // accessibility tree the way a bot does not.
    await user.type(screen.getByLabelText("Company", { hidden: true }), "SEO Ltd");
    pastGuard();

    await user.click(sendButton());

    expect(submitForm).not.toHaveBeenCalled();
    expect(flash).toHaveBeenCalledWith(t.formSent);
    // The bot's text must not survive in the form either.
    expect(messageField()).toHaveValue("");
  });

  it("holds back a submission that arrived faster than a human could type", async () => {
    const user = userEvent.setup({ delay: null });
    const { flash } = setup();
    await user.type(messageField(), "Instant.");
    // No clock advance: still inside GUARD_MIN_MS of mount.

    await user.click(sendButton());

    expect(screen.getByRole("status")).toHaveTextContent(t.formWait);
    expect(submitForm).not.toHaveBeenCalled();
    expect(flash).not.toHaveBeenCalled();
    // The guard warns rather than discards: the message is still in the field.
    expect(messageField()).toHaveValue("Instant.");
  });

  it("lets the same visitor through once the wait is over", async () => {
    const user = userEvent.setup({ delay: null });
    setup();
    await user.type(messageField(), "Instant.");
    await user.click(sendButton());
    expect(submitForm).not.toHaveBeenCalled();

    pastGuard();
    await user.click(sendButton());

    expect(screen.queryByRole("status")).toBeNull();
    expect(submitForm).toHaveBeenCalledTimes(1);
  });
});

describe("round 81 — a message is never lost when delivery fails", () => {
  /** Record the mailto the fallback prepares, without navigating anywhere. */
  const recordLocation = () => {
    const rec = { href: "", hash: "", search: "" };
    vi.stubGlobal("location", rec);
    return rec;
  };

  it("prepares the visitor's own email client when nothing is configured", async () => {
    const user = userEvent.setup({ delay: null });
    submitForm.mockResolvedValue({ ok: false, reason: "no-endpoint" });
    const { flash } = setup();
    const loc = recordLocation();
    await user.type(screen.getByLabelText(t.fullName), "Asha");
    await user.type(messageField(), "Namaste.");
    pastGuard();

    await user.click(sendButton());

    expect(loc.href.startsWith(`mailto:${t.contactEmail}?subject=`)).toBe(true);
    expect(loc.href).toContain("subject=Website%20enquiry");
    expect(loc.href).toContain(encodeURIComponent("Name: Asha"));
    expect(flash).toHaveBeenCalledWith(t.emailPrepared);
  });

  it("says plainly that sending failed when a real destination was down", async () => {
    const user = userEvent.setup({ delay: null });
    submitForm.mockResolvedValue({ ok: false, reason: "network" });
    const { flash } = setup();
    const loc = recordLocation();
    await user.type(messageField(), "Namaste.");
    pastGuard();

    await user.click(sendButton());

    expect(loc.href.startsWith("mailto:")).toBe(true);
    expect(flash).toHaveBeenCalledWith(t.formFailed);
    // The words are different on purpose: "we prepared an email" is not the
    // same sentence as "sending failed", and a visitor must be able to tell.
    expect(flash).not.toHaveBeenCalledWith(t.emailPrepared);
  });

  it("keeps what the visitor wrote when delivery failed", async () => {
    const user = userEvent.setup({ delay: null });
    submitForm.mockResolvedValue({ ok: false, reason: "network" });
    setup();
    recordLocation();
    await user.type(messageField(), "Please do not lose this.");
    pastGuard();

    await user.click(sendButton());

    expect(messageField()).toHaveValue("Please do not lose this.");
  });
});
