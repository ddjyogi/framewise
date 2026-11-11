import type { NextConfig } from "next";

const isE2E = process.env.FRAMEWISE_E2E === "1";

const customImageHosts = (process.env.FRAMEWISE_IMAGE_HOSTS ?? "").split(",")
  .map((host) => host.trim().toLowerCase())
  .filter((host) => /^[a-z0-9.-]+$/.test(host) && host.length > 0);

// Framework Server Actions retain Next.js's built-in Origin/Host CSRF check.
// Do not add wildcard allowedOrigins or route mutations through unauthenticated handlers.
const isProduction = process.env.NODE_ENV === "production";
const imageSources = ["'self'", "data:", "https://image.tmdb.org", "https://images.unsplash.com", "https://upload.wikimedia.org", ...customImageHosts.map((host) => `https://${host}`)];
const csp = [
  "default-src 'self'",
  // Transitional until nonce-based CSP is introduced and verified with SSR hydration.
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  `img-src ${imageSources.join(" ")}`,
  "font-src 'self' data:",
  "connect-src 'self'",
  "frame-src https://www.youtube-nocookie.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "upgrade-insecure-requests",
].join("; ");

const commonHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];

const nextConfig: NextConfig = {
  // Required for a minimal, portable Next.js Node runtime container.
  output: "standalone",
  // Limit form body size: editorial body is far smaller than this ceiling.
  experimental: { serverActions: { bodySizeLimit: "256kb" } },
  async headers() {
    return [{ source: "/:path*", headers: [
      ...commonHeaders,
      ...(isProduction ? [
        { key: "Content-Security-Policy", value: csp },
        { key: "Strict-Transport-Security", value: "max-age=15552000" },
      ] : []),
    ] }];
  },
  images: { remotePatterns: [
    { protocol: "https", hostname: "image.tmdb.org", pathname: "/t/p/**" },
    { protocol: "https", hostname: "images.unsplash.com", pathname: "/**" },
    { protocol: "https", hostname: "upload.wikimedia.org", pathname: "/wikipedia/**" },
    ...customImageHosts.map((hostname) => ({ protocol: "https" as const, hostname, pathname: "/**" })),
  ] },
  // Isolate the browser-test server's build cache from the normal site.
  distDir: isE2E ? ".next-e2e" : ".next",
  // The browser tests intentionally use 127.0.0.1 instead of localhost.
  // Only allow that additional development origin for the isolated E2E server.
  ...(isE2E ? { allowedDevOrigins: ["127.0.0.1"] } : {}),
};

export default nextConfig;
