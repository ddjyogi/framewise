import Link from "next/link";
import type { Metadata } from "next";
import { ContactLine, LegalHeader } from "@/components/legal-page";
import { LEGAL } from "@/lib/legal";

export const metadata: Metadata = { title: "Test terms | FRAMEWISE" };

export default function Terms() {
  return (
    <div className="container legalPage">
      <LegalHeader
        eyebrow="Closed test"
        title="Test terms"
        intro="FRAMEWISE is an early version, opened to a small group by invitation so we can find what to fix. By creating an account you agree to these terms. They're short on purpose; please read them."
      />

      <h2>An early version</h2>
      <ul>
        <li>Things may break, change or disappear while we work on them.</li>
        <li>
          The site may be slow or unavailable at times. We&apos;ll try to warn you before planned changes, and before
          anything that would remove what you&apos;ve written.
        </li>
        <li>The service is free during the test and is provided as it is, without promises about what it will do.</li>
      </ul>

      <h2>Your account</h2>
      <ul>
        <li>You must be {LEGAL.minimumAge} or older to join the closed test.</li>
        <li>One person per account. Keep your password to yourself; you&apos;re responsible for what&apos;s done with it.</li>
        <li>Invite codes are for the people they were given to. Please don&apos;t post them publicly.</li>
      </ul>

      <h2>What you post</h2>
      <ul>
        <li>
          Your reviews, ratings and notes stay yours. You allow FRAMEWISE to show them on the site, including quoting your
          short notes on a film&apos;s page with your handle, for as long as you keep them here.
        </li>
        <li>Post only your own words, and mark anything that gives away the plot as a spoiler.</li>
        <li>
          No harassment, hate, threats, illegal content, spam, or pretending to be someone else. Disagreeing about films
          is welcome; attacking people isn&apos;t.
        </li>
        <li>
          Moderators may hide content that breaks these rules, and we may suspend accounts that keep doing so. A hidden
          review, and the rating that goes with it, don&apos;t count towards a film&apos;s score.
        </li>
      </ul>

      <h2>Film information</h2>
      <p>
        Film details and pictures come from The Movie Database (TMDB). This product uses the TMDB API but is not
        endorsed or certified by TMDB. Member reviews, ratings and FRAMEWISE critic reviews are independent of TMDB.
      </p>

      <h2>Your feedback</h2>
      <p>
        Telling us what works and what doesn&apos;t is the point of the test. We may use your ideas and suggestions to
        improve FRAMEWISE without owing anything for them.
      </p>

      <h2>Leaving, and the end of the test</h2>
      <ul>
        <li>
          You can leave whenever you like. Write to <ContactLine /> and we&apos;ll delete your account, as the{" "}
          <Link href="/privacy">privacy notice</Link> explains.
        </li>
        <li>We may end the closed test, or your access to it, at any time.</li>
        <li>
          As far as the law allows, FRAMEWISE isn&apos;t responsible for losses from using a test version. Nothing here
          takes away rights you have by law.
        </li>
      </ul>

      <h2>Changes</h2>
      <p>If we change these terms in a way that matters, we&apos;ll tell testers before it takes effect.</p>
    </div>
  );
}
