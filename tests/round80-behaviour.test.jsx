import { describe, expect, it, beforeAll } from "vitest";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { renderToStaticMarkup } from "react-dom/server";
import App from "../src/App.jsx";
import { translations } from "../src/data/content.js";
import { upcomingEvents } from "../src/utils/events.js";
import { daysUntil } from "../src/utils/reminders.js";

/* Round 80 (audit phase 4) — behavioural coverage for the machinery the
   source-text pins can only point at:

   1. The four inline head scripts in index.html are EXECUTED here, byte for
      byte as served (the same extraction the round-79 hash guard uses), in a
      sandbox with stubbed browser globals. Theme boot, GA hostname guard,
      Kannada font loader and the webfont media swap all have to DO their job
      under every storage/OS/host variant — a grep cannot catch a script that
      is present but broken.
   2. Persistence across a reload, through the REAL App: the stored language
      and the stored bell state arrive on the page because useLocalStorage
      reads them — not because a prop was handed in.
   3. The date rollover at midnight, with an injected clock: a program that
      was "today" becomes past the moment the day turns, and the day-before
      arithmetic crosses the New Year correctly.

   What is deliberately NOT here: in-component click/keystroke interaction
   (theme toggle clicks, drawer focus traps). The suite runs in vitest's node
   environment with React's server renderer — there is no DOM to dispatch
   events into, and adding jsdom + testing-library for one round is a
   dependency decision the owner has not approved. Those surfaces keep their
   existing source-text guards; this file covers everything that CAN truly
   run here. */

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const html = read("../index.html");

// The executable inline scripts, in document order — the same four the CSP
// hashes name. Index-pinned so a reordering fails loudly instead of silently
// testing the wrong script.
const inlineScripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
const [THEME_BOOT, GA_GUARD, KN_FONTS, WEBFONT_SWAP] = inlineScripts;

// ── browser stubs for the whole file ─────────────────────────────────────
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

const renderAppWith = (store = {}, hash = "") => {
  globalThis.window.location.hash = hash;
  globalThis.window.localStorage.getItem = (k) => (k in store ? store[k] : null);
  return renderToStaticMarkup(<App />);
};

// ── 1. the theme boot script, executed ───────────────────────────────────
const runTheme = (stored, osLight, storageThrows = false) => {
  const attrs = {};
  const meta = {
    attrs: {},
    setAttribute(k, v) {
      this.attrs[k] = v;
    },
  };
  runInNewContext(THEME_BOOT, {
    localStorage: {
      getItem() {
        if (storageThrows) throw new Error("blocked");
        return stored;
      },
    },
    window: { matchMedia: () => ({ matches: osLight }) },
    document: {
      documentElement: { setAttribute: (k, v) => (attrs[k] = v) },
      querySelector: () => meta,
    },
  });
  return { attrs, meta };
};

describe("round 80 — the theme boot script does its job before paint", () => {
  it("honours a stored choice in either direction", () => {
    expect(runTheme("light", false).attrs["data-theme"]).toBe("light");
    expect(runTheme("light", false).meta.attrs["content"]).toBe("#FAF7F2");
    expect(runTheme("dark", true).attrs["data-theme"]).toBe("dark");
    expect(runTheme("dark", true).meta.attrs["content"]).toBe("#170B10");
  });

  it("follows the OS on a first visit, both ways", () => {
    expect(runTheme(null, true).attrs["data-theme"]).toBe("light");
    expect(runTheme(null, false).attrs["data-theme"]).toBe("dark");
  });

  it("treats a corrupt stored value as no stored value", () => {
    expect(runTheme("blue", false).attrs["data-theme"]).toBe("dark");
    expect(runTheme("blue", true).attrs["data-theme"]).toBe("light");
  });

  it("falls back to dark — never a white screen — when storage throws", () => {
    const { attrs } = runTheme(null, true, true);
    expect(attrs["data-theme"]).toBe("dark");
  });
});

// ── 2. the GA hostname guard, executed ───────────────────────────────────
const runGa = (hostname) => {
  const listeners = [];
  const appended = [];
  const sandbox = {
    window: {
      location: { hostname },
      requestIdleCallback: (f) => f(),
      addEventListener: (ev, fn) => listeners.push([ev, fn]),
    },
    document: {
      createElement: () => ({}),
      head: { appendChild: (el) => appended.push(el) },
    },
  };
  runInNewContext(GA_GUARD, sandbox);
  // fire the load event the script waits for
  for (const [ev, fn] of listeners) if (ev === "load") fn();
  return { sandbox, appended, listeners };
};

describe("round 80 — analytics fires on the canonical host only", () => {
  it("stays completely silent on a preview URL", () => {
    const { sandbox, appended, listeners } = runGa("omkar-5c6qno544-harshvmp23.vercel.app");
    expect(listeners.length).toBe(0);
    expect(appended.length).toBe(0);
    expect(sandbox.window.dataLayer).toBeUndefined();
  });

  it("loads the owner's property on the apex and on www, after load+idle", () => {
    for (const host of ["omkarsamithi.com", "www.omkarsamithi.com"]) {
      const { sandbox, appended } = runGa(host);
      expect(appended.length, host).toBe(1);
      expect(appended[0].src).toContain("googletagmanager.com/gtag/js?id=G-NKV9DZ5W9B");
      const calls = Array.from(sandbox.window.dataLayer).map((a) => Array.from(a));
      expect(calls[0][0]).toBe("js");
      expect(calls[1]).toEqual(["config", "G-NKV9DZ5W9B"]);
    }
  });

  it("rejects a lookalike host", () => {
    const { listeners } = runGa("omkarsamithi.com.evil.example");
    expect(listeners.length).toBe(0);
  });
});

// ── 3. the Kannada font loader, executed ─────────────────────────────────
const runKnFonts = (storedLang, throws = false) => {
  const appended = [];
  runInNewContext(KN_FONTS, {
    window: {
      localStorage: {
        getItem() {
          if (throws) throw new Error("blocked");
          return storedLang;
        },
      },
    },
    document: {
      createElement: () => ({}),
      head: { appendChild: (el) => appended.push(el) },
    },
  });
  return appended;
};

describe("round 80 — the Kannada face is fetched only for Kannada", () => {
  it("injects the Noto Sans Kannada sheet when the stored choice says kn", () => {
    const appended = runKnFonts('"kn"');
    expect(appended.length).toBe(1);
    expect(appended[0].id).toBe("kn-fonts");
    expect(appended[0].href).toContain("Noto+Sans+Kannada");
  });

  it("injects nothing for en, for a first visit, or when storage throws", () => {
    expect(runKnFonts('"en"').length).toBe(0);
    expect(runKnFonts(null).length).toBe(0);
    expect(runKnFonts(null, true).length).toBe(0);
  });
});

// ── 4. the webfont media swap, executed ──────────────────────────────────
const runSwap = (link) => {
  runInNewContext(WEBFONT_SWAP, {
    document: { getElementById: () => link },
  });
};

describe("round 80 — the webfont swap keeps first paint unblocked", () => {
  it("waits for the sheet to load before switching print to all", () => {
    const handlers = {};
    const link = {
      media: "print",
      sheet: null,
      addEventListener: (ev, fn) => (handlers[ev] = fn),
    };
    runSwap(link);
    expect(link.media).toBe("print"); // still non-blocking while loading
    handlers.load();
    expect(link.media).toBe("all"); // applied the moment it arrives
  });

  it("switches immediately when the sheet is already there", () => {
    const link = {
      media: "print",
      sheet: {},
      addEventListener: () => {
        throw new Error("must not wait when the sheet exists");
      },
    };
    runSwap(link);
    expect(link.media).toBe("all");
  });

  it("does nothing — and throws nothing — when the link is absent", () => {
    expect(() => runSwap(null)).not.toThrow();
  });
});

// ── 5. persistence across a reload, through the real App ─────────────────
describe("round 80 — a stored choice arrives with the page", () => {
  it("renders Kannada when the stored language says kn", () => {
    const markup = renderAppWith({ "omkar:lang": '"kn"' });
    expect(markup).toContain("ಓಂಕಾರ ಸಮಿತಿ");
  });

  it("renders English when the stored language says en — and when nothing is stored", () => {
    expect(renderAppWith({ "omkar:lang": '"en"' })).toContain("OMKAR SAMITHI");
    expect(renderAppWith({})).toContain("OMKAR SAMITHI");
  });

  it("falls back to English on a corrupt stored language instead of crashing", () => {
    const markup = renderAppWith({ "omkar:lang": '"garbage"' });
    expect(markup).toContain("OMKAR SAMITHI");
  });

  it("falls back to the defaults when storage itself throws", () => {
    globalThis.window.location.hash = "";
    globalThis.window.localStorage.getItem = () => {
      throw new Error("blocked");
    };
    const markup = renderToStaticMarkup(<App />);
    expect(markup).toContain("OMKAR SAMITHI");
    globalThis.window.localStorage.getItem = () => null;
  });

  it("brings the bell states back — every future program's bell is pressed again", () => {
    const today = new Date().toISOString().slice(0, 10);
    const curated = translations.en.eventsList;
    const future = curated.filter((e) => e.date >= today);
    const stored = JSON.stringify(Object.fromEntries(curated.map((e) => [e.id, true])));
    const markup = renderAppWith({ "omkar:notify": stored }, "#/events");
    const pressed = markup.match(/aria-pressed="true"/g) || [];
    // past programs render no bell at all; every future one comes back pressed
    expect(pressed.length).toBe(future.length);
  });
});

// ── 6. the date rollover, with an injected clock ─────────────────────────
describe("round 80 — midnight turns 'today' into 'happened'", () => {
  const evs = [
    { id: "nye", date: "2026-12-31", title: "New Year Eve Program" },
    { id: "ny", date: "2027-01-01", title: "New Year Program" },
  ];

  /* The intent of this test is unchanged: a program stays on the list through
     its own day and leaves the moment that day turns. What changed is WHICH
     midnight turns it. Section 12 moved every "today" on the site to Muscat,
     where the programs happen, so the injected clock is expressed at +04:00
     instead of Z. At 23:59Z on 31 December it is already 03:59 on 1 January in
     Oman — the old expectation encoded the reader's-zone answer that the fix
     removes, and the last assertion below pins the new one. */
  it("keeps a program on its own day and drops it the moment the day turns", () => {
    const before = upcomingEvents(evs, new Date("2026-12-31T23:59:00+04:00"));
    expect(before.map((e) => e.id)).toEqual(["nye", "ny"]);
    const after = upcomingEvents(evs, new Date("2027-01-01T00:00:00+04:00"));
    expect(after.map((e) => e.id)).not.toContain("nye");
    expect(after.map((e) => e.id)).toEqual(["ny"]);
  });

  it("turns the day at MUSCAT midnight, not at the reader's or at UTC", () => {
    // 23:59Z on 31 December is already the new year over Muscat, so the
    // New Year Eve program has happened there and must not be offered.
    expect(upcomingEvents(evs, new Date("2026-12-31T23:59:00Z")).map((e) => e.id)).toEqual(["ny"]);
    // 19:59Z is 23:59 in Muscat — still the 31st there, so it is still upcoming.
    expect(upcomingEvents(evs, new Date("2026-12-31T19:59:00Z")).map((e) => e.id)).toEqual(["nye", "ny"]);
  });

  it("counts the day before across the year boundary", () => {
    expect(daysUntil("2027-01-01", "2026-12-31")).toBe(1);
    expect(daysUntil("2027-01-01", "2027-01-01")).toBe(0);
    expect(daysUntil("2028-03-01", "2027-03-01")).toBe(366); // spans leap-day Feb 2028
    expect(daysUntil("2027-03-01", "2028-03-01")).toBe(-366); // and negative once past
  });
});
