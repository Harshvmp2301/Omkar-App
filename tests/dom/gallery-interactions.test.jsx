import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import GalleryView from "../../src/components/GalleryView.jsx";
import { loadGalleryPhotos } from "../../src/utils/gallery.js";
import { translations } from "../../src/data/content.js";

/**
 * Round 81 P1 — the gallery lightbox: the second consumer of the shared focus
 * trap, and the only place on the site with arrow-key navigation.
 *
 * The photograph list is the REAL one, loaded by the real `loadGalleryPhotos`.
 * No Supabase credentials exist in a test run, so `supabaseEnabled` is false
 * and both readers return [] without issuing a request — the grid these tests
 * drive is exactly the grid a visitor sees before any upload, and the network
 * blocker in ../setup.js stays silent because nothing tries to leave.
 * (The rejection path — a configured database that is unreachable — is covered
 * at unit level in src/utils/gallery.test.js and tests/round54-gallery-feed.)
 *
 * Out of reach here, and not pretended otherwise: whether a photograph
 * actually decodes, whether the panel is visually centred, and whether the
 * swipe gestures work. happy-dom loads no images and lays out nothing.
 */

const t = translations.en;
const total = t.galleryItems.length;

/** The lightbox, by its dialog role — it is portalled into document.body. */
const dialog = () => screen.getByRole("dialog");
const currentPhotoImg = () => within(dialog()).getByRole("img");

// Mocked for ONE question the curated eight cannot answer (the 24-photo page
// boundary). Every other test gets the real implementation back.
vi.mock("../../src/utils/gallery.js", async (importOriginal) => ({
  ...(await importOriginal()),
  loadGalleryPhotos: vi.fn(),
}));

beforeEach(() => {
  loadGalleryPhotos.mockImplementation(async (curated) => curated);
});

describe("round 81 — the lightbox opens, navigates and gives focus back", () => {
  it("lists the curated photographs, with no viewer open", async () => {
    render(<GalleryView t={t} lang="en" />);

    expect(
      await screen.findByRole("button", { name: t.galleryItems[0].caption }),
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: t.galleryTitle })).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("opens as a modal dialog, locks the page behind it, and takes focus", async () => {
    const user = userEvent.setup();
    render(<GalleryView t={t} lang="en" />);
    const opener = await screen.findByRole("button", { name: t.galleryItems[0].caption });

    await user.click(opener);

    expect(dialog()).toHaveAttribute("aria-modal", "true");
    expect(dialog()).toHaveAccessibleName(t.galleryItems[0].caption);
    // The scroll lock is the round-21 device contract: an open viewer must not
    // let the page slide around underneath it (very visible on iOS).
    expect(document.body.style.overflow).toBe("hidden");
    // Focus must land inside the trap, not stay on the card behind the scrim.
    expect(dialog()).toContainElement(document.activeElement);
    expect(opener).not.toHaveFocus();
  });

  it("shows the photograph that was asked for, at full size", async () => {
    const user = userEvent.setup();
    render(<GalleryView t={t} lang="en" />);
    await user.click(await screen.findByRole("button", { name: t.galleryItems[0].caption }));

    expect(currentPhotoImg()).toHaveAttribute("src", t.galleryItems[0].src);
    expect(currentPhotoImg()).toHaveAttribute("alt", t.galleryItems[0].caption);
    expect(within(dialog()).getByText(t.galleryItems[0].caption)).toBeInTheDocument();
  });

  it("ArrowRight advances, and wraps from the last photograph to the first", async () => {
    const user = userEvent.setup();
    render(<GalleryView t={t} lang="en" />);
    await user.click(await screen.findByRole("button", { name: t.galleryItems[0].caption }));

    await user.keyboard("{ArrowRight}");
    expect(currentPhotoImg()).toHaveAttribute("src", t.galleryItems[1].src);

    for (let i = 2; i < total; i += 1) {
      await user.keyboard("{ArrowRight}");
      expect(currentPhotoImg()).toHaveAttribute("src", t.galleryItems[i].src);
    }
    // One more step past the end: the ring closes, it does not run off.
    await user.keyboard("{ArrowRight}");
    expect(currentPhotoImg()).toHaveAttribute("src", t.galleryItems[0].src);
  });

  it("ArrowLeft goes back, and wraps from the first photograph to the last", async () => {
    const user = userEvent.setup();
    render(<GalleryView t={t} lang="en" />);
    await user.click(await screen.findByRole("button", { name: t.galleryItems[0].caption }));

    await user.keyboard("{ArrowLeft}");

    expect(currentPhotoImg()).toHaveAttribute("src", t.galleryItems[total - 1].src);
  });

  it("the next and previous buttons do the same job as the keys", async () => {
    const user = userEvent.setup();
    render(<GalleryView t={t} lang="en" />);
    await user.click(await screen.findByRole("button", { name: t.galleryItems[0].caption }));

    await user.click(screen.getByRole("button", { name: t.nextPhoto }));
    expect(currentPhotoImg()).toHaveAttribute("src", t.galleryItems[1].src);

    await user.click(screen.getByRole("button", { name: t.prevPhoto }));
    expect(currentPhotoImg()).toHaveAttribute("src", t.galleryItems[0].src);
  });

  it("the position dots follow the photograph, and can be used to jump", async () => {
    const user = userEvent.setup();
    render(<GalleryView t={t} lang="en" />);
    await user.click(await screen.findByRole("button", { name: t.galleryItems[0].caption }));

    expect(screen.getByRole("button", { name: `1 / ${total}` })).toHaveAttribute(
      "aria-current",
      "true",
    );

    await user.click(screen.getByRole("button", { name: `3 / ${total}` }));

    expect(currentPhotoImg()).toHaveAttribute("src", t.galleryItems[2].src);
    expect(screen.getByRole("button", { name: `3 / ${total}` })).toHaveAttribute(
      "aria-current",
      "true",
    );
    expect(screen.getByRole("button", { name: `1 / ${total}` })).toHaveAttribute(
      "aria-current",
      "false",
    );
  });

  it("Escape closes it, unlocks the page, and returns focus to the card that opened it", async () => {
    const user = userEvent.setup();
    render(<GalleryView t={t} lang="en" />);
    const opener = await screen.findByRole("button", { name: t.galleryItems[2].caption });
    await user.click(opener);
    expect(dialog()).toBeInTheDocument();

    await user.keyboard("{Escape}");

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.body.style.overflow).toBe("");
    // restoreRef is the trap's promise: the visitor is not dropped at the top
    // of the page, they are put back on the photograph they chose.
    expect(opener).toHaveFocus();
  });

  it("the close button does what Escape does", async () => {
    const user = userEvent.setup();
    render(<GalleryView t={t} lang="en" />);
    const opener = await screen.findByRole("button", { name: t.galleryItems[0].caption });
    await user.click(opener);

    await user.click(screen.getByRole("button", { name: t.closePhoto }));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.body.style.overflow).toBe("");
    expect(opener).toHaveFocus();
  });
});

describe("round 81 — a gallery bigger than one page", () => {
  it("shows a page at a time, and 'load more' adds the next one", async () => {
    // The only mocked list in this file: 30 rows, to ask what happens at the
    // 24-photo boundary. Inventing 30 photographs in the content file to test
    // a paging rule would be worse than mocking the loader.
    const many = Array.from({ length: 30 }, (_, i) => ({
      id: `m${i}`,
      src: t.galleryItems[0].src,
      caption: `Photograph ${i + 1}`,
    }));
    loadGalleryPhotos.mockResolvedValue(many);
    const user = userEvent.setup();
    render(<GalleryView t={t} lang="en" />);

    await screen.findByRole("button", { name: "Photograph 1" });
    // The first page stops at PAGE (24): the 25th photograph is not in the DOM.
    expect(screen.getByRole("button", { name: "Photograph 24" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Photograph 25" })).toBeNull();

    await user.click(screen.getByRole("button", { name: t.loadMore }));

    // One press adds a whole page (limit 24 → 48), so all 30 are now shown and
    // the button's job is done — it only renders while rows remain.
    expect(screen.getByRole("button", { name: "Photograph 25" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Photograph 30" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: t.loadMore })).toBeNull();
  });
});
