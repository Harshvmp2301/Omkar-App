# Omkar Samithi — redesign prototype

A self-contained Vite + React prototype. **Design exploration only.** It is not
connected to the production site, holds no credentials, registers no service
worker, and performs no network request of any kind.

## Run it

    npm install
    npm run dev        # http://localhost:5173

    npm run build      # production build to dist/
    npm run preview    # serve the built output

Runtime dependencies are `react` and `react-dom` only. No animation library, no
component library, no icon package.

## Routes

Fragment routing, mirroring production `src/utils/route.js`:

    #/hub        homepage
    #/events     programs + the 28-entry festival calendar
    #/gallery    the 8 photographs, with a lightbox
    #/about      the organisation's story + the message form + contact methods

Legacy deep links resolve as they do in production: `#/contact` → about,
`#/donate` → hub. `#/admin` and `?admin=1` also resolve to hub, because the
prototype holds no credentials.

## Layout

    src/router.js             route contract (mirrors production, verified 12/12)
    src/content.js            your real content.js, unmodified
    src/copy.js               31 EN / 31 KN prototype-only copy strings
    src/gallery-srcset.js     srcSet generation, verbatim from utils/gallery.js
    src/hooks/useMotion.js    the whole motion system: 6 hooks, one shared observer
    src/components/           Nav, Footer, and 4 UI primitives
    src/pages/                Home, Events, Gallery, About
    src/styles/               tokens, base, components, motion, pages, responsive

Design rationale lives in the file comments — every non-obvious decision says why
it was made and what the alternative cost. Read `src/styles/tokens.css` and
`src/styles/base.css` first: the type scale and the four Kannada rules are what
the rest of the system follows from.

## What is mocked

The contact form validates but sends nothing — there is no endpoint here. The
Watch section links the 3 real YouTube playlists but shows no thumbnails, because
there is no API key in the sandbox; it says so on screen rather than faking it.

Full validation evidence: `review/REDESIGN-REPORT.md`.
