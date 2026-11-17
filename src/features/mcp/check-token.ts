import { timingSafeEqual } from "node:crypto";

// Compares the URL token with the configured secret in constant time, so
// response timing doesn't leak how many leading characters were right.
// timingSafeEqual throws on unequal lengths, hence the byte-length check
// first (the length itself isn't secret). No secret configured → nothing
// is valid: the endpoint fails closed.
export function isValidMcpToken(
  token: string,
  secret: string | undefined,
): boolean {
  if (!secret) return false;
  const given = Buffer.from(token, "utf8");
  const expected = Buffer.from(secret, "utf8");
  return given.length === expected.length && timingSafeEqual(given, expected);
}
