import crypto from 'crypto';

const KEY_LENGTH = 64;

/**
 * Hashes a donor password with a random 16-byte salt using Node's built-in scrypt.
 * Format: "<saltHex>:<derivedKeyHex>"
 */
export function hashDonorPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, KEY_LENGTH).toString('hex');
  return `${salt}:${derived}`;
}

/**
 * Verifies a plaintext password against a stored "<saltHex>:<derivedKeyHex>" hash
 * using constant-time comparison.
 */
export function verifyDonorPassword(
  password: string,
  storedHash: string | null | undefined
): boolean {
  if (!storedHash || !storedHash.includes(':')) {
    return false;
  }
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;

  const derived = crypto.scryptSync(password, salt, KEY_LENGTH);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(derived, storedBuf);
}
