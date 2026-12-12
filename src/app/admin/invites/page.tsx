import Link from "next/link";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { CopyField } from "@/components/copy-field";
import { longDate } from "@/lib/film-page";
import { canonicalOrigin } from "@/lib/launch-seo";
import { INVITE_STATE_LABEL, MAX_INVITE_USES, SIGNUP_MODE_KEY, VALIDITY_OPTIONS, inviteLink, inviteState, signupModeFrom } from "@/lib/invites";
import { createInvite, revokeInvite, setSignupMode } from "./actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Invites | FRAMEWISE" };

const notices: Record<string, string> = {
  created: "Invite created. Copy its link below and send it to the people it's for.",
  revoked: "Invite revoked. Nobody new can join with it; people who already joined keep their accounts.",
  "mode-invite": "Saved: joining now needs an invite code.",
  "mode-open": "Saved: anyone can now create an account.",
  invalid: "That didn't work. Check the details and try again.",
};

export default async function AdminInvites({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const user = await currentUser();
  if (!user || user.role !== "ADMIN") notFound();
  const { notice } = await searchParams;
  const [setting, invites] = await Promise.all([
    db.siteSetting.findUnique({ where: { key: SIGNUP_MODE_KEY } }),
    db.invite.findMany({
      orderBy: { createdAt: "desc" },
      take: 200,
      include: { members: { select: { handle: true }, orderBy: { createdAt: "asc" }, take: 50 } },
    }),
  ]);
  const mode = signupModeFrom(setting?.value);
  // Links use the site's configured address; until one is set, the address this page was opened on.
  const requestHeaders = await headers();
  const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host");
  const proto = requestHeaders.get("x-forwarded-proto") === "https" ? "https" : "http";
  const origin = canonicalOrigin() ?? (host && /^[a-z0-9.:[\]-]+$/i.test(host) ? `${proto}://${host}` : null);
  const now = new Date();
  const active = invites.filter((i) => inviteState(i, now) === "active").length;

  return (
    <div className="container">
      <div className="eyebrow">Administrator · Members</div>
      <h1>Invites</h1>
      <p className="muted">
        During the closed test, people join with an invite code. Each code can be used a set number of times and can
        expire. Existing accounts are never affected.
      </p>
      {notice && notices[notice] && (
        <p className="notice" role="status">
          {notices[notice]}
        </p>
      )}

      <section className="panel inviteMode" aria-labelledby="mode-heading">
        <h2 id="mode-heading">Who can join</h2>
        <p>
          <strong>{mode === "invite" ? "Right now, joining needs an invite code." : "Right now, anyone can join."}</strong>{" "}
          {!setting && (
            <span className="muted">Not chosen yet, so the live site needs an invite and development is open.</span>
          )}
        </p>
        <form action={setSignupMode} className="inviteModeForm">
          <fieldset>
            <legend className="srOnly">Who can join</legend>
            <label className="inviteModeChoice">
              <input type="radio" name="mode" value="invite" defaultChecked={mode === "invite"} />
              <span>Invite code needed</span>
            </label>
            <label className="inviteModeChoice">
              <input type="radio" name="mode" value="open" defaultChecked={mode === "open"} />
              <span>Anyone can join</span>
            </label>
          </fieldset>
          <button type="submit">Save</button>
        </form>
      </section>

      <section className="panel" aria-labelledby="new-invite-heading">
        <h2 id="new-invite-heading">New invite</h2>
        <form action={createInvite} className="form inviteForm">
          <label>
            Who it&apos;s for
            <input name="label" maxLength={80} required placeholder="e.g. Film club, or a person's name" />
          </label>
          <label>
            How many people can use it
            <input name="uses" type="number" min={1} max={MAX_INVITE_USES} defaultValue={1} required inputMode="numeric" />
          </label>
          <label>
            Valid for
            <select name="validFor" defaultValue="30">
              {VALIDITY_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
          <button type="submit">Create invite</button>
        </form>
      </section>

      <section aria-labelledby="invites-heading">
        <h2 id="invites-heading">
          Invites <span className="muted">· {active} active</span>
        </h2>
        {invites.length === 0 ? (
          <p className="muted">No invites yet.</p>
        ) : (
          <ul className="inviteList">
            {invites.map((invite) => {
              const state = inviteState(invite, now);
              return (
                <li key={invite.id} className="inviteRow" aria-labelledby={`invite-${invite.id}`}>
                  <div className="inviteHead">
                    <strong id={`invite-${invite.id}`}>{invite.label}</strong>
                    <span className={`inviteState inviteState-${state}`}>{INVITE_STATE_LABEL[state]}</span>
                  </div>
                  <p className="muted">
                    <code>{invite.code}</code> · Used {invite.usedCount} of {invite.maxUses} ·{" "}
                    {invite.expiresAt ? `${state === "expired" ? "Expired" : "Expires"} ${longDate(invite.expiresAt)}` : "No end date"}
                  </p>
                  {state === "active" && <CopyField value={inviteLink(invite.code, origin)} label={`Invite link for ${invite.label}`} />}
                  {invite.members.length > 0 && (
                    <p className="inviteJoined">
                      Joined:{" "}
                      {invite.members.map((m, i) => (
                        <span key={m.handle}>
                          {i > 0 && ", "}
                          <Link href={`/members/${m.handle}`}>@{m.handle}</Link>
                        </span>
                      ))}
                    </p>
                  )}
                  {!invite.revokedAt && (
                    <form action={revokeInvite.bind(null, invite.id)}>
                      <button type="submit" className="secondaryButton" aria-label={`Revoke the invite for ${invite.label}`}>
                        Revoke
                      </button>
                    </form>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
