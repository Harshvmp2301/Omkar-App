import { describe, expect, it, beforeAll } from "vitest";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { renderToStaticMarkup } from "react-dom/server";
import { translations } from "../src/data/content.js";
import { eventSchemaOrg } from "../src/utils/events.js";
import Contact from "../src/components/Contact.jsx";
import EventsView from "../src/components/EventsView.jsx";

/* Round 79 (audit phase 6) — three promises, pinned:
   1. script-src carries HASHES, not 'unsafe-inline': every executable
      inline script in index.html is named by its own sha256 in vercel.json,
      and no inline event-handler attribute survives (a hash-based CSP does
      not execute those). The theme boot and BOTH GA loader halves stay
      alive — hashed, not removed. The hash list doubles as a drift guard:
      edit any inline script without updating vercel.json and this suite
      fails, so the two files can never silently diverge and black-screen
      the production site.
   2. Contact details live in the central content config: the component
      renders both addresses from the dictionary and hardcodes neither.
   3. Event structured data is accurate: built only from stored fields; a
      TBA row is never given an invented date; free-form time text and
      guest names are never dressed as schema fields; no offers, no
      tickets, no end date — nothing the site does not actually state. */

const root = new URL("..", import.meta.url);
const read = (p) => readFileSync(new URL(p, root), "utf8").replace(/\r\n/g, "\n");

const html = read("index.html");
const vercel = JSON.parse(read("vercel.json"));
const contactSrc = read("src/components/Contact.jsx");

const csp = vercel.headers
  .find((h) => h.source === "/(.*)")
  .headers.find((h) => h.key === "Content-Security-Policy").value;
const scriptSrc = csp.match(/script-src [^;]+/)[0];

const hashOf = (s) =>
  "'sha256-" + createHash("sha256").update(s, "utf8").digest("base64") + "'";

// Executable inline scripts are the BARE <script> elements. The ld+json
// block (type="application/ld+json") is a data block and the bundle
// (type="module" src=…) is an external file — neither is hashed by CSP.
const inlineScripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);

// The view renders the festival calendar too; the same document/window
// stubs the round-61 harness uses keep server rendering side-effect free.
beforeAll(() => {
  globalThis.document = {
    documentElement: {
      lang: "en",
      getAttribute: () => "dark",
      setAttribute() {},
      style: { setProperty() {} },
    },
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener() {},
    removeEventListener() {},
  };
  globalThis.window = {
    location: { hash: "", href: "http://localhost/" },
    localStorage: { getItem: () => null, setItem() {} },
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    addEventListener() {},
    removeEventListener() {},
    scrollTo() {},
    scrollY: 0,
  };
});

describe("round 79 — the CSP names its inline scripts by hash", () => {
  it("drops 'unsafe-inline' from script-src", () => {
    expect(scriptSrc).not.toContain("unsafe-inline");
  });

  it("finds exactly the four inline scripts the page runs", () => {
    // theme boot · GA hostname guard · Kannada font loader · webfont media swap
    expect(inlineScripts.length).toBe(4);
  });

  it("carries one hash per inline script — and only those hashes", () => {
    const hashes = scriptSrc.match(/'sha256-[A-Za-z0-9+/=]+'/g) || [];
    expect(hashes.length).toBe(inlineScripts.length);
    for (const s of inlineScripts) expect(scriptSrc).toContain(hashOf(s));
  });

  it("keeps both GA loader halves and the theme boot alive inside the hashes", () => {
    expect(html).toContain("https://www.googletagmanager.com/gtag/js?id=G-NKV9DZ5W9B");
    expect(html).toContain('window.gtag("config", "G-NKV9DZ5W9B")');
    expect(html).toContain('localStorage.getItem("omkar_theme")');
  });

  it("leaves no inline event handler anywhere in the document", () => {
    expect(html).not.toMatch(/\son[a-z]+="/i);
  });

  it("swaps the webfont media from a hashed script, keeping the paint unblocked", () => {
    expect(html).toContain('id="webfonts"');
    expect(html).toContain('media="print"');
    expect(html).toContain('l.media = "all"');
    expect(html).toContain("<noscript>");
  });
});

describe("round 79 — contact details live in the content config", () => {
  it("hardcodes no address in the component", () => {
    expect(contactSrc).not.toContain("omkarsamithi@gmail.com");
    expect(contactSrc).not.toContain("info@omkarsamithi.com");
    expect(contactSrc).toContain("t.contactEmailAlt");
  });

  it("carries the second address in both languages of the dictionary", () => {
    expect(translations.en.contactEmailAlt).toBe("omkarsamithi@gmail.com");
    expect(translations.kn.contactEmailAlt).toBe("omkarsamithi@gmail.com");
    expect(translations.en.contactEmail).toBe("info@omkarsamithi.com");
  });

  it("renders both mailtos from the dictionary alone", () => {
    const markup = renderToStaticMarkup(<Contact t={translations.en} />);
    expect(markup).toContain("mailto:info@omkarsamithi.com");
    expect(markup).toContain("mailto:omkarsamithi@gmail.com");
  });
});

describe("round 79 — event structured data invents nothing", () => {
  it("returns null for a row without a stored date or title", () => {
    expect(eventSchemaOrg({ id: "x", title: "TBA Program", date: "", venue: "V" })).toBeNull();
    expect(eventSchemaOrg({ id: "y", title: "", date: "2026-12-18", venue: "V" })).toBeNull();
    expect(eventSchemaOrg(null)).toBeNull();
  });

  it("builds the markup from exactly the stored fields", () => {
    const ld = eventSchemaOrg(
      {
        id: "e1",
        title: "Omkar Naadamrutha",
        date: "2026-10-02",
        venue: "Sri Krishna Temple, Darsait, Muscat",
        time: "6:30 PM",
        guest: "Some Guruji",
      },
      "en"
    );
    expect(ld["@type"]).toBe("Event");
    expect(ld.name).toBe("Omkar Naadamrutha");
    expect(ld.startDate).toBe("2026-10-02");
    expect(ld.location).toEqual({
      "@type": "Place",
      name: "Sri Krishna Temple, Darsait, Muscat",
    });
    // the free-form admin time and the guest line are NOT schema claims
    const json = JSON.stringify(ld);
    expect(json).not.toContain("6:30");
    expect(json).not.toContain("Some Guruji");
    expect(json).not.toContain("offers");
    expect(json).not.toContain("endDate");
  });

  it("speaks the row's language and falls back to the temple venue", () => {
    const kn = eventSchemaOrg({ id: "e2", title: "ಓಂಕಾರ ನಾದಾಮೃತ", date: "2026-10-02" }, "kn");
    expect(kn.inLanguage).toBe("kn");
    expect(kn.location.name).toBe("ಶ್ರೀ ಕೃಷ್ಣ ದೇವಸ್ಥಾನ, ದಾರ್ಸೈಟ್, ಮಸ್ಕತ್");
  });

  it("marks up the dated rows beside the list — and only those", () => {
    const events = [
      {
        id: "a",
        date: "2026-12-18",
        day: "18",
        mon: "DEC",
        title: "Sri Anjaneya Pooje",
        guest: "",
        venue: "Sri Krishna Temple, Darsait, Muscat",
        time: "",
      },
      {
        id: "b",
        date: "",
        day: "–",
        mon: "TBA",
        title: "Omkar Jnanamrutha",
        guest: "",
        venue: "Sri Krishna Temple, Darsait, Muscat",
        time: "",
      },
    ];
    const markup = renderToStaticMarkup(
      <EventsView
        t={translations.en}
        lang="en"
        events={events}
        notify={{}}
        onToggleNotify={() => {}}
        flash={() => {}}
      />
    );
    const blocks = [
      ...markup.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g),
    ];
    expect(blocks.length).toBe(1);
    const ld = JSON.parse(blocks[0][1]);
    expect(ld.name).toBe("Sri Anjaneya Pooje");
    expect(ld.startDate).toBe("2026-12-18");
    // the TBA row is still LISTED for visitors — it simply carries no markup
    expect(markup).toContain("Omkar Jnanamrutha");
  });
});
