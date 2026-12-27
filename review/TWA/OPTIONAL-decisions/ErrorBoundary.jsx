import { Component } from "react";

/**
 * App-level error boundary: a themed fallback instead of a white screen.
 * Deliberately dependency-free and bilingual-safe (static copy — `t` may be
 * what crashed).
 *
 * TWA ADDITION. Routing is fragment-based (src/utils/route.js: "#/hub",
 * "#/events", "#/gallery", "#/about", "#/admin"), so the pathname is always "/"
 * and a bare reload re-enters the very view that just threw. In a browser the
 * toolbar still offers Back and an address bar to escape with. In a Trusted Web
 * Activity there is no toolbar at all — Chrome hides it — so a visitor whose
 * gallery view crashed had exactly one control, and pressing it reproduced the
 * crash. The second button clears the fragment to the hub first and then
 * reloads, which gives the installed app a way out that does not depend on
 * browser chrome it does not have.
 *
 * Setting the hash alone is not enough: a hash-only change is same-document, so
 * React keeps the error state and the fallback stays on screen. The reload is
 * what clears it.
 */
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error("Omkar Samithi render error:", error, info);
  }

  /** Leave the view that threw and start again from the hub. */
  static backToHub() {
    window.location.hash = "#/hub";
    window.location.reload();
  }

  render() {
    if (this.state.error) {
      return (
        <div className="app" role="alert">
          <div className="section" style={{ maxWidth: 460, paddingTop: 90, textAlign: "center" }}>
            <h2 className="section-title display">ಓಂಕಾರ ಸಮಿತಿ · Omkar Samithi</h2>
            <p className="view-sub" style={{ marginTop: 12 }}>
              Something went wrong rendering this page. Your saved data is untouched —
              please reload to continue. / ಈ ಪುಟವನ್ನು ತೋರಿಸುವಾಗ ಏನೋ ತೊಂದರೆಯಾಗಿದೆ. ನಿಮ್ಮ ಉಳಿಸಿದ
              ಮಾಹಿತಿ ಸುರಕ್ಷಿತವಾಗಿದೆ — ಮುಂದುವರಿಯಲು ಪುಟವನ್ನು ಮತ್ತೆ ತೆರೆಯಿರಿ.
            </p>
            <button
              type="button"
              className="btn-primary"
              style={{ maxWidth: 240, margin: "0 auto" }}
              onClick={() => window.location.reload()}
            >
              Reload · ಮತ್ತೆ ತೆರೆಯಿರಿ
            </button>
            <button
              type="button"
              className="btn-quiet"
              style={{ maxWidth: 260, margin: "12px auto 0" }}
              onClick={ErrorBoundary.backToHub}
            >
              Back to start · ಮುಖಪುಟಕ್ಕೆ ಹಿಂತಿರುಗಿ
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
