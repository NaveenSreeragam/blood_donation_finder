import crypto from 'crypto';

/** Generates a 256-bit random hex edit key for same-device donor updates. */
export function generateEditKey(): string {
  return crypto.randomBytes(32).toString('hex');
}

/** Computes a SHA-256 hex digest of an edit key for database storage. */
export function hashEditKey(rawKey: string): string {
  return crypto.createHash('sha256').update(rawKey.trim()).digest('hex');
}

/** Hashes a client IP so raw IP addresses are not stored in the database. */
export function hashIpAddress(ip: string): string {
  return crypto.createHash('sha256').update(ip.trim()).digest('hex');
}
