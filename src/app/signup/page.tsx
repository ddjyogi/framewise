import Link from "next/link";
import { signup } from "@/app/actions";
export default async function Signup({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <div className="container">
      <h1>Join FRAMEWISE</h1>
      {error && (
        <p id="auth-error" role="alert" className="error">
          {error === "throttled"
            ? "Too many registration attempts. Try again later."
            : error === "exists"
              ? "Email or handle is already registered."
              : "Check your details. Passwords must be at least 12 characters."}
        </p>
      )}
      <form className="form" action={signup}>
        <label>
          Email
          <input
            type="email"
            name="email"
            aria-describedby={error ? "auth-error" : undefined}
            autoComplete="email"
            required
          />
        </label>
        <label>
          Handle
          <input
            type="text"
            name="handle"
            aria-describedby={error ? "auth-error" : undefined}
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
            aria-describedby={error ? "auth-error" : undefined}
            autoComplete="new-password"
            minLength={12}
            maxLength={128}
            required
          />
        </label>
        <button>Create account</button>
      </form>
      <p className="authAlternative">Already have an account? <Link href="/login">Sign in</Link></p>
    </div>
  );
}
