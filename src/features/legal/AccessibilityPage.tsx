import { Accessibility } from "../../components/OwnedIcons";
import { PolicyContact } from "./PolicyContact";

export function AccessibilityPage() {
  return (
    <div className="page-stack legal-page">
      <header className="page-heading legal-page__heading">
        <span className="legal-page__mark" aria-hidden="true">
          <Accessibility size={22} />
        </span>
        <div>
          <h1>Accessibility</h1>
          <p>Updated December 31, 2026</p>
        </div>
      </header>
      <div className="legal-copy">
        <section>
          <h2>Our approach</h2>
          <p>
            Banime aims to support keyboard navigation, visible focus states,
            readable contrast, semantic page structure, text alternatives, and
            reduced motion preferences across light and dark themes.
          </p>
        </section>
        <section>
          <h2>Using the site</h2>
          <p>
            Use Tab to move between controls and your browser’s zoom controls
            to enlarge text. Banime respects your device’s reduced-motion
            preference and offers light and dark appearances. Accessibility
            on linked publishers’ pages and video players depends on those services.
          </p>
        </section>
        <section>
          <h2>Report a barrier</h2>
          <p>
            If part of Banime is difficult to use, email
            {" "}<PolicyContact />
            {" "}with the page, device, browser, and assistive technology involved.
            Do not include passwords, verification codes, or session details.
          </p>
        </section>
      </div>
    </div>
  );
}
