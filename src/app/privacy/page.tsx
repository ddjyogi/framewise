import Link from "next/link";
import type { Metadata } from "next";
import { ContactLine, LegalHeader } from "@/components/legal-page";
import { LEGAL } from "@/lib/legal";

export const metadata: Metadata = { title: "Privacy notice | FRAMEWISE" };

// Written from what the code stores today (M6.4). Update it whenever that changes.
export default function Privacy() {
  return (
    <div className="container legalPage">
      <LegalHeader
        eyebrow="Closed test"
        title="Privacy notice"
        intro="This explains what FRAMEWISE keeps about you while you take part in the closed test, why, who can see it, and how to have it removed. We keep as little as the site needs, we don't sell it, and there are no ads or tracking."
      />

      <h2>What we keep</h2>
      <ul>
        <li>
          <strong>Your account:</strong> email address, handle, and the invite code you joined with. Your password is
          stored only in scrambled form that can&apos;t be turned back into the password. If you add them, your display
          name, short bio and profile picture link, and your Dark or Light choice.
        </li>
        <li>
          <strong>What you do on the site:</strong> ratings, answers to genre questions and the short notes you add,
          whether a film beat your expectations, reviews, &ldquo;helpful&rdquo; votes, reports you send about other
          reviews, and your library with any private notes.
        </li>
        <li>
          <strong>Signing in:</strong> a record of each sign-in session (when it started and when it ends), so you can
          sign out on every device.
        </li>
        <li>
          <strong>Keeping the site safe:</strong> short-lived counters that slow down repeated sign-in and sign-up
          attempts. They hold a one-way scrambled form of the email or network address, never the address itself.
        </li>
        <li>
          <strong>Server records:</strong> our hosting provider keeps routine records of requests (such as network
          address, page and time) to run and protect the service.
        </li>
      </ul>

      <h2>Why we keep it</h2>
      <p>
        To run your account, show your ratings and reviews, work out each film&apos;s scores and key points, keep the
        site safe from abuse, and learn from the test what to fix. We don&apos;t use your information for advertising,
        and we don&apos;t sell or rent it to anyone.
      </p>

      <h2>Who can see it</h2>
      <ul>
        <li>
          <strong>Public:</strong> your handle, profile details and the reviews you publish. Your ratings and genre
          answers count towards each film&apos;s public scores and key points, and a note you add to an answer may be
          quoted on the film&apos;s page with your handle.
        </li>
        <li>
          <strong>Never public:</strong> your email address, password, library and private notes, and the reports you
          send.
        </li>
        <li>
          <strong>FRAMEWISE staff</strong> (moderators and administrators) can see what they need to run the test and
          handle reports.
        </li>
      </ul>

      <h2>Cookies</h2>
      <p>We use two cookies, both needed for the site to work. There are no advertising or analytics cookies.</p>
      <ul>
        <li>
          <code>framewise_session</code> keeps you signed in, for up to {LEGAL.sessionDays} days.
        </li>
        <li>
          <code>fw_theme</code> remembers whether you chose Dark or Light, for up to a year.
        </li>
      </ul>

      <h2>Other services</h2>
      <ul>
        <li>
          <strong>Hosting:</strong>{" "}
          {LEGAL.hosting
            ? `${LEGAL.hosting} stores the site and its database for us.`
            : "our hosting and database provider stores the site and its data for us. We'll name it here before the test starts."}
        </li>
        <li>
          <strong>The Movie Database (TMDB):</strong> film details and pictures come from TMDB. Our server fetches them;
          your browser doesn&apos;t send TMDB anything about you for this.
        </li>
        <li>
          <strong>Pictures and videos from other sites:</strong> some critic reviews show pictures hosted elsewhere or
          a YouTube video in its privacy-enhanced mode, and a profile picture can be a link to another site. These load
          from those sites, which then see your network address.
        </li>
      </ul>

      <h2>How long we keep it</h2>
      <ul>
        <li>Your account and activity: until you ask us to delete them, or until we close the test and tell you.</li>
        <li>Sign-in sessions: deleted about 30 days after they end.</li>
        <li>Abuse-protection counters: deleted within a few days.</li>
        <li>
          When the closed test ends, we&apos;ll tell testers whether accounts carry over to the public site. You can
          ask us to delete yours at any time.
        </li>
      </ul>

      <h2>Your choices</h2>
      <p>
        You can change your profile on your <Link href="/me/profile">profile page</Link> and edit your reviews at any
        time. To get a copy of your data, correct it, or delete your account and everything in it, write to{" "}
        <ContactLine />. During the test we handle these requests by hand, within {LEGAL.deletionDays} days. If
        you&apos;re not happy with our answer, you can contact the privacy regulator where you live; in Canada, that&apos;s
        the Office of the Privacy Commissioner of Canada.
      </p>

      <h2>Changes</h2>
      <p>
        If we change this notice in a way that matters, we&apos;ll tell testers before it takes effect. See also the{" "}
        <Link href="/terms">test terms</Link>.
      </p>
    </div>
  );
}
