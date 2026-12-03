import { timingSafeEqual } from "node:crypto";

const enc = new TextEncoder();
const prefix = "pbkdf2-sha256:100000:";

async function derive(password, salt, iterations) {
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt: enc.encode(salt), iterations, hash: "SHA-256" }, key, 256);
  return [...new Uint8Array(bits)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function hashRecoveryPassword(password, salt) {
  // Workers production rejects PBKDF2 above 100,000 iterations, unlike local workerd.
  return prefix + await derive(password, salt, 100000);
}

export async function verifyRecoveryPassword(password, salt, stored) {
  const current = stored.startsWith(prefix);
  const expected = current ? stored.slice(prefix.length) : stored;
  if (!/^[a-f0-9]{64}$/.test(expected)) return false;
  // Preserve pre-release local calendars. Production had no password records before this fix.
  const candidate = await derive(password, salt, current ? 100000 : 120000);
  return timingSafeEqual(enc.encode(candidate), enc.encode(expected));
}
