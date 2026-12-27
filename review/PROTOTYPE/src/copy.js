/* ==========================================================================
   Prototype copy — the short list of strings content.js does not already carry
   --------------------------------------------------------------------------
   Almost everything the redesign says comes from the real `translations` object:
   section titles, labels, form fields, placeholders, flash messages, the About
   prose, the pillar descriptions, the festival caveat. Reusing them is what keeps
   EN/KN parity automatic and guarantees no organisational fact is invented.

   What is left here is only:
     - the hero headline and the brand line specified for this redesign;
     - eyebrows and ledes for compositions that are new (a page header, a
       closing band) and have no existing key;
     - labels describing the prototype itself.

   No events, dates, venues, statistics, achievements or testimonials are added
   anywhere in this file. Every string exists in both languages.
   ========================================================================== */

export const proto = {
  en: {
    brandName: "Omkar Samithi",

    // --- specified for the redesign -------------------------------------
    brandLine:
      "Preserving Karnataka's culture, traditions and community in Muscat — through devotion, music and the arts.",
    heroKicker: "Oman Karnataka Aradhana Samithi · Muscat",
    // Authored line breaks, not measured ones — see ui/Lines.jsx.
    heroTitle: ["A home for Karnataka's", "*culture", "in Muscat"],
    heroCtaA: "Explore Events",
    heroCtaB: "Discover Our Community",
    heroScroll: "Scroll",

    // --- page headers ----------------------------------------------------
    eventsEyebrow: "Programs",
    eventsTitle: ["The year's", "*gatherings"],
    eventsLede:
      "Discourses, devotional music and poojas at the Sri Krishna Temple in Darsait, Muscat. Past programs stay listed — the year is a record, not a countdown.",

    galleryEyebrow: "Gallery",
    galleryTitle: ["Moments,", "*kept"],
    galleryLede:
      "Photographs from Samithi programs. Select any image to view it larger; use the arrow keys to move between them.",

    aboutEyebrow: "About",
    aboutTitle: ["A community,", "*far from home"],
    aboutLede:
      "The Oman Karnataka Aradhana Samithi — to everyone, Omkar Samithi — is a cultural organisation based in Muscat, Oman.",

    // --- home sections that have no existing key -------------------------
    homeNextEyebrow: "What happens next",
    homeWhatEyebrow: "What we do",
    homeWatchEyebrow: "Watch",
    homeEventsEyebrow: "This season at the temple",
    homeGalleryEyebrow: "From our gallery",

    watchNote:
      "Newest videos load from the Samithi's YouTube playlists. Each program opens its own playlist.",
    watchEmpty:
      "This prototype has no YouTube key, so the newest-video thumbnails are not fetched. The playlists below are the real ones.",

    closingEyebrow: "Join us",
    closingTitle: ["Come, be", "*part of it"],
    closingLede:
      "Write to us about an upcoming program, a suggestion, or anything you would like the Samithi to know.",

    // --- prototype furniture ---------------------------------------------
    footerNote:
      "Redesign prototype — not the production site, and connected to no live service.",
    protoFlag: "Prototype",
    themeToLight: "Switch to light theme",
    themeToDark: "Switch to dark theme",
    viewLarger: "View larger",
    contactAnchor: "Contact and enquiries",

    /* --- labels for restored functionality ------------------------------
       content.js already carries addToCalendar, icsDownloaded, festivalNote,
       festivalCalendar and the 147-key EN/KN table, and it is kept byte-identical
       to production, so the few strings it does NOT have live here instead. A real
       integration should move these into content.js as a matched pair, taking the
       table from 147 to 153 keys in both languages.

       The lamp labels exist because production's Diya announces only the program
       title, which never says whether the lamp is actually lit — the one piece of
       information the row is there to convey. */
    diyaGroupLabel: "The year's lamps — each lights a month before its program",
    diyaLit: "lamp lit",
    diyaUnlit: "lamp not yet lit",
    yearPrev: "Previous year",
    yearNext: "Next year",
    yearShowing: "Festival dates for",
    /* Honest failure states. A festival rule with no astronomical answer must not
       be papered over with a plausible-looking date, and a download that did not
       happen must not be reported as one. */
    festDateNone: "date not computed",
    icsFailed: "The calendar file could not be created",
  },

  kn: {
    brandName: "ಓಂಕಾರ ಸಮಿತಿ",

    brandLine:
      "ಮಸ್ಕತ್‌ನಲ್ಲಿ ಕರ್ನಾಟಕದ ಸಂಸ್ಕೃತಿ, ಪರಂಪರೆ ಮತ್ತು ಸಮುದಾಯವನ್ನು ಭಕ್ತಿ, ಸಂಗೀತ ಮತ್ತು ಕಲೆಗಳ ಮೂಲಕ ಜೀವಂತವಾಗಿರಿಸುತ್ತೇವೆ.",
    heroKicker: "ಓಮನ್ ಕರ್ನಾಟಕ ಆರಾಧನಾ ಸಮಿತಿ · ಮಸ್ಕತ್",
    heroTitle: ["ಮಸ್ಕತ್‌ನಲ್ಲಿ ಕರ್ನಾಟಕದ", "*ಸಂಸ್ಕೃತಿಗೆ", "ಒಂದು ಮನೆ"],
    heroCtaA: "ಕಾರ್ಯಕ್ರಮಗಳನ್ನು ನೋಡಿ",
    heroCtaB: "ನಮ್ಮ ಸಮುದಾಯವನ್ನು ತಿಳಿಯಿರಿ",
    heroScroll: "ಕೆಳಗೆ ನೋಡಿ",

    eventsEyebrow: "ಕಾರ್ಯಕ್ರಮಗಳು",
    eventsTitle: ["ವರ್ಷದ", "*ಸಮ್ಮಿಲನಗಳು"],
    eventsLede:
      "ಮಸ್ಕತ್‌ನ ದರ್ಸೈಟ್ ಶ್ರೀ ಕೃಷ್ಣ ದೇವಸ್ಥಾನದಲ್ಲಿ ಪ್ರವಚನ, ಭಕ್ತಿ ಸಂಗೀತ ಮತ್ತು ಪೂಜೆಗಳು. ನಡೆದ ಕಾರ್ಯಕ್ರಮಗಳೂ ಇಲ್ಲಿ ಉಳಿಯುತ್ತವೆ — ಈ ವರ್ಷ ಒಂದು ದಾಖಲೆ.",

    galleryEyebrow: "ಗ್ಯಾಲರಿ",
    galleryTitle: ["ನೆನಪಿನ", "*ಕ್ಷಣಗಳು"],
    galleryLede:
      "ಸಮಿತಿಯ ಕಾರ್ಯಕ್ರಮಗಳ ಛಾಯಾಚಿತ್ರಗಳು. ದೊಡ್ಡದಾಗಿ ನೋಡಲು ಚಿತ್ರವನ್ನು ಆಯ್ಕೆಮಾಡಿ; ಬಾಣದ ಗುಂಡಿಗಳಿಂದ ಚಿತ್ರಗಳ ನಡುವೆ ಹೋಗಬಹುದು.",

    aboutEyebrow: "ಪರಿಚಯ",
    aboutTitle: ["ಊರಿಂದ ದೂರ,", "*ಒಂದು ಸಮುದಾಯ"],
    aboutLede:
      "ಓಮನ್ ಕರ್ನಾಟಕ ಆರಾಧನಾ ಸಮಿತಿ — ಎಲ್ಲರಿಗೂ ಓಂಕಾರ ಸಮಿತಿ — ಮಸ್ಕತ್‌ನಲ್ಲಿ ನೆಲೆಸಿರುವ ಸಾಂಸ್ಕೃತಿಕ ಸಂಸ್ಥೆ.",

    homeNextEyebrow: "ಮುಂದಿನ ಕಾರ್ಯಕ್ರಮ",
    homeWhatEyebrow: "ನಾವು ಏನು ಮಾಡುತ್ತೇವೆ",
    homeWatchEyebrow: "ವೀಕ್ಷಿಸಿ",
    homeEventsEyebrow: "ಈ ಋತುವಿನಲ್ಲಿ ದೇವಸ್ಥಾನದಲ್ಲಿ",
    homeGalleryEyebrow: "ನಮ್ಮ ಗ್ಯಾಲರಿಯಿಂದ",

    watchNote:
      "ಸಮಿತಿಯ YouTube ಪ್ಲೇಪಟ್ಟಿಗಳಿಂದ ಹೊಸ ವೀಡಿಯೊಗಳು ಬರುತ್ತವೆ. ಪ್ರತಿ ಕಾರ್ಯಕ್ರಮಕ್ಕೂ ಅದರದ್ದೇ ಪ್ಲೇಪಟ್ಟಿ.",
    watchEmpty:
      "ಈ ಮಾದರಿ ಪುಟದಲ್ಲಿ YouTube ಕೀ ಇಲ್ಲ, ಆದ್ದರಿಂದ ಹೊಸ ವೀಡಿಯೊ ಚಿತ್ರಗಳು ಬರುವುದಿಲ್ಲ. ಕೆಳಗಿನ ಪ್ಲೇಪಟ್ಟಿಗಳು ನಿಜವಾದವು.",

    closingEyebrow: "ಜೊತೆಯಾಗಿ",
    closingTitle: ["ಬನ್ನಿ,", "*ಜೊತೆಯಾಗಿ"],
    closingLede:
      "ಮುಂಬರುವ ಕಾರ್ಯಕ್ರಮ, ಸಲಹೆ ಅಥವಾ ಸಮಿತಿಗೆ ತಿಳಿಸಬೇಕಾದ ವಿಷಯಗಳಿಗಾಗಿ ನಮಗೆ ಬರೆಯಿರಿ.",

    footerNote:
      "ಮರುವಿನ್ಯಾಸದ ಮಾದರಿ — ಇದು ನಿಜವಾದ ವೆಬ್‌ಸೈಟ್ ಅಲ್ಲ ಮತ್ತು ಯಾವುದೇ ಲೈವ್ ಸೇವೆಗೆ ಸಂಪರ್ಕವಾಗಿಲ್ಲ.",
    protoFlag: "ಮಾದರಿ",
    themeToLight: "ತಿಳಿ ಥೀಮ್‌ಗೆ ಬದಲಿಸಿ",
    themeToDark: "ಗಾಢ ಥೀಮ್‌ಗೆ ಬದಲಿಸಿ",
    viewLarger: "ದೊಡ್ಡದಾಗಿ ನೋಡಿ",
    contactAnchor: "ಸಂಪರ್ಕ ಮತ್ತು ವಿಚಾರಣೆ",

    diyaGroupLabel: "ವರ್ಷದ ದೀಪಗಳು — ಪ್ರತಿ ಕಾರ್ಯಕ್ರಮಕ್ಕೂ ಒಂದು ತಿಂಗಳ ಮೊದಲು ಬೆಳಗುತ್ತದೆ",
    diyaLit: "ದೀಪ ಬೆಳಗಿದೆ",
    diyaUnlit: "ದೀಪ ಇನ್ನೂ ಬೆಳಗಿಲ್ಲ",
    yearPrev: "ಹಿಂದಿನ ವರ್ಷ",
    yearNext: "ಮುಂದಿನ ವರ್ಷ",
    yearShowing: "ಹಬ್ಬಗಳ ದಿನಾಂಕ",
    festDateNone: "ದಿನಾಂಕ ಲೆಕ್ಕವಾಗಿಲ್ಲ",
    icsFailed: "ಕ್ಯಾಲೆಂಡರ್ ಫೈಲ್ ತಯಾರಿಸಲಾಗಲಿಲ್ಲ",
  },
};

/** The Kannada numeral forms, for dates shown in Kannada. */
export const knDigits = ["೦", "೧", "೨", "೩", "೪", "೫", "೬", "೭", "೮", "೯"];
export const toKnNum = (s) => String(s).replace(/\d/g, (d) => knDigits[Number(d)]);

/* The three real YouTube playlists, from src/utils/youtube.js:132-136. The names
   are the real program names that appear in eventsList; nothing is invented.
   The playlist ID is the only thing needed to build the real link. */
export const PROGRAM_PLAYLISTS = [
  { id: "jnanamrutha", playlistId: "PLXmxYuAwGJsY", nameEn: "Omkar Jnanamrutha", nameKn: "ಓಂಕಾರ ಜ್ಞಾನಾಮೃತ" },
  { id: "nadamrutha", playlistId: "PLGceKo2Bb8jM", nameEn: "Omkar Naadamrutha", nameKn: "ಓಂಕಾರ ನಾದಾಮೃತ" },
  { id: "anjaneya", playlistId: "PLGrL6fhBMhelYAFZeTkJxmprHloDEcg01", nameEn: "Sri Anjaneya Pooje", nameKn: "ಶ್ರೀ ಆಂಜನೇಯ ಪೂಜೆ" },
];
export const playlistUrl = (id) => `https://www.youtube.com/playlist?list=${id}`;
