import Link from "next/link";
import { login } from "@/app/actions";
export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <div className="container">
      <h1>Welcome back</h1>
      {error && (
        <p id="auth-error" role="alert" className="error">
          {error === "throttled" ? "Too many sign-in attempts. Try again later." : "Invalid email or password."}
        </p>
      )}
      <form className="form" action={login}>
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
          Password
          <input
            type="password"
            name="password"
            aria-describedby={error ? "auth-error" : undefined}
            autoComplete="current-password"
            required
          />
        </label>
        <button>Sign in</button>
      </form>
      <p className="authAlternative">New to FRAMEWISE? <Link href="/signup">Create an account</Link></p>
    </div>
  );
}
