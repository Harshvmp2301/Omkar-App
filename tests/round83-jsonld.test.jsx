import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import EventsView from "../src/components/EventsView.jsx";
import { eventSchemaOrg, jsonLdText } from "../src/utils/events.js";
import { translations } from "../src/data/content.js";

/**
 * Round 83 — what a dashboard-typed program title can do to a JSON-LD block.
 *
 * The structured data rides in `<script type="application/ld+json">`, written
 * with dangerouslySetInnerHTML. An HTML parser ends a script element at the
 * first `</script` it meets and does not care that those characters sit inside
 * a JSON string, and `JSON.stringify` escapes quotes and backslashes but not
 * `<`. `name` and `location.name` come straight off an event row, which is free
 * text somebody types in the dashboard — so a title can close the block early
 * and have the remainder parsed as markup.
 *
 * Scope, stated honestly: the CSP in vercel.json has no `'unsafe-inline'` in
 * script-src, so an injected `<script>` tag and any inline event handler are
 * already blocked. What is NOT blocked is a `<meta http-equiv="refresh">`
 * redirect and a corrupted document. That is what these tests pin.
 *
 * Nothing here greps the source. Each assertion renders or serialises and looks
 * at the result.
 */

/** A title that closes the data block and injects a redirect. */
const HOSTILE = 'Sri Anjaneya Pooje</script><meta http-equiv="refresh" content="0;url=https://evil.example">';

const BENIGN = {
  id: "e3",
  title: "Sri Anjaneya Pooje",
  date: "2026-12-18",
  day: "18",
  mon: "DEC",
  guest: "",
  venue: "Sri Krishna Temple, Darsait, Muscat",
  time: "",
};

/** The same extraction round 79 uses, so both tests judge one contract. */
const blocksIn = (markup) => [
  ...markup.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g),
];

const renderEvents = (events) =>
  renderToStaticMarkup(
    <EventsView
      t={translations.en}
      lang="en"
      events={events}
      notify={{}}
      onToggleNotify={() => {}}
      flash={() => {}}
    />
  );

describe("round 83 — the serializer closes the breakout JSON.stringify leaves open", () => {
  it("escapes every < so no </script survives in the text", () => {
    const text = jsonLdText({ name: HOSTILE });

    expect(text).not.toContain("<");
    expect(text).not.toContain("</script");
    expect(text).toContain("\\u003c");
  });

  it("is the same data to a crawler: JSON.parse gives the title back untouched", () => {
    // \u003c is the same character as < to a JSON parser, so the structured
    // data is unchanged in meaning — only its HTML-safe spelling differs.
    const parsed = JSON.parse(jsonLdText({ name: HOSTILE }));

    expect(parsed.name).toBe(HOSTILE);
  });

  it("shows that plain JSON.stringify really was exploitable", () => {
    // The defect, demonstrated rather than asserted from the spec: the old
    // serialization hands back a string with a live script terminator in it.
    const before = JSON.stringify({ name: HOSTILE });

    expect(before).toContain("</script>");
    expect(jsonLdText({ name: HOSTILE })).not.toContain("</script>");
  });

  it("leaves ordinary titles byte-for-byte identical to JSON.stringify", () => {
    // No behavioural change for real data: nothing in a normal title or venue
    // contains "<", so crawlers and the round-79 assertions see the same bytes.
    const ld = eventSchemaOrg(BENIGN, "en");

    expect(jsonLdText(ld)).toBe(JSON.stringify(ld));
  });
});

describe("round 83 — a hostile title cannot break out of the rendered page", () => {
  const markup = renderEvents([{ ...BENIGN, id: "x", title: HOSTILE }]);
  const blocks = blocksIn(markup);

  it("still emits exactly one data block", () => {
    // Before the fix the injected "</script>" ended the first block early and
    // the remainder became markup, which this count and the assertions below
    // both catch.
    expect(blocks).toHaveLength(1);
  });

  it("keeps the whole title inside the block, parseable", () => {
    const ld = JSON.parse(blocks[0][1]);

    expect(ld.name).toBe(HOSTILE);
    expect(ld["@type"]).toBe("Event");
    expect(ld.startDate).toBe("2026-12-18");
  });

  it("injects no element of its own into the document", () => {
    expect(markup).not.toContain("<meta http-equiv");
    expect(markup).not.toContain("evil.example\">");
    // The redirect target is still VISIBLE to a visitor as the program title —
    // that is correct: it is text, escaped by React like any other string. What
    // must not happen is it becoming an element.
    expect(markup).toContain("Sri Anjaneya Pooje");
  });

  it("renders the row itself normally alongside the markup", () => {
    expect(markup).toContain("event-row");
    expect(markup).toContain("Sri Krishna Temple, Darsait, Muscat");
  });
});

describe("round 83 — the honest case is untouched", () => {
  it("still marks up a benign dated row exactly as round 79 pinned", () => {
    const blocks = blocksIn(renderEvents([BENIGN]));

    expect(blocks).toHaveLength(1);
    const ld = JSON.parse(blocks[0][1]);
    expect(ld.name).toBe("Sri Anjaneya Pooje");
    expect(ld.startDate).toBe("2026-12-18");
    expect(ld.inLanguage).toBe("en");
  });

  it("still refuses to invent markup for a row with no date", () => {
    const blocks = blocksIn(renderEvents([{ ...BENIGN, id: "tba", date: "" }]));

    expect(blocks).toHaveLength(0);
  });

  it("escapes a hostile VENUE too, not just the title", () => {
    // location.name is admin text as well, so it gets the same treatment.
    const venueMarkup = renderEvents([{ ...BENIGN, id: "v", venue: `Temple${HOSTILE}` }]);
    const venueBlocks = blocksIn(venueMarkup);

    expect(venueBlocks).toHaveLength(1);
    expect(JSON.parse(venueBlocks[0][1]).location.name).toBe(`Temple${HOSTILE}`);
    expect(venueMarkup).not.toContain("<meta http-equiv");
  });
});
