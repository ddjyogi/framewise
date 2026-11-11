// Runtime secret is used for both session JWT signing and HMAC throttle keys.
// Never expose it through NEXT_PUBLIC_ variables or application responses.
export function sessionSecret(): Uint8Array {
  const value = process.env.SESSION_SECRET;
  if (!value || value.length < 32) {
    throw new Error("SESSION_SECRET must contain at least 32 characters");
  }
  return new TextEncoder().encode(value);
}
