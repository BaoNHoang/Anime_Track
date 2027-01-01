import { Scale } from "../../components/OwnedIcons";
import { Link } from "react-router-dom";
import { PolicyContact } from "./PolicyContact";

export function TermsPage() {
  return (
    <div className="page-stack legal-page">
      <header className="page-heading legal-page__heading">
        <span className="legal-page__mark" aria-hidden="true">
          <Scale size={22} />
        </span>
        <div>
          <h1>Terms of Use</h1>
          <p>Effective December 31, 2026</p>
        </div>
      </header>
      <div className="legal-copy">
        <section>
          <h2>Using Banime</h2>
          <p>
            You may use Banime for personal anime discovery and tracking. You
            are responsible for activity associated with your account and for
            keeping your sign-in credentials private. You must be at least
            13 to use Banime. Read the <Link to="/privacy">Privacy Policy</Link>
            {" "}for information about account data, sharing, and deletion.
          </p>
        </section>
        <section>
          <h2>Acceptable use</h2>
          <p>
            Do not misuse the service, interfere with its operation, attempt to
            access another person&apos;s account or data, evade security controls,
            or use automated traffic that harms availability for others. You
            must have the necessary rights to upload images and other content.
            You retain your rights in what you upload and allow Banime to store,
            process, and display it as needed to provide your requested features.
          </p>
        </section>
        <section>
          <h2>Catalog content and external services</h2>
          <p>
            Banime is an independent project. Catalog data comes from
            {" "}<a href="https://tenrai.org/terms">Tenrai</a> and includes material
            sourced from MyAnimeList. Anime titles, character designs, artwork,
            trailers, news material, and trademarks belong to their respective
            rights holders. Banime does not host episodes. Third-party destinations
            have their own terms and policies. Catalog release dates and broadcast
            times are estimates, and streaming availability may change by region.
          </p>
        </section>
        <section>
          <h2>Copyright and other rights concerns</h2>
          <p>
            If you own the rights or represent the rights holder, email
            {" "}<PolicyContact /> with the work involved, the Banime URL, the
            specific material at issue, your relationship to the rights holder,
            and a way to contact you. We review reports and may remove or restrict
            material where appropriate.
          </p>
        </section>
        <section>
          <h2>Availability and changes</h2>
          <p>
            Banime is provided as available without a guarantee of uninterrupted
            operation. Features may change to maintain security, reliability,
            legal compliance, or compatibility with data providers. We may
            restrict access to address misuse or security risks. You can export
            a library backup from Settings. These terms preserve rights and
            remedies that applicable law protects. We post updates on this page
            with a revised effective date.
          </p>
        </section>
        <section>
          <h2>Contact</h2>
          <p>
            Questions about these terms can be sent to
            {" "}<PolicyContact />.
          </p>
        </section>
      </div>
    </div>
  );
}
