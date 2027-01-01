import { Link } from "react-router-dom";
import { ShieldCheck } from "../../components/OwnedIcons";
import { PolicyContact } from "./PolicyContact";

export function PrivacyPage() {
  return (
    <div className="page-stack legal-page">
      <header className="page-heading legal-page__heading">
        <span className="legal-page__mark" aria-hidden="true"><ShieldCheck size={22} /></span>
        <div>
          <h1>Privacy Policy</h1>
          <p>Effective December 31, 2026</p>
        </div>
      </header>
      <div className="legal-copy">
        <p>
          This policy covers the Banime website, installed web app, and accounts.
          Banime is an independent anime tracker run by the
          {" "}<a href="https://github.com/BaoNHoang/Anime_Track">project maintainer</a>.
          You can browse the public catalog without an account.
        </p>
        <section>
          <h2>What we collect and why</h2>
          <ul>
            <li>To create and secure your account, we process your email, username, account ID,
              verification status, and sign-in provider. Supabase Auth handles passwords for email accounts.</li>
            <li>To save and sync your tracker, we process library entries, viewing progress, episode
              dates, rewatch history, scores, notes, favorites, appearance settings, and release preferences.
              Uploaded avatars and banners are resized and re-encoded to strip original image metadata,
              stored privately, and served using links that expire.</li>
            <li>To provide release alerts, we store inbox items, release-check state, and previously
              discovered sequel IDs. If you enable device notifications, we also store your browser’s
              push endpoint and subscription keys to deliver alerts through its push service.</li>
            <li>To operate and protect the service, we and our providers may process IP addresses,
              browser and request information, error logs, and rate-limit records.</li>
          </ul>
          <p>Banime does not sell personal information or use it for targeted advertising.</p>
        </section>
        <section>
          <h2>Cookies and device storage</h2>
          <p>
            Banime uses session cookies for sign-in and account security. These cookies use
            {" "}<code>HttpOnly</code> and <code>SameSite=Lax</code>, with <code>Secure</code> on the
            production HTTPS site. Banime currently sets no advertising or analytics cookies and
            handles requests the same way when a browser sends a Do Not Track signal.
          </p>
          <dl className="cookie-list">
            <div><dt><code>banime_access</code></dt><dd>Authenticates requests until the access session expires.</dd></div>
            <div><dt><code>banime_refresh</code></dt><dd>Renews the session. Its cookie can last up to 30 days.</dd></div>
            <div><dt><code>banime_pkce</code></dt><dd>Protects Google sign-in redirects and expires after 10 minutes.</dd></div>
          </dl>
          <p>
            Browser storage can retain your library, notification inbox, preferences, account display
            information, and pending edits for offline use and later sync. The service worker caches
            app files and public catalog data. Clearing site data removes local copies and can discard
            unsynced edits. Cloud copies are managed separately through your account.
          </p>
        </section>
        <section>
          <h2>Service providers and external content</h2>
          <ul>
            <li><a href="https://vercel.com/legal/privacy-notice">Vercel</a> hosts the site and API and processes requests.</li>
            <li><a href="https://supabase.com/privacy">Supabase</a> provides account authentication,
              database storage, private profile media storage, and scheduled jobs. The configured email
              delivery service sends verification and recovery messages.</li>
            <li><a href="https://policies.google.com/privacy">Google</a> handles Google sign-in when you choose it.</li>
            <li><a href="https://upstash.com/trust/privacy.pdf">Upstash</a> processes rate-limit keys
              and counters when distributed rate limiting is enabled.</li>
            <li><a href="https://tenrai.org/privacy">Tenrai</a> provides catalog and news data. Requests
              can include your search terms or IDs of titles you track, and direct browser requests
              expose your IP address to Tenrai. Banime keeps notes and credentials out of catalog requests.</li>
          </ul>
          <p>
            Catalog images can load directly from third-party image hosts, which receive your IP address
            and browser request information. If you open a news, trailer, or streaming link, the
            destination handles your visit under its own privacy policy.
          </p>
          <p>
            We may disclose information when reasonably necessary to operate the service, comply with
            law or valid legal process, prevent fraud or abuse, or protect users and the public.
          </p>
        </section>
        <section>
          <h2>Shared year-in-review links</h2>
          <p>
            If you choose Share recap, the public URL can contain your username, year, total watch time,
            episode and title counts, completion rate, monthly totals, and genre and studio summaries.
            Anyone with the link can view or forward it. The values are in the URL itself, so deleting
            an account cannot revoke copies. Private notes and individual watch records stay out of the link.
          </p>
        </section>
        <section>
          <h2>Retention, deletion, and your choices</h2>
          <p>
            We keep account and synced data while your account is active or as needed for the purposes
            described here. Operational records may be kept for security, recovery, or legal obligations.
            Use <Link to="/settings">Settings</Link> to export your library, Notifications to manage
            push for the current browser, or the profile editor to revoke other sessions or delete your account.
          </p>
          <p>
            Account deletion removes the active authentication account, profile, uploaded media, cloud
            library, and associated notification records. It signs you out of the current browser.
            Remove exported files and local copies on other devices separately.
          </p>
          <p>
            Email <PolicyContact /> to request access, correction, a copy, or deletion of personal data,
            or to exercise other privacy rights available where you live. We may need to verify your
            identity. Keep passwords, verification codes, tokens, and full library exports out of your message.
          </p>
        </section>
        <section>
          <h2>Children’s privacy</h2>
          <p>
            Banime is intended for people aged 13 and older. If you believe a child under 13 gave us
            personal information, email <PolicyContact /> so we can investigate and take appropriate action.
          </p>
        </section>
        <section>
          <h2>Security and policy changes</h2>
          <p>
            We use HTTPS, server-managed sessions, database access controls, and rate limits to help
            protect your data. We post policy changes here with a revised effective date and provide
            any further notice required by applicable law.
          </p>
        </section>
      </div>
    </div>
  );
}
