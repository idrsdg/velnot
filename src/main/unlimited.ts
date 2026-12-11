import { createHash } from 'crypto';

// Sınırsız hesaplar: e-posta adresleri kodda açık tutulmaz, yalnız SHA-256 özetleri.
const UNLIMITED_EMAIL_HASHES = new Set([
  'c18059b7be0f33dc13d930964601db8f77e0ab71ffc36f93eb23a0da6d047b94',
]);

export function isUnlimitedEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const h = createHash('sha256').update(email.trim().toLowerCase()).digest('hex');
  return UNLIMITED_EMAIL_HASHES.has(h);
}
