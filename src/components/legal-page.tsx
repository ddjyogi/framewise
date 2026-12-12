import { LEGAL, contactEmail } from "@/lib/legal";

/** Shared header for the privacy notice and test terms: title, date, and the draft note until approved. */
export function LegalHeader({ eyebrow, title, intro }: { eyebrow: string; title: string; intro: string }) {
  return (
    <>
      <div className="eyebrow">{eyebrow}</div>
      <h1>{title}</h1>
      <p className="muted">Last updated {LEGAL.lastUpdated}</p>
      {!LEGAL.approved && (
        <p className="legalDraft" role="note">
          Draft: this wording hasn&apos;t been approved yet and may change before the closed test starts.
        </p>
      )}
      <p className="legalIntro">{intro}</p>
    </>
  );
}

/** How to reach us; says plainly when the address hasn't been set up yet. */
export function ContactLine() {
  const email = contactEmail();
  return email ? (
    <a href={`mailto:${email}`}>{email}</a>
  ) : (
    <>the email address your invite came from (a dedicated address will be listed here)</>
  );
}
