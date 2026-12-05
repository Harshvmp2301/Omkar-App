import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { feedPush } from "../src/utils/push-text.js";
import { translations } from "../src/data/content.js";

/* Charter A Phase 2 — the four deferred defects the owner authorised
   individually (items 2, 9, 11 and 12). The other eight were declined and are
   untouched; tests/item-11 lives in tests/repo-hygiene.test.js because that is
   where the ignore rules are already parsed.

   Item 11 → tests/repo-hygiene.test.js
   Items 2, 9, 12 → this file.

   WHY MOST OF THIS IS SOURCE-TEXT ASSERTIONS: `supabase/functions/push-send/
   index.ts` is TypeScript written for the Deno runtime and imports from a
   relative path outside the bundle. vitest cannot import it, and there is no
   TypeScript or Deno checker in this sandbox. So the sender is asserted the way
   this repository already asserts it — by reading its source — with one
   exception: item 2's guard parses brace nesting rather than matching strings,
   because "the word try appears somewhere near pollFeed" is not the invariant.
   The invariant is that the call is INSIDE the try. */

/* CRLF folded to LF on read, the house pattern (navigation-guards.test.js:99).
   Without it a `core.autocrlf=true` checkout breaks every assertion that
   spans a line boundary - and a fence-delimited block regex then matches
   nothing at all, which is how one test in this phase came to fail on the
   owner's machine and in a CRLF tree here. */
const read = (p) =>
  readFileSync(new URL(`../${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const sender = read("supabase/functions/push-send/index.ts");
const readme = read("config/README.md");

/* ------------------------------------------------------------------ *
 * Brace-aware block scanner.
 *
 * Returns the stack of enclosing block kinds at each offset, so a call site can
 * be proven to sit inside a try rather than merely after one. Tokens are matched
 * longest-first: `try {` before a bare `{`, or every try would look like an
 * ordinary block.
 * ------------------------------------------------------------------ */
const BLOCK = /\btry\s*\{|\bcatch\b[^{}]*\{|\bfinally\s*\{|\{|\}/g;

function enclosingStack(src, offset) {
  const stack = [];
  BLOCK.lastIndex = 0;
  let m;
  while ((m = BLOCK.exec(src)) !== null) {
    if (m.index >= offset) break;
    const t = m[0];
    if (t === "}") stack.pop();
    else if (t.startsWith("try")) stack.push("try");
    else if (t.startsWith("catch")) stack.push("catch");
    else if (t.startsWith("finally")) stack.push("finally");
    else stack.push("block");
  }
  return stack;
}

/** The body of the block opened at `braceIndex`, by counting braces. */
function blockBody(src, braceIndex) {
  let depth = 0;
  for (let i = braceIndex; i < src.length; i += 1) {
    if (src[i] === "{") depth += 1;
    else if (src[i] === "}") {
      depth -= 1;
      if (depth === 0) return src.slice(braceIndex + 1, i);
    }
  }
  return "";
}

/** Every offset where `pollFeed` is CALLED (not defined). */
function pollFeedCallSites(src) {
  const out = [];
  const re = /pollFeed\s*\(/g;
  let m;
  while ((m = re.exec(src)) !== null) {
    // Look back past whitespace for `function`, which marks the definition.
    const before = src.slice(0, m.index).trimEnd();
    if (!/\bfunction$/.test(before)) out.push(m.index);
  }
  return out;
}

describe("deferred defect 2 — a feed outage can no longer abort delivery", () => {
  const calls = pollFeedCallSites(sender);

  it("polls both kinds through ONE guarded call site, not two bare ones", () => {
    // Exactly one call, looping over both kinds. That shape is the point: with
    // two separate calls it is possible to wrap one and forget the other, and
    // the unwrapped one restores the whole defect. One site inside a loop cannot
    // be half-fixed.
    expect(calls).toHaveLength(1);
    expect(sender).toContain("pollFeed(kind)");
    expect(sender).toContain('for (const kind of ["blog", "video"] as const)');
    // Neither kind is dropped, and neither is hardcoded at the call site.
    expect(sender).not.toMatch(/pollFeed\(\s*["'](blog|video)["']\s*\)/);
  });

  it("has every single call site lexically inside a try block", () => {
    // The invariant that actually matters. A `try` anywhere in the file proves
    // nothing; an unwrapped call is exactly the defect being fixed.
    const unguarded = calls.filter(
      (at) => !enclosingStack(sender, at).includes("try")
    );
    expect(unguarded, `pollFeed called outside a try at offsets ${unguarded}`).toEqual([]);
  });

  it("has no catch that rethrows, which would restore the old behaviour", () => {
    // A `catch (e) { …; throw e }` wrapper looks like a fix and behaves like the
    // defect. Find every catch body and require none of them throws.
    const rethrowing = [];
    const re = /\bcatch\b[^{}]*\{/g;
    let m;
    while ((m = re.exec(sender)) !== null) {
      const open = m.index + m[0].length - 1;
      if (/\bthrow\b/.test(blockBody(sender, open))) rethrowing.push(m.index);
    }
    expect(rethrowing, `catch blocks that rethrow at ${rethrowing}`).toEqual([]);
  });

  it("records which feed failed, in both languages of operator and machine", () => {
    expect(sender).toContain("const feedErrors: string[] = [];");
    expect(sender).toContain("feedErrors.push(`${kind}: ${feedErrorMessage(e)}`);");
    // Reported in the reply, not swallowed: an operator has to be able to see it.
    expect(sender).toMatch(/return json\(\{[\s\S]*?\bfeedErrors,[\s\S]*?\}\);/);
  });

  it("extracts a real message instead of printing [object Object]", () => {
    // A Supabase error is an object with .message; String(e) on it is useless,
    // and useless diagnostics are how this project lost two months of push.
    expect(sender).toContain("function feedErrorMessage(e: unknown): string {");
    expect(sender).toContain("String(message || e).slice(0, 120)");
  });

  it("polls before the drain, and the drain still follows unconditionally", () => {
    // The order is unchanged on purpose — what changed is that the order no
    // longer matters, because the poll cannot abort the run.
    const iPoll = sender.indexOf("const feedErrors");
    const iDrain = sender.indexOf("const weekAgo");
    // lastIndexOf, not indexOf: the handler has earlier `return json({ error …})`
    // refusals (401 unauthorized, 500 missing VAPID keys) which match first and
    // sit ABOVE the poll, so indexOf would compare against the wrong statement.
    const iReturn = sender.lastIndexOf("return json({");
    expect(iPoll).toBeGreaterThan(-1);
    expect(iDrain).toBeGreaterThan(iPoll);
    expect(iReturn).toBeGreaterThan(iDrain);
    // Nothing between the poll and the drain may bail out of the handler.
    const between = sender.slice(iPoll, iDrain);
    expect(between).not.toMatch(/return json\(/);
    expect(between).not.toMatch(/\bthrow\b/);
  });

  it("keeps the property that makes skipping a poll safe", () => {
    // The whole argument rests on the cursor advancing only after the inserts
    // succeed. If that ever moves, the try/catch becomes a data-loss bug.
    const fn = sender.slice(sender.indexOf("async function pollFeed"));
    const iInsert = fn.indexOf('.from("push_outbox").insert(');
    /* Whitespace-tolerant on purpose. An earlier version of this assertion
       matched `.from("push_feed_state")\n    .update(` — exact newline and
       indentation — so a mutation that inserted a ONE-LINE advance before the
       loop was invisible to it and the test reported the safety property as
       intact while it was broken. Match the statement, not its layout.
       `.update(` and not `.insert(`: pollFeed legitimately inserts a first-run
       seed row into push_feed_state before anything else. */
    const advance = /\.from\("push_feed_state"\)\s*\.update\(/.exec(fn);
    const iAdvance = advance ? advance.index : -1;
    expect(iInsert).toBeGreaterThan(-1);
    expect(iAdvance, "no push_feed_state update found in pollFeed").toBeGreaterThan(-1);
    expect(iAdvance).toBeGreaterThan(iInsert);
    // And there must be exactly one such advance — two cursors is a bug too.
    expect(fn.match(/\.from\("push_feed_state"\)\s*\.update\(/g)).toHaveLength(1);
    // A dedupe duplicate is tolerated, anything else still surfaces.
    expect(fn).toContain('if (error && !/duplicate/i.test(error.message)) throw error;');
  });
});

describe("deferred defect 12 — a blog post is no longer announced as a video", () => {
  it("words the blog kind as a post, in both languages", () => {
    const push = feedPush("blog", "Ugadi celebrations");
    expect(push.body_en).toBe("New post: Ugadi celebrations");
    expect(push.body_kn).toBe("ಹೊಸ ಲೇಖನ: Ugadi celebrations");
  });

  it("leaves the video wording byte-identical, because the in-tab strip pins it", () => {
    // tests/push-text.test.js asserts this equals translations.*.remindVideo.
    // Asserting the derivation rather than a literal means the two can never
    // drift apart through this file.
    const t = "Naadamrutha 2026";
    expect(feedPush("video", t).body_en).toBe(
      translations.en.remindVideo.replaceAll("{title}", t)
    );
    expect(feedPush("video", t).body_kn).toBe(
      translations.kn.remindVideo.replaceAll("{title}", t)
    );
  });

  it("gives the two kinds genuinely different text", () => {
    expect(feedPush("blog", "X").body_en).not.toBe(feedPush("video", "X").body_en);
    expect(feedPush("blog", "X").body_kn).not.toBe(feedPush("video", "X").body_kn);
    // And the site name is not what varies.
    expect(feedPush("blog", "X").title_en).toBe(feedPush("video", "X").title_en);
  });

  it("falls back to the video wording for an unknown kind rather than throwing", () => {
    // Documented decision: this runs inside the sender, where a throw costs the
    // announcement entirely.
    for (const kind of [undefined, "", "event", null]) {
      expect(() => feedPush(kind, "T")).not.toThrow();
      expect(feedPush(kind, "T").body_en).toBe("New video: T");
    }
  });

  it("is reached with the row's actual kind by the sender", () => {
    // The fix is worthless if the caller passes a constant. It passes the
    // poll's own kind, which is what pollFeed(kind) received.
    expect(sender).toContain("const bodies = feedPush(kind, item.title);");
    expect(sender).not.toMatch(/feedPush\(\s*["']video["']/);
  });

  it("no longer carries the comment that contradicted the caller", () => {
    const text = read("src/utils/push-text.js");
    expect(text).not.toContain("round 70 retired the blog half");
  });
});

describe("deferred defect 9 — the runbook says how to read a token back", () => {
  it("has the subsection, and states why it is needed", () => {
    expect(readme).toContain("#### Reading the token back");
    // The reason the technique is non-obvious: one half is write-only.
    expect(readme).toMatch(/CRON_TOKEN` is\s*\n?\s*\*\*write-only\*\*/);
    expect(readme).toContain("`cron.job.command`");
    expect(readme).toContain("in plaintext");
  });

  it("gives a fingerprint query that returns length and digest, not the value", () => {
    expect(readme).toContain("left(md5(t.token), 8) as token_fingerprint");
    expect(readme).toContain("length(t.token)");
    expect(readme).toContain("candidate_fingerprint");
    // Written for the command shape the same section tells you to schedule.
    expect(readme).toContain("x-cron-token");
  });

  it("never tells the reader to select the command itself", () => {
    // The one instruction that would put a live secret in a result grid, in
    // query history, and in a screenshot. It is named in the prose as the wrong
    // thing to run, so the assertion is that it never appears as SQL to copy.
    const sqlBlocks = [...readme.matchAll(/```sql\n([\s\S]*?)```/g)].map((m) => m[1]);
    expect(sqlBlocks.length).toBeGreaterThan(0);
    const offenders = sqlBlocks.filter((b) =>
      /select\s+command\b/i.test(b) || /select\s+\*\s+from\s+cron\.job\b/i.test(b)
    );
    expect(offenders).toEqual([]);
    // And the prose does warn about it, so the omission is deliberate.
    // Without the leading "the": the sentence wraps across a line break there,
    // and a contiguous-substring assertion must not depend on prose layout.
    expect(readme).toContain("wrong thing to run");
  });

  it("is honest about the technique's limits", () => {
    expect(readme).toContain("md5` is not a secure hash");
    expect(readme).toContain("cannot tell you");
    // A lost token with no candidate still has to be rotated, not recovered.
    expect(readme).toContain("rotated rather than recovered");
  });

  it("no longer calls defect 2 unfixed", () => {
    // Leaving "Unfixed; reported" in a runbook after fixing it is its own
    // defect: the next reader would go looking for a bug that is gone.
    expect(readme).not.toContain("Unfixed; reported");
    expect(readme).toContain("**`feedErrors`**");
  });
});
