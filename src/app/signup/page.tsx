import Link from "next/link";
import { signup } from "@/app/actions";
import { normalizeInviteCode } from "@/lib/invites";
import { signupMode } from "@/lib/invite-data";

export const dynamic = "force-dynamic";

const errorText: Record<string, string> = {
  throttled: "Too many registration attempts. Try again later.",
  exists: "Email or handle is already registered.",
  invite: "That invite code didn't work. It may be mistyped, used up or expired. Check it, or ask the person who invited you for a new one.",
  invalid: "Check your details. Passwords must be at least 12 characters.",
};

export default async function Signup({ searchParams }: { searchParams: Promise<{ error?: string; invite?: string }> }) {
  const { error, invite } = await searchParams;
  const inviteOnly = (await signupMode()) === "invite";
  const message = error ? errorText[error] ?? errorText.invalid : null;
  const describedBy = (...ids: (string | false)[]) => ids.filter(Boolean).join(" ") || undefined;
  return (
    <div className="container">
      <h1>Join FRAMEWISE</h1>
      {inviteOnly && (
        <p id="invite-help" className="muted">
          FRAMEWISE is in a closed test, so joining needs an invite code.
        </p>
      )}
      {message && (
        <p id="auth-error" role="alert" className="error">
          {message}
        </p>
      )}
      <form className="form" action={signup}>
        {inviteOnly && (
          <label>
            Invite code
            <input
              type="text"
              name="invite"
              defaultValue={normalizeInviteCode(invite) ?? ""}
              aria-describedby={describedBy("invite-help", error === "invite" && "auth-error")}
              aria-invalid={error === "invite" || undefined}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              maxLength={20}
              required
            />
          </label>
        )}
        <label>
          Email
          <input
            type="email"
            name="email"
            aria-describedby={describedBy(Boolean(message) && "auth-error")}
            autoComplete="email"
            required
          />
        </label>
        <label>
          Handle
          <input
            type="text"
            name="handle"
            aria-describedby={describedBy(Boolean(message) && "auth-error")}
            pattern="[A-Za-z0-9_]{3,24}"
            minLength={3}
            maxLength={24}
            required
          />
        </label>
        <label>
          Password (12+ characters)
          <input
            type="password"
            name="password"
            aria-describedby={describedBy(Boolean(message) && "auth-error")}
            autoComplete="new-password"
            minLength={12}
            maxLength={128}
            required
          />
        </label>
        <p className="muted signupTerms">
          By creating an account you agree to the <Link href="/terms">test terms</Link> and how we handle your data in
          the <Link href="/privacy">privacy notice</Link>.
        </p>
        <button>Create account</button>
      </form>
      <p className="authAlternative">Already have an account? <Link href="/login">Sign in</Link></p>
    </div>
  );
}
